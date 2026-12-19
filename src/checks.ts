import { attributionSummary } from './attribution.ts'
import {
  type Comic, type Page, MAX_CHAPTERS, MAX_MANIFEST, MAX_PAGES,
  allowsPostcard, isObject, languageCode, message, parseManifest, parsePage,
} from './model.ts'
import { filmStatus, TrailerError, trailerLabel } from './trailer.ts'
import { guidedAssets } from './guided.ts'
import { readFeedback, type Contact } from './feedbackChannel.ts'
import { providers, readSupport } from './support.ts'

import { guideSummary } from './readingPlan.ts'
import { checkMedia } from './mediaChecks.ts'
export type Scope = 'local' | 'repository' | 'manifest'
export type Coverage = 'any' | 'text' | 'images' | 'scene'
export type Needed = { code: string; kind: Coverage }
type Place = { chapter?: number; page?: number; language?: string; path?: string; field?: string; suggestion?: string }
export type Finding = Place & {
  severity: 'error' | 'warning'
  code: string
  message: string
  missing?: number
  positions?: {chapter: number; page: number}[]
}
export type CheckOptions = { required?: Needed[]; strict?: boolean; release?: boolean; requireTrailer?: boolean }
type Stats = { code: string; textPages: number; imagePages: number; covered: number; missing: number }
export type Report = {
  version: 1; scope: Scope; ok: boolean; strict: boolean; release: boolean; required: Needed[]
  summary: {
    title: string; chapters: number; pages: number; transcripts: number; images: number
    audioFiles?: number; checkedFiles: number; duplicates: number; errors: number; warnings: number
  }
  languages: Stats[]; issues: Finding[]; omitted: number
  sceneText?: {pages:number; regions:number; languages:{code:string; translated:number; missing:number}[]}
  printed?: {pages:number; entries:number; regions:number; routes:number}
  guided?: {panels:number; dialoguePages:number; lines:number; frames:number; layers:number}
  postcards?: {original:number;translations:number}
  feedbackChannel?: Contact
  supportProviders?: string[]
  attribution?: ReturnType<typeof attributionSummary>
  trailer?: string
  requireTrailer?: boolean
  novel?: true
  video?: true
  media?: {items:number;videoFiles:number;subtitleFiles:number;externalUnverified:number;languages:{code:string;covered:number}[]}
  reading?: ReturnType<typeof guideSummary>
}
export type Problem = {code: string; message: string}
export type Input = CheckOptions & {
  text?: string
  scope: Scope
  manifestProblem?: Problem
  files?: ReadonlySet<string>
  excludedEntries?: number
  inspect?: (path: string,media?:boolean) => Problem | undefined
}
export const tooLarge = {code:'manifest_too_large',message:'comic.json 超过 4 MiB，请将作品分卷。'}
export const badEncoding = {code:'invalid_encoding',message:'请将 comic.json 保存为 UTF-8 编码。'}
export const missingManifest = {code:'missing_manifest',message:'找不到 comic.json。请选择清单所在目录，或先按图片顺序生成清单。'}
export const binaryFailure = {code:'unreadable_image',message:'无法读取图片，请检查权限和文件是否仍在原位置。'}

export function requiredLanguages(value: string, kind: Coverage): Needed[] {
  const codes = value.trim().split(/[，,\s、]+/).filter(Boolean)
  if (codes.length > 40) throw new Error('每次最多检查 40 个指定的语言代码。')
  return [...new Set(codes.map(k => languageCode(k, '目标语言')))].map(code=>({code,kind}))
}

import { AUDIO, audioProblem } from './audioFiles.ts'
export function imageProblem(path: string, size: number, head?: Uint8Array): Problem | undefined {
  if(AUDIO.test(path))return audioProblem(path,size,head)
  if (!size) return {code:'empty_image',message:'图片是空文件，请重新保存。'}
  if (!head) return
  const prefix = String.fromCharCode(...head.subarray(0,80))
  if (prefix.startsWith('version https://git-lfs.github.com/spec/')) {
    return {code:'lfs_pointer',message:'文件是 Git LFS 指针。请改用阅读器能直接读取的图片。'}
  }
  const bytes = new DataView(head.buffer,head.byteOffset,head.byteLength)
  const looksValid = /\.webp$/i.test(path)
    ? head.length >= 20 && prefix.startsWith('RIFF') && prefix.slice(8,12)==='WEBP' && bytes.getUint32(4,true)+8 <= size
    : /\.jpe?g$/i.test(path) ? size > 4 && prefix.startsWith('\xff\xd8\xff')
    : /\.png$/i.test(path) ? size >= 45 && prefix.startsWith('\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR')
    : /\.gif$/i.test(path) ? size > 13 && /^GIF8[79]a/.test(prefix)
    : /\.avif$/i.test(path) && prefix.slice(4,8)==='ftyp' && /avi[fs]/.test(prefix.slice(8))
  if (!looksValid) return {code:'invalid_image',message:'文件头与图片扩展名不符，或文件不完整。请核对格式并重新导出。'}
}

export function locationOf(issue: Place, novel=false,video=false) {
  return [
    issue.chapter && '第 ' + issue.chapter + (video?' 集':novel ? ' 章' : ' 话'), issue.page && '第 ' + issue.page + ' 页', issue.language,
  ].filter(Boolean).join(' · ')
}

type Add = (item: Finding) => void
// JSON.parse silently keeps the last value of a repeated language or page key.
// Scan only after parsing succeeded so strings, escaped keys and nested objects are unambiguous.
export function repeatedKey(raw: string) {
  const objects: Set<string>[] = []
  const tokens = /"(?:[^"\\]|\\.)*"|[{}]/g
  for (const token of raw.matchAll(tokens)) {
    if (token[0]==='{') objects.push(new Set())
    else if (token[0]==='}') objects.pop()
    else {
      let end=token.index+token[0].length
      while (end<raw.length && /\s/.test(raw[end])) end++
      if (raw[end]!==':') continue
      const fields=objects.at(-1)!
      const key=JSON.parse(token[0]) as string
      if (fields.has(key)) return raw.slice(0,token.index).split('\n').length
      fields.add(key)
    }
  }
}

function explainInvalid(data: unknown, reason: unknown, add: Add) {
  let count = 0
  function fail(field: string, description: string, where: Place={}) {
    count++
    add({severity:'error',code:'invalid_manifest',message:description,field,...where})
  }
  if (reason instanceof TrailerError) {
    add({severity:'error', code:'invalid_trailer', message:reason.message, field:reason.field})
    return
  }
  // Reuse the reader parsers to isolate independent mistakes instead of stopping at the first bad page.
  if (isObject(data)) {
    const stub = { title:'示例', chapters:[{pages:['1.png']}] }
    for (const field of ['version','title','author','credits','commission','description','language','cover','tags','mode','direction','lite']) {
      try { parseManifest({...stub,[field]:data[field]}) } catch(e) { fail(field,message(e)) }
    }
    if (!Array.isArray(data.chapters) || !data.chapters.length || data.chapters.length > MAX_CHAPTERS) {
      fail('chapters','chapters 应包含 1 到 '+MAX_CHAPTERS+' 个章节。')
    } else {
      let total = 0
      for (const [i,ch] of data.chapters.entries()) {
        const chapter = i+1, base = 'chapters['+i+']'
        if (!isObject(ch) || !Array.isArray(ch.pages) || !ch.pages.length) {
          fail(base+'.pages','pages 需要至少一张漫画页。',{chapter})
          continue
        }
        try { parseManifest({title:'示例',chapters:[{title:ch.title,pages:['1.png']}]}) }
        catch { fail(base+'.title','章节标题应为不超过 120 个字符的文字。',{chapter}) }
        total += ch.pages.length
        if (total > MAX_PAGES) { fail('chapters','每部作品最多支持 '+MAX_PAGES+' 页，请拆分成多卷。'); break }
        for (const [j,p] of ch.pages.entries()) {
          try { parsePage(p,'本页') } catch(e) { fail(base+'.pages['+j+']',message(e),{chapter,page:j+1}) }
        }
      }
    }
  }
  if (!count) fail('comic.json',message(reason))
}

// Only called after parsing succeeded. A field ignored by the reader is still public in the JSON.
function extraFields(data:unknown) {
  const unexpected=(obj:unknown, fields:string[])=>isObject(obj) && Object.keys(obj).some(key=>!fields.includes(key))
  if (!isObject(data) || !Array.isArray(data.chapters)) return true
  if (unexpected(data,['version','title','author','credits','commission','description','language','tags','cover','direction','mode','chapters','support','trailer','lite','feedback','reading','routes'])) return true
  for (const ch of data.chapters) {
    if (unexpected(ch,['title','pages'])) return true
    for (const page of ch.pages) {
      if (unexpected(page,['src','text','alt','translations','postcard','panels','dialogue','sceneText','episode','title','transcript','audio','clips'])) return true
      if (isObject(page?.translations) && Object.values(page.translations).some(t=>unexpected(t,['text','src','alt','postcard','lines','sceneText']))) return true
    }
  }
  return false
}

export function beginCheck(input:Input,novel=false,video=false) {
  const name=video?'video.json':novel?'novel.json':'comic.json'
  const {text,scope,files,strict=false,release=false,required=[],requireTrailer=false} = input
  const report: Report = {
    version:1,scope,ok:false,strict,release,required,...(video&&{video:true as const}),...(novel && {novel:true as const}),...(requireTrailer && {requireTrailer}),
    summary:{title:'',chapters:0,pages:0,transcripts:0,images:0,checkedFiles:0,duplicates:0,errors:0,warnings:0},
    languages:[],issues:[],omitted:0,
  }
  const s = report.summary
  function add(issue: Finding) {
    if (issue.severity === 'error') s.errors++
    else s.warnings++
    if (report.issues.length < 2000) report.issues.push(issue)
    else report.omitted++
  }
  function bad(problem: Problem, place: Place={}) {
    add({severity:'error',field:name,...problem,message:problem.message.replaceAll('comic.json',name),...place})
    return {report}
  }
  if (release && (scope!=='local' || !files)) return bad({code:'release_directory_required',message:'发布检查需要完整的本地发布目录。'})
  if (input.manifestProblem) return bad(input.manifestProblem)
  if (text === undefined) {
    const candidate = files && [...files].find(f=>f.toLowerCase() === name)
    return candidate ? bad({code:'path_case',message:'请把清单文件名改为全小写 comic.json。'},{path:candidate,suggestion:name}) : bad(video?{code:'missing_manifest',message:'找不到 video.json，请选择视频清单所在目录。'}:novel?{code:'missing_manifest',message:'找不到 novel.json，请选择小说清单所在目录。'}:missingManifest)
  }
  if (new TextEncoder().encode(text).length > MAX_MANIFEST) return bad(tooLarge)
  const raw = text.replace(/^\uFEFF/,'')
  let data: unknown
  try { data = JSON.parse(raw) } catch(e) {
    const match = message(e).match(/position (\d+)/)
    const where = match ? raw.slice(0,Number(match[1])).split('\n') : []
    const hint = where.length ? `第 ${where.length} 行第 ${where.at(-1)!.length+1} 列附近，` : ''
    return bad({code:'invalid_json',message:'JSON 无法解析。'+hint+'请检查双引号、换行、括号和末尾的逗号。'})
  }
  const repeated=repeatedKey(raw)
  if (repeated) return bad({code:'duplicate_key',message:`第 ${repeated} 行有重复的 JSON 字段。请合并同一个对象中重复的字段或语言，以免内容丢失。`})
  if (isObject(data)) {
    if (data.credits!==undefined||data.commission!==undefined) {
      try { report.attribution=attributionSummary(data) }
      catch (e) { return bad({code:'invalid_attribution',message:message(e)},{field:message(e).startsWith('commission')?'commission':'credits'}) }
    }
    if (!novel&&!video) {
      const {problem,channel}=readFeedback(data.feedback)
      if (problem) bad({code:'invalid_feedback',message:problem},{field:'feedback'})
      else if (channel!==undefined) report.feedbackChannel=channel===false?'off':'email' in channel?'email':'form'
    }
    const {problem,links}=readSupport(data.support)
    if (problem) bad({code:'invalid_support',message:problem.message},{field:problem.field})
    if (links) report.supportProviders=providers.filter(p=>links[p.key]).map(p=>p.name)
  }
  return {report,add,bad,data}
}

export function inspectComic(input: Input): {report: Report; comic?: Comic} {
  const checked=beginCheck(input)
  if (!('add' in checked)) return {report:checked.report}
  const {report,add,bad,data}=checked
  const {files,strict=false,release=false,required=[],requireTrailer=false}=input
  const s=report.summary
  let comic: Comic
  try { comic = parseManifest(data) } catch(e) { explainInvalid(data,e,add); return {report} }
  const book = comic
  if(book.reading)report.reading=guideSummary(book.reading)
  if (book.trailer) report.trailer=trailerLabel(book.trailer)
  else if (requireTrailer) bad({code:'missing_trailer', message:'未找到顶层 trailer。请补全预告字段，当前清单只会打开普通漫画。'},{field:'trailer'})
  s.title = book.title
  s.chapters = book.chapters.length
  const paths = new Set<string>()
  const seen = new Map<string,Place>()
  const norm = (path:string) => path.normalize('NFC').toLowerCase()
  const names = new Map<string,string>()
  if (files) for (const path of files) names.set(norm(path),path)
  const warn = (code:string, description:string, place: Place) =>
    add({severity:'warning',code,message:description,...place})
  if (book.trailer?.releaseDate && filmStatus(book.trailer)==='unknown') {
    warn('verify_release_date',book.trailer.releaseStatus==='upcoming' ?
      '预计上映日已过，请核实是否已上映或调整档期。核实前会显示“上映状态待确认”。' :
      '已上映影片的日期在未来，请核对地区、日期和上映状态。核实前会显示“上映状态待确认”。',{field:'trailer.releaseDate'})
  }
  function image(path: string, place: Place) {
    if (paths.has(path)) return
    paths.add(path)
    if (!files) return
    const info = {path,...place}
    if (!files.has(path)) {
      const suggestion = names.get(norm(path))
      if (suggestion) bad({code:'path_case',message:'路径大小写或字符形式与实际文件不一致。'},{...info,suggestion})
      else if(AUDIO.test(path))bad({code:'missing_audio',message:'找不到清单引用的配音。'},info)
      else bad({code:'missing_image',message:place.language ? '清单引用的译图不存在。请补上图片，或移除该译图路径并保留已有译文。' :
        '找不到清单引用的图片。请补上文件或修正相对路径。'},info)
      return
    }
    s.checkedFiles++
    const issue = input.inspect?.(path)
    if (issue) bad(issue,info)
  }
  const sceneRequired=new Set(required.filter(r=>r.kind==='scene').map(r=>r.code))
  const sceneCounts=new Map<string,number>()
  for (const code of sceneRequired) sceneCounts.set(code,0)
  const stats = new Map<string,Stats>()
  function language(code:string) {
    if (!stats.has(code)) stats.set(code,{code,covered:0,missing:0,textPages:0,imagePages:0})
    return stats.get(code)!
  }
  const all: {chapter:number; page:number; item:Page}[] = []
  const rawChapters=(data as {chapters:{pages:unknown[]}[]}).chapters
  function postcard(raw:unknown,place:Place,asset?:{src?:string;postcard?:boolean}) {
    if (!isObject(raw) || !('postcard' in raw)) return
    const problem=!asset?'只能在单页原图或译图对象中设置 postcard。':
      typeof raw.postcard!=='boolean'?'postcard 只能填布尔值 true 或 false，默认关闭。':
      !asset.src?'文字译文不能单独开放摘图，请在有 src 的图片上设置。':
      raw.postcard && book.trailer?'漫画预告只分享电影简介，请移除摘图设置。':
      raw.postcard && !book.author?'明信片需要公开署名，请补充 author 或移除摘图设置。':''
    if (problem) bad({code:'invalid_postcard',message:problem},place)
    else if (allowsPostcard(book,asset)) {
      const counts=report.postcards??={original:0,translations:0}
      if (place.language) counts.translations++
      else counts.original++
    }
  }
  postcard(data,{field:'postcard'})
  rawChapters.forEach((ch,i)=>postcard(ch,{chapter:i+1,field:'chapters['+i+'].postcard'}))
  for (const [i,ch] of book.chapters.entries()) for (const [j,item] of ch.pages.entries()) {
    const here = {chapter:i+1,page:j+1}
    const field = 'chapters['+i+'].pages['+j+']'
    const original = rawChapters[i].pages[j]
    all.push({...here,item})
    s.pages++
    if (item.text || item.dialogue || item.transcript) s.transcripts++
    if (item.sceneText) {
      const summary=report.sceneText??={pages:0,regions:0,languages:[]}
      summary.pages++
      summary.regions+=item.sceneText.length
    }
    if(item.transcript||book.routes){
      const stats=report.printed??={pages:0,entries:0,regions:0,routes:book.routes?.length??0}
      if(item.transcript){
        stats.pages++
        stats.entries+=item.transcript.length
        stats.regions+=item.transcript.reduce((n,t)=>n+(t.regions?.length??0),0)
      }
    }
    if (item.panels || item.dialogue) {
      const summary=report.guided??={panels:0,dialoguePages:0,lines:0,frames:0,layers:0}
      summary.panels+=item.panels?.length||0
      if (item.dialogue) {
        summary.dialoguePages++
        summary.lines+=item.dialogue.lines.length
        summary.frames+=item.dialogue.lines.filter(l=>l.src).length
        summary.layers+=item.dialogue.layers?.length||0
      }
      for (const file of guidedAssets(item)) image(file.src,{...here,field:field+'.'+file.field})
    }
    for(const [key,path] of Object.entries(item.audio??{}))image(path,{...here,field:field+'.audio.'+key})
    const earlier = seen.get(item.src)
    if (earlier) {
      s.duplicates++
      warn('duplicate_page','与 '+locationOf(earlier)+' 引用了同一张原图，请核对。',{...here,field,path:item.src})
    } else seen.set(item.src,here)
    image(item.src,{...here,field:field+(typeof original==='string' ? '' : '.src')})
    if (isObject(original)) {
      postcard(original,{...here,field:field+'.postcard'},item)
      if (isObject(original.translations)) for (const [key,translation] of Object.entries(original.translations)) {
        const language=languageCode(key)
        postcard(translation,{...here,language,field:field+'.translations.'+key+'.postcard'},item.translations?.[language])
      }
      for (const key of ['translation','translationsByLanguage','translated','langs','languages','译文','translatons','transaltions']) {
        if (key in original) warn('unknown_translation_field','阅读器不会读取这个字段，请把翻译放在 translations 中。',{...here,field:field+'.'+key})
      }
    }
    for (const [code,entry] of Object.entries(item.translations||{})) {
      if (entry.sceneText) sceneCounts.set(code,(sceneCounts.get(code)||0)+Object.keys(entry.sceneText).length)
      if (!entry.text && !entry.lines && !entry.src) continue
      const stat=language(code)
      stat.covered++
      if (entry.text || entry.lines) stat.textPages++
      if (entry.src) {
        stat.imagePages++
        const info = {...here,language:code,field:field+'.translations.'+code+'.src'}
        if (entry.src===item.src) warn('same_art','译图和原图指向同一文件，请核对排字版本。',{path:item.src,...info})
        image(entry.src,info)
      }
    }
  }
  image(book.cover,{field:'cover'})
  s.images=[...paths].filter(path=>!AUDIO.test(path)).length
  if(s.images<paths.size)s.audioFiles=paths.size-s.images
  checkMedia(input,report,add,paths,book.chapters.flatMap((ch,i)=>ch.pages.flatMap((page,j)=>
    (page.clips??[]).map((item,k)=>({item,chapter:i+1,page:j+1,field:'chapters['+i+'].pages['+j+'].clips['+k+']'})))))
  if (release && files) {
    let extra=input.excludedEntries ?? 0
    for (const path of files) if (path!=='comic.json' && !paths.has(path)) extra++
    if (extra) bad({code:'extra_files',message:'发布目录中有 '+extra+' 项不在清单内。请另建空目录，只复制 comic.json 和确认发布的引用图片、音视频与字幕，保留原件。'},{field:'发布目录'})
    if (extraFields(data)) bad({code:'extra_fields',message:'清单中有阅读器不使用的字段。请核对并在发布副本中移除多余字段，避免公开创作笔记。'})
  }
  if ((stats.size || sceneCounts.size) && !book.language && all.some(({item})=>item.translations)) warn('missing_original_language','有翻译但未声明原文语言。请在顶层填写 language，例如 zh-Hans。',{field:'language'})
  if (isObject(data) && ('translations' in data || 'translation' in data)) warn('unknown_translation_field','请把翻译放在各页的 translations 中。',{field:'translations'})
  if (sceneRequired.size && !report.sceneText) {
    bad({code:'missing_scene_regions',message:'没有标注画内文字，无法核对指定语言。请核对成稿或取消这项要求。'},{field:'sceneText'})
  }
  if (report.sceneText) {
    const marked=all.filter(p=>p.item.sceneText)
    for (const [code,translated] of sceneCounts) {
      const missing=report.sceneText.regions-translated
      report.sceneText.languages.push({code,translated,missing})
      if (!missing) continue
      const must=sceneRequired.has(code)
      const {item,chapter,page}=marked.find(({item})=>Object.keys(item.translations?.[code]?.sceneText??{}).length<item.sceneText!.length)!
      const id=item.sceneText!.find(r=>!Object.hasOwn(item.translations?.[code]?.sceneText??{},r.id))!.id
      add({severity:must?'error':'warning',code:must?'missing_scene_text':'scene_translation_gap',language:code,missing,chapter,page,
        field:'chapters['+(chapter-1)+'].pages['+(page-1)+'].translations.'+code+'.sceneText.'+id,
        message:'有 '+missing+' 处画内文字缺译，首处编号 '+id+'。'+(must?'未达到指定的完整性要求。':'未翻译的选区会显示原文。')})
    }
  }
  for (const need of required) if (need.kind!=='scene') language(need.code)
  const namesForKind = {any:'翻译',text:'译文',images:'译图'}
  for (const info of stats.values()) {
    info.missing=s.pages-info.covered
    report.languages.push(info)
    const rules = required.filter((r): r is Needed & {kind:Exclude<Coverage,'scene'>}=>r.code===info.code && r.kind!=='scene')
    const checkKinds: Exclude<Coverage,'scene'>[] = rules.length ? [...new Set(rules.map(r=>r.kind))] : ['any']
    for (const kind of checkKinds) {
      const missing=s.pages-(kind==='any'?info.covered:kind==='text'?info.textPages:info.imagePages)
      if (!missing) continue
      const positions: {chapter:number;page:number}[] = []
      for (const {item,chapter,page} of all) {
        const tr=item.translations?.[info.code]
        if (!tr || (!tr.text && !tr.lines && !tr.src) || (kind==='text' && !tr.text && !tr.lines) || (kind==='images' && !tr.src)) positions.push({chapter,page})
        if (positions.length>=100) break
      }
      add({severity:rules.length?'error':'warning',code:kind==='any'?'translation_gap':kind==='text'?'missing_text':'missing_art',
        language:info.code,missing,positions,message:`有 ${missing} 页缺少${namesForKind[kind]}。` +
          (rules.length?'未达到指定的完整性要求。':'可以分批补齐，阅读器会显示原图。')})
    }
  }
  report.ok=s.errors===0 && (!strict || !s.warnings)
  return {report,comic}
}
