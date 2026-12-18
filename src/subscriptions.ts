import {fingerprint} from './notebook.ts'
import {isObject,type Book} from './model.ts'
import type {Work} from './novel.ts'

export type Baseline={kind:'comic'|'novel'; ids:number[]}
export type Watch={key:string; baseline:Baseline}
export const canFollow=(book:Work)=>book.source.kind!=='local'&&!book.inferred
export function watched(value:unknown):Watch[]{
  if(!Array.isArray(value))return []
  return value.filter(v=>isObject(v)&&typeof v.key==='string'&&isObject(v.baseline)&&
    (v.baseline.kind==='comic'||v.baseline.kind==='novel')&&Array.isArray(v.baseline.ids)&&
    v.baseline.ids.length<=20000&&v.baseline.ids.every(Number.isSafeInteger)).slice(0,100)
}
export type ListingContent=Pick<Book,'comic'>|{novel:Extract<Work,{novel:unknown}>['novel']}
export function baseline(book:ListingContent):Baseline{
  if('novel'in book)return {kind:'novel',ids:book.novel.chapters.map(ch=>fingerprint(ch.id))}
  return {kind:'comic',ids:book.comic.chapters.map(ch=>fingerprint(ch.pages[0].src))}
}
export function additions(before:Baseline,book:ListingContent){
  const next=baseline(book)
  if(before.kind!==next.kind)throw Error('作品类型已变化，请重新核对订阅。')
  // Only report growth, never a cover, text edit, reorder or re-compression.
  const growth=next.ids.length-before.ids.length
  if(growth<=0)return []
  const old=new Map<number,number>()
  for(const id of before.ids)old.set(id,(old.get(id)??0)+1)
  const indices:number[]=[]
  next.ids.forEach((id,i)=>{
    const n=old.get(id)??0
    if(n)old.set(id,n-1)
    else indices.push(i)
  })
  return indices.length===growth?indices:null
}
