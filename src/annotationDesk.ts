import { adjustments, applyChanges, changeSet, checkImages, fingerprint, original, pagesOf, parseChanges, type ImageReview, type Markup, type Original, type PageRef } from './annotations.ts'
import { imagePaths, MAX_MANIFEST, type Book, type Comic, type Page } from './model.ts'
import { digest } from './lite.ts'
import { localIndex } from './sources.ts'

type Edit={page:Page;markup:Markup}
export type Desk={
  base:Original
  files:Map<string,File>
  list:{ref:PageRef;item:Page}[]
  cursor:number
  edits:Map<number,Edit>
  saved:string
  imported:ReadonlySet<number>
  pending:ReadonlyMap<number,ImageReview>
}
function verifyFiles(files:Map<string,File>,comic:Comic) {
  for (const path of imagePaths(comic)) {
    if (!files.get(path)?.size) throw new Error('缺少图片或文件为空「'+path+'」。请核对文件名和路径。')
  }
}
async function utf8(file:File,limit:number) {
  if (file.size>limit) throw new Error('文件过大，最多允许 '+limit/(1024*1024)+' MiB。')
  try { return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()) }
  catch { throw new Error('无法读取文件，请重新选择 UTF-8 编码的 JSON。') }
}
export async function openDesk(selected:File[]):Promise<Desk> {
  const files=localIndex(selected)
  const manifest=files.get('comic.json')
  if (!manifest) throw new Error('请选择直接包含 comic.json 的文件夹。没有清单时可先用单张图片标注。')
  const base=await original(await utf8(manifest,MAX_MANIFEST))
  verifyFiles(files,base.comic)
  return {base,files,list:Array.from(pagesOf(base.comic)),cursor:0,edits:new Map(),saved:'[]',imported:new Set(),pending:new Map()}
}
export function currentPage(desk:Desk) {
  return desk.edits.get(desk.cursor)?.page??desk.list[desk.cursor].item
}
function editFor(desk:Desk,index:number,page:Page):Edit|undefined {
  const {ref,item}=desk.list[index]
  const markup=adjustments(ref,item,page.panels??[],page.dialogue?.lines??[],page.dialogue?.cleanSrc,page.sceneText,page.transcript)
  if (!markup) return
  // A new dialogue imported from the AI may already have complete artwork, layers and cues.
  if (markup.dialogue) markup.dialogue=page.dialogue
  return {page,markup}
}
export function withPage(desk:Desk,page:Page) {
  const edits=new Map(desk.edits)
  const edit=editFor(desk,desk.cursor,page)
  if (edit) edits.set(desk.cursor,edit)
  else edits.delete(desk.cursor)
  return {...desk,edits}
}
export function changesOf(desk:Desk) {
  const pages=Array.from(desk.edits.values(),edit=>edit.markup)
  return pages.sort((a,b)=>a.chapter-b.chapter||a.page-b.page)
}
export function review(desk:Desk) {
  const data=changeSet(desk.base,changesOf(desk))
  const result=applyChanges(desk.base,data)
  verifyFiles(desk.files,result.comic)
  return {...result,data}
}
function hashIn(desk:Desk) {
  return async(name:string)=>{
    try {return await digest(await desk.files.get(name)!.arrayBuffer())}
    catch {throw new Error('无法读取图片「'+name+'」，请重新选择当前作品目录。')}
  }
}
export function outstanding(desk:Desk) {
  return [...desk.pending.keys()].filter(i=>desk.edits.has(i))
}
export async function savePlan(desk:Desk) {
  if (outstanding(desk).length) throw new Error('请先核对换图或缺少摘要的页面。')
  const result=review(desk)
  return fingerprint(result.data,result.comic,hashIn(desk))
}
export async function readPlan(desk:Desk,file:File):Promise<Desk> {
  const input=parseChanges(await utf8(file,MAX_MANIFEST*4))
  const result=applyChanges(desk.base,input)
  const {comic,changes}=result
  verifyFiles(desk.files,comic)
  const edits=new Map<number,Edit>()
  const changed=new Set(changes.map(({chapter,page})=>chapter+'-'+page))
  desk.list.forEach(({ref:{chapter,page}},index)=>{
    if (!changed.has(chapter+'-'+page)) return
    const edit=editFor(desk,index,comic.chapters[chapter-1].pages[page-1])
    if (edit) edits.set(index,edit)
  })
  const imported=new Set([...edits.keys()].filter(i=>edits.get(i)!.markup.dialogue))
  const audit=await checkImages(result,input,hashIn(desk))
  const needs=new Map(audit.pending.map(r=>[r.chapter+'-'+r.page,r]))
  const pending=new Map<number,ImageReview>()
  for (const i of edits.keys()) {
    const {chapter,page}=desk.list[i].ref
    const note=needs.get(chapter+'-'+page)
    if (note) pending.set(i,note)
  }
  const next={...desk,edits,imported,pending,cursor:pending.keys().next().value??edits.keys().next().value??desk.cursor}
  return {...next,saved:JSON.stringify(changesOf(next))}
}
export function previewBook(desk:Desk,comic:Comic):Book {
  const urls=new Map<string,string>()
  return {
    key:'local/annotation',source:{kind:'local',title:comic.title,id:'annotation'},comic,
    localFile:path=>desk.files.get(path),
    image(path) {
      const data=desk.files.get(path)
      if (!data) return 'data:,'
      if (!urls.has(path)) urls.set(path,URL.createObjectURL(data))
      return urls.get(path)!
    },
    release(){urls.forEach(url=>URL.revokeObjectURL(url));urls.clear()},
  }
}
