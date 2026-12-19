import { maxClip } from './audioFiles.ts'
import { imageProblem } from './checks.ts'
import { digest, type LiteImages } from './lite.ts'
import { decodeVtt, mediaProblem } from './mediaChecks.ts'
import { message } from './model.ts'
import { decodeText, MAX_TEXT } from './novel.ts'
import { offlineIndex, offlinePages } from './offlinePages.ts'
import { offlinePlan, type OfflineAsset } from './offlinePlan.ts'
import { type LibraryWork, MAX_VIDEO, MAX_VTT } from './video.ts'
import { zipWriter } from './zipWriter.ts'

export type OfflineProgress={done:number;total:number;bytes:number}
const maxSize={picture:MAX_VIDEO,voice:maxClip,video:MAX_VIDEO,text:MAX_TEXT,caption:MAX_VTT}

async function readAsset(file:OfflineAsset,book:LibraryWork,signal:AbortSignal){
  signal.throwIfAborted()
  // Standalone public TXT / Markdown works have already been split into virtual chapters.
  if(file.kind==='text'&&'novel'in book&&book.inferred)return new Blob([await book.loadText(file.path,signal)])
  let response:Response
  try{
    response=await fetch(file.url,{signal:AbortSignal.any([signal,AbortSignal.timeout(120000)]),
      credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'})
  }catch{throw Error('无法连接到作品文件，请检查网络。')}
  const max=Math.min(file.bytes??Infinity,maxSize[file.kind])
  if(response.status!==200||!response.body||Number(response.headers.get('Content-Length'))>max){
    await response.body?.cancel()
    throw Error(response.status===200?'文件超出允许的大小。':'无法获取完整文件（'+response.status+'）。')
  }
  const stream=response.body.getReader()
  const parts:Uint8Array<ArrayBuffer>[]=[]
  let size=0
  try{
    for(;;){
      const chunk=await stream.read()
      if(chunk.done)break
      size+=chunk.value.byteLength
      if(size>max)throw Error('文件超出允许的大小。')
      parts.push(chunk.value)
    }
  }catch(e){await stream.cancel().catch(()=>{});throw e}
  signal.throwIfAborted()
  if(!size||file.bytes!==undefined&&size!==file.bytes)throw Error('文件大小与清单不符。')
  const blob=new Blob(parts)
  if(file.digest&&!(await digest(await blob.arrayBuffer())).startsWith(file.digest))throw Error('省流文件摘要不符。')
  if(file.kind!=='text'&&file.kind!=='caption'){
    const head=new Uint8Array(await blob.slice(0,256).arrayBuffer())
    const problem=file.kind==='video'?mediaProblem(file.name,size,head):imageProblem(file.name,size,head)
    if(problem)throw Error(problem.message)
  }
  return blob
}

// An interrupted stream is aborted. A browser download is only offered after all
// resources, the normalized manifest, and the static reading pages are present.
export async function createOffline(book:LibraryWork,lite:LiteImages|undefined,signal:AbortSignal,
  report:(progress:OfflineProgress)=>void,sink?:WritableStreamDefaultWriter<Uint8Array<ArrayBuffer>>){
  const zip=zipWriter(signal,sink)
  const job=new AbortController()
  const request=AbortSignal.any([signal,job.signal])
  try{
    signal.throwIfAborted()
    const {work,files,manifest,manifestName,external}=offlinePlan(book,lite)
    const pages=offlinePages(work)
    const add=({name,data}:{name:string;data:string})=>zip.add(name,new Blob([data]))
    let bytes=0,done=0
    const notify=()=>report({done,total:files.length,bytes})
    notify()
    await zip.add(manifestName,manifest)
    await add({name:'index.html',data:offlineIndex(work,external,!!lite)})
    for(const page of pages.chapters())await add(page)
    while(done<files.length){
      signal.throwIfAborted()
      const batch=files.slice(done,done+3)
      const group=batch.some(f=>f.kind==='video')?batch.slice(0,1):batch
      const blobs=await Promise.all(group.map(async file=>{
        try{return await readAsset(file,book,request)}
        catch(e){signal.throwIfAborted();throw Error(file.path+' · '+message(e))}
      }))
      for(const [i,blob] of blobs.entries()){
        const file=group[i]
        await zip.add(file.name,blob)
        if(file.kind==='text'){
          for(const doc of pages.text(file.name,decodeText(await blob.arrayBuffer())))await add(doc)
        }else if(file.kind==='caption'){
          await add(pages.captions(file.name,decodeVtt(new Uint8Array(await blob.arrayBuffer()))))
        }
        bytes+=blob.size
        done++
        notify()
      }
    }
    return await zip.finish()
  }catch(e){
    job.abort()
    zip.stop()
    signal.throwIfAborted()
    throw e
  }
}
