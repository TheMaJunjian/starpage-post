import { useEffect, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { keyFor, readNotes, spotId, spotLabel, type Spot, type Stamp } from './notebook.ts'
import { comicSummary, quote, storyText } from './readingText.ts'
import { readSaved, type Preferences } from './library.ts'
import { useQuality } from './useQuality.ts'
import { displayPage } from './editions.ts'
import { focusOf } from './guided.ts'
import type { Work } from './novel.ts'
import type { Book } from './model.ts'

type Props={book:Work;recent:Stamp[];pick?:(s:Spot)=>void;thumbnail?:(s:Spot)=>string|undefined;at?:Spot}
export function RecentPages({book,recent,pick,thumbnail,at}:Props) {
  const [frequent,sort]=useState(false)
  const latest=recent.filter(r=>!at||spotId(at)!==spotId(r.spot))
  const revisits=recent.filter(r=>r.times>1).sort((a,b)=>b.times-a.times)
  const rows=(frequent?revisits:latest).slice(0,12)
  const [snippets,set]=useState<Record<string,string>>({})
  const [show,preview]=useState(false)
  useEffect(()=>{
    if(!('novel'in book))return
    const abort=new AbortController()
    async function load(){
      if(!('novel'in book))return
      const chapters=new Map<string,string[]>()
      for(const {spot:s} of rows){
        if(abort.signal.aborted)break
        const key=s.chapter+'/'+(s.language||'')
        if(!chapters.has(key))chapters.set(key,await storyText(book,s.chapter,s.language||'',abort.signal).catch(()=>[]))
        if(!abort.signal.aborted)set(prev=>({...prev,[spotId(s)]:quote(chapters.get(key)?.[s.paragraph??0]||'暂时无法读取这一段')}))
      }
    }
    void load()
    return ()=>abort.abort()
  },[book,frequent])
  return <>
    {!!revisits.length&&<div className="nt-choices">
      <button aria-pressed={!frequent} onClick={()=>sort(false)}>最近读过</button>
      <button aria-pressed={frequent} onClick={()=>sort(true)}>常翻位置</button></div>}
    {!!thumbnail&&rows.length>0&&<label className="nt-check"><input type="checkbox" checked={show} onChange={e=>preview(e.target.checked)}/>按需加载整页缩略图（会下载对应图片）</label>}
    {!rows.length&&<p className="nt-empty">还没有其他足迹，读过几页再来回看。</p>}
    {rows.map(({spot:s,times})=>{
      const key=spotId(s)
      const thumb=show&&thumbnail?.(s)
      const content=<>
        {thumb&&<img alt="" referrerPolicy="no-referrer" loading="lazy" src={thumb}/>}
        <span><small>{spotLabel(book,s)}{times>1?' · 读过 '+times+' 次':''}</small>
        {'novel'in book?snippets[key]:comicSummary(book,s)||book.comic.chapters[s.chapter].title}</span>
      </>
      return pick?<button key={key} className="nt-hit" onClick={()=>pick(s)}>{content}<ChevronRight size={16}/></button>:
        <div key={key} className="nt-hit">{content}</div>
    })}
  </>
}

function ComicRecap({book,recent,prefs}:{book:Book;recent:Stamp[];prefs:Preferences}){
  const {lite,images,error}=useQuality(book,prefs,()=>{})
  return <>
    {lite&&error&&<p>省流版暂不可用，仅显示文字。</p>}
    <RecentPages book={book} recent={recent} thumbnail={s=>{
      const page=book.comic.chapters[s.chapter].pages[s.page]
      if(focusOf(page,s)!=='page')return
      const path=displayPage(page,{language:s.language||'',images:!!s.images},new Set()).src
      return lite?images?.get(path)?.url:book.image(path)
    }}/>
  </>
}
export default function BeforeReading({book,prefs}:{book:Work;prefs:Preferences}) {
  const [recent]=useState(()=>readNotes(book,readSaved(keyFor(book.key))).recent)
  const [open,expand]=useState(false)
  if(!recent.length)return null
  return <details className="nt-readback" onToggle={e=>expand(e.currentTarget.open)}>
    <summary>续读前回看{'novel'in book?'（读取对应章节）':''}</summary>
    {open&&('novel'in book?<RecentPages book={book} recent={recent}/>:<ComicRecap book={book} prefs={prefs} recent={recent}/>)}
  </details>
}
