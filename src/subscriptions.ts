import {digest} from './lite.ts'
import {comicLocation} from './comicLabels.ts'
import {fingerprint} from './notebook.ts'
import {isObject,type Book} from './model.ts'
import {episodeKey,type LibraryWork,type Series} from './video.ts'
import type {Novel} from './novel.ts'

export type Baseline={kind:'comic'|'novel'|'video'; ids:number[];pages?:{counts:number[];hash:string}}
export type Watch={key:string; baseline:Baseline}
export const canFollow=(book:LibraryWork)=>book.source.kind!=='local'&&!book.inferred
function validPages(value:unknown,length:number) {
  return value===undefined||isObject(value)&&Array.isArray(value.counts)&&value.counts.length===length&&
    value.counts.every(n=>typeof n==='number'&&Number.isInteger(n)&&n>0&&n<=20000)&&
    typeof value.hash==='string'&&/^[0-9a-f]{64}$/.test(value.hash)
}
export function watched(value:unknown):Watch[]{
  if(!Array.isArray(value))return []
  return value.filter(v=>isObject(v)&&typeof v.key==='string'&&isObject(v.baseline)&&
    (v.baseline.kind==='comic'||v.baseline.kind==='novel'||v.baseline.kind==='video')&&Array.isArray(v.baseline.ids)&&
    v.baseline.ids.length<=20000&&v.baseline.ids.every(Number.isSafeInteger)&&
    validPages(v.baseline.pages,v.baseline.ids.length)).slice(0,100)
}
export type ListingContent=Pick<Book,'comic'>|{novel:Novel}|{video:Series}
export function baseline(book:ListingContent):Baseline{
  if('video'in book)return {kind:'video',ids:book.video.chapters.map(ch=>fingerprint(episodeKey(ch)))}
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
// Hash chapter boundaries and all ordered *original* paths. No pictures, dialogue,
// chapter titles or translation data are fetched or stored for this comparison.
function prefixHash(book:Pick<Book,'comic'>,counts:number[]) {
  return digest(JSON.stringify(counts.map((n,i)=>book.comic.chapters[i].pages.slice(0,n).map(p=>p.src))))
}
export async function withPages(book:ListingContent):Promise<Baseline> {
  const next=baseline(book)
  if (!('comic'in book)) return next
  const counts=book.comic.chapters.map(ch=>ch.pages.length)
  return {...next,pages:{counts,hash:await prefixHash(book,counts)}}
}
type Append={chapter:number;page:number;count:number;title:string}
export async function appendedPages(before:Baseline,book:ListingContent):Promise<Append[]|null>{
  if (!before.pages) return []
  if (!('comic'in book)||before.kind!=='comic') return null
  const {counts,hash}=before.pages
  const chapters=book.comic.chapters
  if (chapters.length<counts.length||counts.some((n,i)=>chapters[i].pages.length<n)||await prefixHash(book,counts)!==hash) return null
  const paths=new Map<string,number>()
  for (const ch of chapters) for (const {src} of ch.pages) paths.set(src,(paths.get(src)??0)+1)
  const extra:Append[]=[]
  for (const [chapter,page] of counts.entries()) {
    const {pages,title}=chapters[chapter]
    if (pages.length===page) continue
    // Reused files might be a moved or repeated page. Let the reader check.
    if (pages.slice(page).some(p=>paths.get(p.src)!==1)) return null
    extra.push({chapter,page,count:pages.length-page,title:comicLocation(title,chapter,pages[page],page)})
  }
  return extra
}
