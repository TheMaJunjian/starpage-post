import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Download } from 'lucide-react'
import { downloadBlob, listedByKey } from './library.ts'
import { message } from './model.ts'
import { byteLabel, loadLite, selectedLite, type LiteImages } from './lite.ts'
import type { OfflineProgress } from './offline.ts'
import { externalCount, packageName } from './offlinePlan.ts'
import type { LibraryWork } from './video.ts'
import './offline.css'

type Picker=(options:{suggestedName:string;types:{description:string;accept:Record<string,string[]>}[]})=>
  Promise<{createWritable:()=>Promise<WritableStream<Uint8Array<ArrayBuffer>>>}>

export function OfflineDownload({book,available=false,images,onOpen}:{
  book:LibraryWork; available?:boolean; images?:LiteImages; onOpen?:()=>void
}){
  const [open,expand]=useState(false)
  const [lite,choose]=useState(available||!!images)
  const [direct,stream]=useState(false)
  const [status,show]=useState('')
  const [error,warn]=useState('')
  const [busy,run]=useState(false)
  const [progress,update]=useState<OfflineProgress>()
  const pending=useRef<AbortController>(undefined)
  const card=useRef<HTMLElement>(null)
  useEffect(()=>()=>pending.current?.abort(),[])
  useEffect(()=>{if(open)card.current?.scrollIntoView({block:'nearest'})},[open])
  if(book.source.kind==='local'||book.inferred&&'comic'in book)return null
  const hasLite=available||!!images
  const external=open?externalCount(book):0
  const picker=(window as Window&{showSaveFilePicker?:Picker}).showSaveFilePicker
  const estimate=open&&images?(lite?[...new Map([...images.values()].map(asset=>[asset.url,asset])).values()]:[...images.values()])
    .reduce((sum,asset)=>sum+(lite?asset.bytes:asset.original),0):0
  const excessive=estimate>4_200_000_000
  function cancel(){
    pending.current?.abort()
    pending.current=undefined
    run(false);show('已取消下载。');update(undefined)
  }
  async function start(){
    if(pending.current)return
    const task=new AbortController()
    const {signal}=task
    pending.current=task
    run(true);show('正在准备离线包…');warn('');update(undefined)
    const name=packageName(book,lite)
    let sink:WritableStreamDefaultWriter<Uint8Array<ArrayBuffer>>|undefined
    try{
      const destination=direct&&picker?await picker.call(window,{suggestedName:name,
        types:[{description:'星页离线包',accept:{'application/zip':['.zip']}}]}):undefined
      signal.throwIfAborted()
      const {createOffline}=await import('./offline.ts')
      const selected=lite&&'comic'in book?images??await loadLite(book.source,book.comic,
        selectedLite(book.source,listedByKey.get(book.key)?.lite,history.state?.liteRef),signal):undefined
      signal.throwIfAborted()
      if(destination)sink=(await destination.createWritable()).getWriter()
      const zip=await createOffline(book,selected,signal,value=>{if(!signal.aborted)update(value)},sink)
      signal.throwIfAborted()
      if(!sink)downloadBlob(zip,name)
      show((sink?'已写入所选文件。':'已生成离线包，请在浏览器下载记录中查看。')+'解压后打开 index.html 即可阅读。')
    }catch(e){
      if(!signal.aborted){
        if(e instanceof DOMException&&e.name==='AbortError')show('已取消下载。')
        else{show('');warn('未能生成完整离线包。'+message(e)+(lite?' 可重试或手动选择原图。':''))}
      }
    }finally{
      if(pending.current===task){pending.current=undefined;run(false);update(undefined)}
    }
  }
  return <section ref={card} className="offline-card">
    <button type="button" className="link" aria-expanded={open} disabled={busy}
      onClick={()=>{if(!open)onOpen?.();expand(!open)}}>
      <Download size={16}/>下载离线包<ChevronDown size={16}/>
    </button>
    {open&&<div>
      {hasLite&&<label>离线画质<select value={lite?'lite':'original'} disabled={busy}
        onChange={e=>{choose(e.target.value==='lite');show('');warn('')}}>
        <option value="lite">省流版</option><option value="original">原图版</option>
      </select></label>}
      <p>仅下载本作清单引用的公开资源，包含已有译文与配音。{estimate?'图片约 '+byteLabel(estimate)+'，另有文字和媒体文件。':''}请留足空间，建议使用无线网络。</p>
      {excessive&&<p role="alert">图片已超过单包容量，请选择省流版或到原仓库分次获取。</p>}
      {external>0&&<p className="offline-alert">有 {external} 个外站片源不包含在包内，仍需联网点播。</p>}
      {picker&&<label><input type="checkbox" checked={direct} disabled={busy} onChange={e=>stream(e.target.checked)}/>边下载边写入文件，适合大作品</label>}
      <p>解压后打开 index.html，也可在星页选择本地文件夹。请尊重作者的使用许可。</p>
      {progress&&<progress value={progress.done} max={progress.total||1} aria-label="下载进度"/>}
      {(status||progress)&&<p role="status">{progress?'已收集 '+progress.done+' / '+progress.total+' 个文件'+(progress.bytes?' · '+byteLabel(progress.bytes):''):status}</p>}
      {error&&<p role="alert">{error}</p>}
      {busy?<button className="secondary" onClick={cancel}>取消下载</button>:
        <button className="primary" onClick={start} disabled={excessive}>{error?'重试下载':'开始下载'}</button>}
    </div>}
  </section>
}
