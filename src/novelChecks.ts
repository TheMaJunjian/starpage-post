import { proseText,sentences } from './audioFiles.ts'
import { beginCheck, type Input, type Problem, type Report } from './checks.ts'
import { isObject, message } from './model.ts'
import { blocksOf, decodeText, MAX_TEXT, parseNovel, type Novel } from './novel.ts'
import { destinations } from './readingGuide.ts'
import { guideSummary } from './readingPlan.ts'

export function looksLikeNovel(text:string) {
  try {
    const data=JSON.parse(text.replace(/^\uFEFF/,''))
    const first=data?.chapters?.[0]
    return typeof first==='string' || (isObject(first) && 'src' in first && !('pages' in first)) || 'status' in (isObject(data)?data:{})
  } catch {return false}
}

type ChapterBounds=number|{last:number;keys:string[]}
export function chapterLimits(novel:Novel){
  const limits=new Map<string,number>()
  for(const item of novel.reading??[])for(const a of destinations(item)){
    const path=novel.chapters[a.ch-1].src
    limits.set(path,Math.max(limits.get(path)??0,a.p??0))
  }
  const all=new Map<string,ChapterBounds>(limits)
  for(const ch of novel.chapters)if(ch.audio)all.set(ch.src,{last:limits.get(ch.src)??0,keys:Object.keys(ch.audio)})
  return all
}
export function chapterProblem(size:number,bytes?:ArrayBuffer,file='',title='',bounds:ChapterBounds=0,counts?:Map<string,number>):Problem|undefined {
  if (!size) return {code:'empty_text',message:'正文是空文件。请补充这一章。'}
  if (size>MAX_TEXT) return {code:'text_too_large',message:'章节超过 2 MiB，请拆分成多个章节。'}
  if (!bytes) return
  try {
    const blocks=blocksOf(decodeText(bytes),file,title)
    const count=blocks.length
    const last=typeof bounds==='number'?bounds:bounds.last
    if(typeof bounds==='object'){
      const parts=new Map<number,number>()
      for(const key of bounds.keys){
        const [p,s]=key.split('.').map(Number)
        const text=blocks[p-1]?.text
        if(!text)return {code:'audio_paragraph',message:'audio.'+key+' 应指向有文字的原文段落。'}
        if(!s)continue
        if(!parts.has(p))parts.set(p,sentences(proseText(text,!/\.txt$/i.test(file))).length)
        if(s>parts.get(p)!)return {code:'audio_sentence',message:'audio.'+key+' 超出原文第 '+p+' 段的 '+parts.get(p)+' 句范围。'}
      }
    }
    counts?.set(file,count)
    if(last>count)return {code:'reading_paragraph',message:'reading 引用了第 '+last+' 段，按阅读器分段本章仅有 '+count+' 段。'}
  }
  catch (e) {return {code:'invalid_text',message:message(e)}}
}
export function chapterTitles(novel:Novel) {
  const titles=new Map<string,string>()
  for (const c of novel.chapters) {
    titles.set(c.src,c.title)
    for (const tr of Object.values(c.translations || {})) titles.set(tr.src,tr.title || c.title)
  }
  return titles
}
function extraFields(data:unknown) {
  const extra=(obj:unknown,fields:string[])=>isObject(obj) && Object.keys(obj).some(k=>!fields.includes(k))
  if (!isObject(data) || !Array.isArray(data.chapters) || extra(data,['version','title','author','credits','commission','description','language','tags','status','cover','chapters','support','reading'])) return true
  for (const ch of data.chapters) {
    if (extra(ch,['id','title','src','translations','audio'])) return true
    if (isObject(ch?.translations) && Object.values(ch.translations).some(t=>extra(t,['title','src']))) return true
  }
  return false
}
export function inspectNovel(input:Input):{report:Report;novel?:Novel} {
  const checked=beginCheck(input,true)
  if (!('add' in checked)) return {report:checked.report}
  const {report,data,add,bad}=checked
  const {files,strict=false,release=false,required=[]}=input
  let novel:Novel
  try {novel=parseNovel(data)}
  catch (e) {return bad({code:'invalid_novel',message:message(e)})}
  if (input.requireTrailer) bad({code:'missing_trailer',message:'小说不能用作漫画预告，请关闭预告要求或选择正确的目录。'})
  const s=report.summary
  s.title=novel.title
  if(novel.reading)report.reading=guideSummary(novel.reading)
  s.chapters=novel.chapters.length
  s.images=novel.cover?1:0
  const audio=new Set(novel.chapters.flatMap(c=>Object.values(c.audio??{})))
  if(audio.size)s.audioFiles=audio.size
  const norm=(path:string)=>path.normalize('NFC').toLowerCase()
  const actual=new Map<string,string>()
  if (files) for (const path of files) actual.set(norm(path),path)
  const paths=new Set<string>()
  const counts=new Map<string,number>()
  function check(path:string,field:string,chapter?:number,language?:string) {
    const where={path,field,chapter,language}
    if (paths.has(path)) {
      if(field.includes('.audio.'))return
      s.duplicates++
      add({...where,code:'reused_text',message:'多处引用同一份正文，请核对语言与章节。',severity:'warning'})
      return
    }
    paths.add(path)
    if (!files) return
    if (!files.has(path)) {
      const suggestion=actual.get(norm(path))
      if (suggestion) bad({code:'path_case',message:'路径大小写或字符形式与实际文件不一致。'},{...where,suggestion})
      else if(field.includes('.audio.'))bad({code:'missing_audio',message:'找不到清单引用的配音。'},where)
      else bad({code:chapter?'missing_text_file':'missing_image',message:'找不到清单引用的'+(chapter?language?'译文。':'正文。':'封面。')},where)
      return
    }
    s.checkedFiles++
    const issue=input.inspect?.(path)
    if (issue) bad(issue,where)
  }
  if (novel.cover) check(novel.cover,'cover')
  for (const [i,ch] of novel.chapters.entries()) {
    const field='chapters['+i+']'
    check(ch.src,field+'.src',i+1)
    for(const [key,path] of Object.entries(ch.audio??{}))check(path,field+'.audio.'+key,i+1)
    for (const [code,value] of Object.entries(ch.translations || {})) {
      counts.set(code,(counts.get(code)||0)+1)
      check(value.src,field+'.translations.'+code,i+1,code)
    }
  }
  if (release && files) {
    let extra=input.excludedEntries ?? 0
    for (const path of files) if (path!=='novel.json' && !paths.has(path)) extra++
    if (extra) bad({code:'extra_files',message:'发布目录中有 '+extra+' 项不在清单内。请在空目录中单独准备 novel.json、公开正文、译文、配音与封面。'},{field:'发布目录'})
  }
  if (extraFields(data)) add({severity:release?'error':'warning',code:'extra_fields',message:'清单含有未使用字段。请核对拼写，并从发布副本中移除笔记等多余内容。'})
  if (counts.size && !novel.language) add({severity:'warning',field:'language',code:'missing_original_language',message:'有译文但未声明原文语言，请在顶层填写 language。'})
  for (const {code,kind} of required) {
    if (kind==='scene') {
      bad({code:'novel_no_scene',message:'画内文字适用于漫画与预告。小说请按章检查译文。'})
      continue
    }
    if (kind==='images') bad({code:'novel_no_images',message:'小说按章提供译文，请将翻译要求改为「必须有译文」。'})
    if (!counts.has(code)) counts.set(code,0)
  }
  for (const [code,covered] of counts) {
    const missing=s.chapters-covered
    report.languages.push({code,covered,missing,textPages:covered,imagePages:0})
    if (!missing) continue
    const positions=[]
    for (const [i,ch] of novel.chapters.entries()) {
      if (!ch.translations?.[code]) positions.push({chapter:i+1,page:0})
      if (positions.length===100) break
    }
    add({severity:required.some(r=>r.code===code)?'error':'warning',code:'translation_gap',language:code,missing,positions,
      message:'有 '+missing+' 章缺少译文。阅读器会在这些章节显示原文。'})
  }
  report.ok=s.errors===0 && (!strict || !s.warnings)
  return {report,novel}
}
