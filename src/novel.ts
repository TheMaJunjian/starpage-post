import { readAttribution, type Attribution } from './attribution.ts'
import { parseCut, readAudio, type AudioMap } from './audioFiles.ts'
import { describe, isObject, label, languageCode, picture, relative, type Book, type Entry, type Progress, type Source } from './model.ts'
import { readSupport, type SupportLinks } from './support.ts'
import { guideFields, type GuideItem } from './readingGuide.ts'

export const TEXT = /\.(md|txt|markdown)$/i
export const MAX_TEXT = 2 * 1024 * 1024
export const MAX_SINGLE = 8 * 1024 * 1024
export const MAX_PARTS = 10000

type Translation = { src: string; title?: string }
export type Part = {
  audio?:AudioMap
  id: string
  title: string
  src: string
  translations?: Record<string, Translation>
}
export type Novel = Attribution & {
  reading?:GuideItem[]
  title:string
  author:string
  cover:string
  description:string
  tags:string[]
  status?:'ongoing'|'completed'
  language?:string
  support?:SupportLinks
  chapters:Part[]
}
export type NovelBook = Omit<Book,'comic'> & {
  novel:Novel
  loadText:(path:string,signal:AbortSignal)=>Promise<string>
}
export type Work = Book | NovelBook
export type Place = {cut?:string;chapter:number; paragraph:number; offset:number; language:string}

export function textPath(value:unknown,field='章节路径') {
  const path=relative(value,field)
  if (!TEXT.test(path)) throw new Error(field+' 应指向 UTF-8 的 .md、.markdown 或 .txt 文件。')
  return path
}
function translations(input:unknown,where:string,original?:string) {
  if (input===undefined) return
  if (!isObject(input)) throw new Error(where+' 的 translations 应为以语言代码为键的对象。')
  const result:Record<string,Translation>={}
  for (const [key,value] of Object.entries(input)) {
    const code=languageCode(key,where+' translations')
    if (result[code] || code===original) throw new Error(where+' 存在重复语言 '+code+'。')
    const part=typeof value==='string'?{src:value}:value
    if (!isObject(part)) throw new Error(where+' 的译文应为文件路径或含 src 的对象。')
    const title=label(part.title,where+' 译名',160)
    result[code]={src:textPath(part.src,where+' '+code+' 译文'),...(title && {title})}
  }
  return Object.keys(result).length ? result : undefined
}
export function parseNovel(data:unknown,options?:{reading?:boolean}):Novel {
  if (!isObject(data)) throw new Error('novel.json 最外层应是一个 JSON 对象。')
  if (data.version!==undefined && data.version!==1) throw new Error('目前支持 novel.json 的 version 1。')
  const title=label(data.title,'title',120)
  if (!title) throw new Error('请在 novel.json 里填写作品名 title。')
  if (!Array.isArray(data.chapters) || !data.chapters.length || data.chapters.length>MAX_PARTS) {
    throw new Error('chapters 应包含 1 到 '+MAX_PARTS+' 个章节。')
  }
  const language=data.language===undefined ? undefined : languageCode(data.language)
  const ids=new Set<string>(),files=new Set<string>()
  const chapters=data.chapters.map((value,i)=>{
    const where='第 '+(i+1)+' 章'
    const ch=typeof value==='string' ? {src:value}:value
    if (!isObject(ch)) throw new Error(where+' 应为文件路径或含 src 的对象。')
    const src=textPath(ch.src,where+' src')
    const id=ch.id===undefined ? src : label(ch.id,where+' id',128)
    if (!id || /[\r\n\t]/.test(id) || /\p{Surrogate}/u.test(id)) throw new Error(where+' 的 id 不能为空或包含换行符。')
    if (ids.has(id)) throw new Error(where+' 的章节 id 重复，请使用唯一且稳定的标识。')
    if (files.has(src)) throw new Error(where+' 的正文路径重复，已引用过 '+src+'。')
    ids.add(id)
    files.add(src)
    const translated=translations(ch.translations,where,language)
    const audio=readAudio(ch.audio,where,options?.reading)
    return {id,src,...(audio&&{audio}),title:label(ch.title,where+' 标题',160,where),...(translated && {translations:translated})}
  })
  if (data.status!==undefined && data.status!=='completed' && data.status!=='ongoing') throw new Error('status 应为 ongoing（连载中）或 completed（已完结）。')
  const tags=data.tags===undefined ? [] : data.tags
  if (!Array.isArray(tags) || tags.length>10) throw new Error('tags 最多填写 10 个标签。')
  const support=readSupport(data.support).links
  return {
    title, ...readAttribution(data,options?.reading), author:label(data.author,'author',120), description:label(data.description,'description',4000),
    cover:data.cover===undefined ? '' : picture(data.cover,'cover'), chapters, language, status:data.status,
    ...guideFields(data.reading,chapters,options?.reading),
    tags:tags.map(t=>label(t,'标签',30)).filter(Boolean), ...(support && {support}),
  }
}
export const novelLanguages=(n:Novel)=>[...new Set(n.chapters.flatMap(c=>Object.keys(c.translations || {})))]
export const novelFiles=(n:Novel)=>[...new Set(n.chapters.flatMap(c=>[c.src,...Object.values(c.translations || {}).map(t=>t.src)]))]
export function describeNovel(novel:Novel,source:Source,key:string):Entry {
  const {title,author,cover,tags,chapters,status}=novel
  return {title,author,...readAttribution(novel),cover,tags,source,key,novel:true,count:chapters.length,pages:0,...(status && {status})}
}
export const describeWork=(book:Work)=>'novel' in book?describeNovel(book.novel,book.source,book.key):describe(book)
export function initialPlace(n:Novel,params:URLSearchParams,mark?:Progress):Place {
  const explicit=params.has('ch') || params.has('id') || params.has('p')
  const prior=!explicit ? mark : undefined
  const id=params.get('id') || prior?.src
  const found=id ? n.chapters.findIndex(c=>c.id===id) : -1
  // A reader who finished the last release starts at its successor, even after chapter reordering.
  const next=prior?.finished && found>=0 && found<n.chapters.length-1 ? found+1 : undefined
  const resume=prior && !prior.finished ? prior : undefined
  const index=Number(params.get('ch'))-1
  const restart=prior?.finished && n.status!=='ongoing'
  const chapter=next ?? (restart?0:found!==-1?found:Math.max(0,Math.min(n.chapters.length-1,resume?.chapter ?? (Number.isSafeInteger(index)?index:0))))
  const p=Number(params.get('p'))-1
  const cut=params.get('sel')
  const language=params.get('lang') ?? (!explicit && mark?.edition?.language || '')
  return {
    ...(cut&&parseCut(cut)&&{cut}),
    chapter, paragraph:Math.max(0,resume?.paragraph ?? (Number.isSafeInteger(p)?p:0)),
    offset:Number.isFinite(resume?.offset) ? Math.min(1,Math.max(0,resume!.offset!)) : 0,
    language:language && novelLanguages(n).includes(language) ? language : '',
  }
}

// A narrow, text-only Markdown dialect. Neither HTML nor external resources are interpreted.
export type Block={kind:'text'|'heading'|'quote'|'break'; text:string}
export function validText(text:string) {
  if (text.includes('\u0000')) throw new Error('正文含有二进制内容，请另存为 UTF-8 文本。')
  const body=text.replace(/^\uFEFF/,'').trim()
  if (!body) throw new Error('正文为空。')
  if (body.startsWith('version https://git-lfs.github.com/spec/')) throw new Error('读到的是 Git LFS 指针，请直接发布 UTF-8 正文文件。')
  return body
}
export function blocksOf(text:string,file:string,title=''):Block[] {
  const markdown=/\.m(?:arkdown|d)$/i.test(file)
  const blocks:Block[]=[]
  const body=validText(text)
  for (const line of body.split(/\r\n?|\n/)) {
    const s=line.trim()
    if (!s) continue
    const heading=markdown && /^#{1,6}\s+(.+)/.exec(s)
    if (!blocks.length && (heading ? heading[1].trim():s)===title && body!==s) continue
    if (heading) blocks.push({kind:'heading',text:heading[1]})
    else if (markdown && /^>\s?/.test(s)) blocks.push({kind:'quote',text:s.replace(/^>\s?/,'')})
    else if (/^(?:\*{3,}|-{3,}|_{3,}|(?:\* +){2}\*)$/.test(s)) blocks.push({kind:'break',text:''})
    else {
      // Bound the size of a single scrolling anchor even in files with no line breaks.
      for (let i=0;i<s.length;) {
        let end=Math.min(s.length,i+1800)
        if (end<s.length && /[\ud800-\udbff]/.test(s[end-1])) end--
        blocks.push({kind:'text',text:s.slice(i,end)})
        i=end
      }
    }
    if (blocks.length>20000) throw new Error('本章段落过多，请拆成多个章节。')
  }
  if (!blocks.some(b=>b.text)) throw new Error('本章只有标题或分隔线，请补充正文。')
  return blocks
}
export function decodeText(input:ArrayBuffer) {
  try { return new TextDecoder('utf-8',{fatal:true}).decode(input) }
  catch { throw new Error('正文编码有误，请另存为 UTF-8 的 TXT 或 Markdown 文件。') }
}
export async function readChapterFile(file:File,limit=MAX_TEXT) {
  if (file.size>limit) throw new Error('文件超过 '+limit/1024/1024+' MB，请拆分为多个章节。')
  return validText(decodeText(await file.arrayBuffer()))
}

// A lone file can be opened without publishing a manifest. Only explicit chapter lines split prose.
export function splitBook(input:string,file:string,author='') {
  const md=/\.m(?:arkdown|d)$/i.test(file)
  const lines=validText(input).split(/\r\n?|\n/)
  const heading=md && lines.length>1 && /^#\s+(.{1,120})$/.exec(lines[0].trim())
  const title=(heading ? heading[1] : file.split('/').pop()!.replace(TEXT,'')).trim().slice(0,120) || '无题'
  const parts:{title:string;lines:string[]}[]=[]
  let part={title,lines:[] as string[]}
  let pending=''
  const flush=()=>{
    if (part.lines.some(l=>l.trim())) parts.push(part)
    else if (pending) {
      // No prose between adjacent headings. Preserve the heading instead of silently dropping text.
      if (parts.length) parts[parts.length-1].lines.push(pending)
      else return pending
    }
    return ''
  }
  for (const line of lines.slice(heading && lines.length>1?1:0)) {
    const text=line.trim()
    const match=md && /^#{1,2}\s+(.{1,160})$/.exec(text)
    if (match || /^(?:第\s*[\d零〇一二三四五六七八九十百千万两]+\s*[章回卷节]|(?:序章|尾声|楔子|后记|番外)(?:$|[\s·：:])|chapter\s+\d+\b).{0,100}$/i.test(text) && !/[。！？]$/.test(text)) {
      const previous=flush()
      pending=line
      part={title:match ? match[1] : text,lines:previous?[previous]:[]}
    } else part.lines.push(line)
    if (parts.length>MAX_PARTS) throw new Error('自动分章数量超过上限，请拆成多本作品。')
  }
  const tail=flush()
  if (tail) parts.push({title:'正文',lines:[tail]})
  if (!parts.length) throw new Error('没有找到可阅读的正文。')
  const bodies=new Map<string,string>()
  const chapters=parts.map((p,i)=>{
    const src=String(i+1)+(md?'.md':'.txt')
    bodies.set(src,p.lines.join('\n'))
    return {title:p.title,src}
  })
  return {novel:parseNovel({title,author,chapters}),loadText:async(path:string)=>bodies.get(path)!}
}
