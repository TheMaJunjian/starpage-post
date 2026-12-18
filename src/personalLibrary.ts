import { audioType, maxClip } from './audioFiles.ts'
import { isObject } from './manifest.ts'
import { fingerprint } from './notebook.ts'
import type { Work } from './novel.ts'
import { anchorId, readAnchor, type Anchor } from './readerAnchors.ts'

export type Ink='honey'|'mint'|'rose'
export type PrivateEntry = Anchor & {note?:string;ink?:Ink;voice?:string}
export type Change = {entry:PrivateEntry;clip?:Blob}
export type PacketKind='notes'|'voices'
export const colors:Record<Ink,string>={honey:'杏黄',mint:'薄荷',rose:'蔷薇'}
export const maxItems=3000
export const maxPack=40*1024*1024
function signature(book:Work){
  const title='novel'in book?book.novel:book.comic
  // Match a locally opened copy with the same published work, not a directory name.
  return fingerprint(JSON.stringify(['novel'in book?'novel':'comic',title.title,title.author]))
}

export async function verifiedAudio(input:Blob){
  if(!input.size||input.size>maxClip)throw Error('单段音频应非空，最大 12 MiB。')
  const type=audioType(new Uint8Array(await input.slice(0,80).arrayBuffer()))
  if(!type)throw Error('无法识别音频。请用 WAV、MP3、M4A、Ogg、Opus 或 WebM。')
  return input.slice(0,input.size,type)
}

function base64(bytes:Uint8Array){
  let text=''
  for(let n=0;n<bytes.length;n+=24576)text+=btoa(String.fromCharCode(...bytes.subarray(n,n+24576)))
  return text
}

export async function pack(book:Work,kind:PacketKind,list:PrivateEntry[],load:(key:string)=>Promise<Blob|undefined>){
  const items=[]
  let size=0
  for(const entry of list){
    const {at,stamp}=entry
    if(kind==='notes'){
      if(entry.note||entry.ink)items.push({at,stamp,note:entry.note,ink:entry.ink})
      continue
    }
    if(!entry.voice)continue
    const clip=await load(anchorId(entry))
    if(!clip)throw Error('找不到本机录音，请重新打开作品再试。')
    size+=Math.ceil(clip.size/3)*4
    if(size>maxPack)throw Error('配音包超过 40 MiB，请分批选择。')
    // No original text, path, browsing history, user metadata or notes.
    items.push({at,stamp,data:base64(new Uint8Array(await clip.arrayBuffer()))})
  }
  if(!items.length)throw Error(kind==='notes'?'还没有私人批注或划线。':'还没有保存的个人配音。')
  const blob=new Blob([JSON.stringify({starpage:1,kind,work:signature(book),items})],{type:'application/json'})
  if(blob.size>maxPack)throw Error('文件超过 40 MiB，请分批选择。')
  return blob
}

export async function unpack(book:Work,kind:PacketKind,file:Blob){
  if(!file.size||file.size>maxPack)throw Error('只接受非空、最大 40 MiB 的星页 JSON 包。')
  const value:unknown=JSON.parse(await file.text())
  if(!isObject(value)||value.starpage!==1||value.kind!==kind||!Array.isArray(value.items)||
    !value.items.length||value.items.length>maxItems)throw Error('请选择相应类型的星页导出包。')
  if(value.work!==signature(book))throw Error('这个包属于另一部作品，未导入。')
  const seen=new Set<string>()
  const list:Change[]=[]
  for(const row of value.items){
    const anchor=readAnchor(book,row)
    if(!anchor||!isObject(row)||seen.has(anchorId(anchor)))throw Error('包中位置无效、重复或原稿已变动，未导入。')
    seen.add(anchorId(anchor))
    if(kind==='notes'){
      const {note,ink}=row
      if(ink!==undefined&&(typeof ink!=='string'||!Object.hasOwn(colors,ink))||
        note!==undefined&&(typeof note!=='string'||note.length>2000)||!ink&&!note)throw Error('批注格式有误，未导入。')
      list.push({entry:{...anchor,note,ink:ink as Ink|undefined}})
    }else{
      if(typeof row.data!=='string'||!row.data.length||row.data.length>maxClip*4/3+4)throw Error('音频无效或过大。')
      const data=atob(row.data)
      const bytes=new Uint8Array(data.length)
      for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i)
      const clip=await verifiedAudio(new Blob([bytes]))
      list.push({entry:{...anchor,voice:'导入的配音'},clip})
    }
  }
  return list
}

export function mergeEntries(existing:PrivateEntry[],changes:Change[],kind:PacketKind,overwrite:boolean){
  const index=new Map(existing.map(v=>[anchorId(v),v]))
  const merged:Change[]=[]
  for(const {entry,clip} of changes){
    const old=index.get(anchorId(entry))
    if(!overwrite&&old&&(kind==='voices'?old.voice:old.note||old.ink))continue
    merged.push({entry:{...old,...entry},clip})
  }
  return merged
}

// One transaction for metadata and recordings. Opening a book reads metadata
// only. Nothing is stored for a local preview or a file-system import.
function database(){
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const r=indexedDB.open('starpage-personal-v1',1)
    r.onupgradeneeded=()=>{
      r.result.createObjectStore('entries')
      r.result.createObjectStore('voices')
    }
    r.onblocked=r.onerror=()=>reject(Error('浏览器未提供本机保存空间。'))
    r.onsuccess=()=>resolve(r.result)
  })
}
async function transaction<T>(write:boolean,run:(tx:IDBTransaction)=>()=>T){
  const db=await database()
  try{
    return await new Promise<T>((resolve,reject)=>{
      const tx=db.transaction(['entries','voices'],write?'readwrite':'readonly')
      tx.onabort=()=>reject(tx.error??Error('本机记录保存失败。'))
      try{
        const result=run(tx)
        tx.oncomplete=()=>resolve(result())
      }catch(e){tx.abort();reject(e)}
    })
  }finally{db.close()}
}
const range=(book:string)=>IDBKeyRange.bound([book,''],[book,'\uffff'])
export function listEntries(key:string){
  return transaction(false,tx=>{
    const request=tx.objectStore('entries').getAll(range(key))
    return ()=>request.result as PrivateEntry[]
  })
}
export function loadClip(book:string,key:string){
  return transaction(false,tx=>{
    const r=tx.objectStore('voices').get([book,key])
    return ()=>{
      const file=r.result as {type:string;bytes:ArrayBuffer}|Blob|undefined
      return !file||file instanceof Blob?file:new Blob([file.bytes],{type:file.type})
    }
  })
}
export async function commitEntries(book:string,changes:Change[]){
  // Read outside the transaction. WebKit may not finish an IndexedDB write
  // for a Blob backed by a file, including in a private browsing session.
  const audio=new Map<string,{type:string;bytes:ArrayBuffer}>()
  for(const {entry,clip} of changes)if(clip)audio.set(anchorId(entry),{type:clip.type,bytes:await clip.arrayBuffer()})
  return transaction(true,tx=>{
    const entries=tx.objectStore('entries'),voices=tx.objectStore('voices')
    for(const {entry,clip} of changes){
      const k=[book,anchorId(entry)]
      if(entry.note||entry.ink||entry.voice)entries.put(entry,k)
      else entries.delete(k)
      if(clip)voices.put(audio.get(k[1]),k)
      else if(!entry.voice)voices.delete(k)
    }
    return ()=>undefined
  })
}
export function forgetEntries(book:string){
  return transaction(true,tx=>{
    for(const store of ['entries','voices'])tx.objectStore(store).delete(range(book))
    return ()=>undefined
  }).catch(()=>{})
}
