import { useEffect, useState } from 'react'
import { Bell, BellRing, RotateCw } from 'lucide-react'
import { readSaved,libraryByKey,writeSaved } from './library.ts'
import { parseManifest,type Entry } from './model.ts'
import { parseNovel } from './novel.ts'
import { parseVideo, type LibraryWork } from './video.ts'
import { rawUrl,requestText } from './sources.ts'
import { additions,appendedPages,withPages,baseline,canFollow,watched,type Baseline,type ListingContent } from './subscriptions.ts'

const list=()=>watched(readSaved('subscriptions'))
export function changeFollow(key:string,baseline?:Baseline) {
  const rest=list().filter(s=>s.key!==key)
  if(baseline)rest.unshift({key,baseline})
  return rest.length<=100&&writeSaved('subscriptions',rest)
}
export function Follow({book}:{book:LibraryWork}) {
  const [watch,set]=useState(()=>list().find(s=>s.key===book.key)?.baseline)
  const active=!!watch
  const [busy,setBusy]=useState(false)
  const [error,fail]=useState(false)
  if(!canFollow(book))return null
  return <>
    <button className="nt-item" aria-pressed={active} disabled={busy} onClick={()=>{
      const next=active?undefined:baseline(book)
      const ok=changeFollow(book.key,next)
      fail(!ok)
      if(ok)set(next)
    }}>{active?<BellRing/>:<Bell/>}<span>{active?'已订阅更新':'订阅更新'}<small>{active?'点击取消订阅':'video'in book?'进书架时查新集':'进书架时查新章'}</small></span></button>
    {active&&'comic' in book&&<label className="nt-item">
      <input type="checkbox" checked={!!watch.pages} disabled={busy} onChange={async e=>{
        setBusy(true)
        try {
          const next=e.target.checked?await withPages(book):baseline(book)
          const ok=changeFollow(book.key,next)
          fail(!ok)
          if(ok)set(next)
        }catch{fail(true)}finally{setBusy(false)}
      }}/>
      <span>也关注卷末追加页<small>切换后以当前目录为起点</small></span>
    </label>}
    {error&&<p role="alert">订阅未保存，请检查本机存储或 100 部订阅上限。</p>}
  </>
}
async function current(entry:Entry,signal:AbortSignal):Promise<ListingContent>{
  const s=entry.source
  if(s.kind==='sample'){
    const work=libraryByKey.get(entry.key)
    if(work)return work
  }else if(s.kind==='github'&&!s.file){
    const raw=await requestText(rawUrl(s,s.video?'video.json':s.novel?'novel.json':'comic.json'),signal)
    if(raw){
      const data=JSON.parse(raw.replace(/^\uFEFF/,''))
      return s.video?{video:parseVideo(data)}:s.novel?{novel:parseNovel(data,{reading:true})}:{comic:parseManifest(data,{reading:true})}
    }
  }
  throw Error('无法核对目录')
}
type Result={extra?:Awaited<ReturnType<typeof appendedPages>>;fresh?:number[]|null; title?:string; next?:Baseline; error?:boolean}
export function ReaderSubscriptions({books,open}:{books:Entry[];open:(entry:Entry,chapter:number,page?:number)=>void}){
  const [n,bump]=useState(0)
  const [statuses,set]=useState<Record<string,Result>>({})
  const [failed,fail]=useState(false)
  const subs=list().flatMap(w=>{
    const book=books.find(b=>b.key===w.key)
    return book?[{book,before:w.baseline}]:[]
  })
  const signature=subs.map(s=>s.book.key).join('\n')
  useEffect(()=>{
    const abort=new AbortController()
    const pending=[...subs]
    set({})
    async function worker(){
      while(pending.length&&!abort.signal.aborted){
        const {book,before}=pending.shift()!
        let res:Result
        try{
          const work=await current(book,abort.signal)
          const fresh=additions(before,work)
          const title=fresh?.length?('video'in work?work.video:'novel'in work?work.novel:work.comic).chapters[fresh[0]].title:undefined
          const extra=await appendedPages(before,work)
          res={fresh,title,extra,next:before.pages?await withPages(work):baseline(work)}
        }catch{res={error:true}}
        if(!abort.signal.aborted)set(s=>({...s,[book.key]:res}))
      }
    }
    void worker();void worker()
    return ()=>abort.abort()
  },[signature,n])
  if(!subs.length)return null
  const rows=subs.map(it=>({...it,res:statuses[it.book.key]}))
  const news=rows.filter(r=>r.res?.extra?.length||r.res?.fresh?.length)
  const uncertain=(res?:Result)=>res?.fresh===null||res?.extra===null
  const review=rows.filter(r=>uncertain(r.res)).length
  const tracking=rows.some(row=>row.before.pages||row.book.video)
  const pending=rows.filter(r=>!r.res).length
  const errors=rows.filter(r=>r.res?.error).length
  function change(key:string,next?:Baseline){
    const ok=changeFollow(key,next)
    fail(!ok)
    if(ok)set(s=>({...s,[key]:{fresh:[],next}}))
  }
  return <details className="nt-subscriptions">
    <summary><Bell size={17}/><strong>我的订阅 · {subs.length}</strong>
      <span role="status">{news.length?news.length+(tracking?' 部有更新':' 部有新章'):review?review+' 部请核对目录':pending?'正在核对…':errors?'未能全部核对':tracking?'暂无更新':'暂无新章'}{errors?' · '+errors+' 部未核对':''}</span></summary>
    <div className="nt-sub-info"><p>打开书架时核对订阅作品的清单，不下载正文图片或视频。记录保存在本机。</p>
      <button className="link" disabled={pending>0} onClick={()=>bump(n+1)}><RotateCw size={15}/>重新检查</button></div>
    {rows.map(({book,res})=><div key={book.key} className="nt-sub-row">
      <strong>{book.title}</strong>
      {!res?'核对中…':res.error?'核对失败，保留原记录':uncertain(res)?'页序或目录有变化，请查看目录':
        !res.fresh?.length&&!res.extra?.length?book.video?'暂无新集':res.next?.pages?'暂无更新':'暂无新章':null}
      {!!res?.fresh?.length&&<button className="link" onClick={()=>open(book,res.fresh![0])}>新增 {res.fresh.length} {book.video?'集':book.novel?'章':/^(番外|特别篇|附录)|卷/.test(res.title??'')?'个章节':'话'} · {res.title} · {book.video?'去观看':'去阅读'}</button>}
      {res?.extra?.map(a=><button className="link" key={a.chapter} onClick={()=>open(book,a.chapter,a.page)}>
        追加 {a.count} 页 · {a.title} · 去阅读</button>)}
      {res?.next&&(uncertain(res)||!!res.fresh?.length||!!res.extra?.length)&&<button className="link" onClick={()=>change(book.key,res.next)}>标为已知</button>}
      <button className="link" onClick={()=>change(book.key)}>取消订阅</button>
    </div>)}
    {failed&&<p role="alert">浏览器未能保存变更。</p>}
  </details>
}
