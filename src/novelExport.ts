import { imageProblem } from './checks.ts'
import type { Attribution } from './attribution.ts'
import { inspectNovel } from './novelChecks.ts'
import { blocksOf, MAX_PARTS, MAX_SINGLE, MAX_TEXT, parseNovel, readChapterFile, splitBook, textPath } from './novel.ts'
import { IMG } from './model.ts'

export type Draft={name:string; title:string; body:string; extension:string}
export type BookFields=Attribution & {title:string;author:string;description:string;tags:string;language:string;status:'ongoing'|'completed'}
export async function arrange(files:File[],split:boolean) {
  if (!files.length) throw new Error('请选择 TXT 或 Markdown 正文。')
  if (files.length>MAX_PARTS || files.reduce((n,f)=>n+f.size,0)>32*1024*1024) {
    throw new Error('浏览器一次打包最多 32 MiB、10000 章。更大的作品请用提示词在本地整理。')
  }
  const chapters:Draft[]=[]
  let title=''
  const ordered=[...files].sort((a,b)=>a.name.localeCompare(b.name,'zh-CN',{numeric:true}))
  for (const f of ordered) {
    const name=textPath(f.name)
    const extension=/\.txt$/i.test(name)?'.txt':'.md'
    const auto=split && files.length===1
    const body=await readChapterFile(f,auto?MAX_SINGLE:MAX_TEXT)
    if (auto) {
      const source=splitBook(body,name)
      title=source.novel.title
      for (const ch of source.novel.chapters) {
        chapters.push({name,title:ch.title,extension,body:await source.loadText(ch.src)})
      }
    } else {
      const heading=extension==='.md' && /^#{1,2}\s+([^\r\n]{1,160})[\r\n]/.exec(body)
      const label=(heading?heading[1]:name.replace(/\.[^.]+$/,'')).trim()
      chapters.push({name,title:label,extension,body})
      if (files.length===1) title=label.slice(0,120)
    }
  }
  return {title,chapters}
}

export async function novelPackage(fields:BookFields,chapters:Draft[],cover?:File) {
  if (!chapters.length) throw new Error('请先选择要公开的正文。')
  const files:File[]=[]
  let coverName=''
  if (cover) {
    if (!IMG.test(cover.name) || cover.size>5*1024*1024) throw new Error('请选择 5 MiB 以内的 JPG、PNG、WebP、GIF 或 AVIF 封面。')
    coverName='cover.'+cover.name.split('.').pop()!.toLowerCase()
    const issue=imageProblem(coverName,cover.size,new Uint8Array(await cover.slice(0,80).arrayBuffer()))
    if (issue) throw new Error('封面 · '+issue.message)
    files.push(new File([cover],coverName,{type:cover.type}))
  }
  const parts=chapters.map((ch,i)=>{
    const id='ch-'+String(i+1).padStart(4,'0')
    const src='chapters/'+id+ch.extension
    const file=new File([ch.body+'\n'],src,{type:'text/plain;charset=utf-8'})
    if (file.size>MAX_TEXT) throw new Error('第 '+(i+1)+' 章已超过 2 MiB，请拆分后再打包。')
    try {blocksOf(ch.body,src,ch.title.trim())}
    catch (e) {throw new Error('第 '+(i+1)+' 章 · '+(e as Error).message)}
    files.push(file)
    return {id,src,title:ch.title.trim() || '第 '+(i+1)+' 章'}
  })
  const novel=parseNovel({...fields,...(fields.language.trim()?{language:fields.language.trim()}:{language:undefined}),
    tags:fields.tags.split(/[,，、\s]+/).filter(Boolean),cover:coverName||undefined,chapters:parts})
  const text=JSON.stringify({version:1,...novel,cover:novel.cover||undefined},null,2)+'\n'
  files.push(new File([text],'novel.json',{type:'application/json'}))
  const {report}=inspectNovel({scope:'local',text,files:new Set(files.map(f=>f.name)),release:true})
  if (!report.ok) throw new Error(report.issues.map(i=>i.message).join(' '))
  return {files,novel}
}

export async function packNovel(files:File[]) {
  const {zipSync}=await import('fflate')
  const entries:Record<string,Uint8Array>={}
  for (const file of files) entries['release/'+file.name]=new Uint8Array(await file.arrayBuffer())
  const data=zipSync(entries,{level:4})
  return new Blob([Uint8Array.from(data)],{type:'application/zip'})
}
