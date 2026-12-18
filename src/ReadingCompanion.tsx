import { useState } from 'react'
import { ArrowUpRight, ChevronLeft, ChevronRight, GitFork, Undo2 } from 'lucide-react'
import { anchorSpot } from './guideAccess.ts'
import { entire } from './guided.ts'
import { guideNames, type Detail, type GuideItem } from './readingGuide.ts'
import { spotLabel, type Spot } from './notebook.ts'
import type { Navigation } from './NoteBar.tsx'

// Zoom the very same page locally. Opening the guide or stepping between
// details never asks for a higher-quality image than the reader selected.
function Details({steps,src}:{steps:Detail[];src?:string}){
  const [index,set]=useState(0)
  const [ratio,measure]=useState(0)
  const [broken,fail]=useState(false)
  const current=steps[index-1]
  const [x,y,w,h]=current?.rect??entire
  const fit=ratio*w/h
  if(!src||broken)return <p role="status">当前画质的图片暂时不可用，请回到本页重试。</p>
  return <div className="nt-detail">
    <div className="nt-crop" aria-live="polite">
      <div style={{width:fit?'min(100%, '+fit*45+'dvh)':'100%',aspectRatio:fit||1}}>
        <img draggable={false} alt={current?.title||'本页原画'} referrerPolicy="no-referrer" src={src}
          onLoad={e=>measure(e.currentTarget.naturalWidth/e.currentTarget.naturalHeight)} onError={()=>fail(true)}
          style={{width:100/w+'%',height:100/h+'%',top:-y/h*100+'%',left:-x/w*100+'%',opacity:ratio?1:0}}/>
      </div>
    </div>
    <p aria-live="polite">{!index?'全景':current?index+' / '+steps.length+'　'+current.title:'回到全景'}</p>
    <div className="nt-buttons">
      <button className="secondary" disabled={!index} onClick={()=>set(index-1)}><ChevronLeft size={16}/>上一步</button>
      <button className="primary" onClick={()=>set(index>steps.length?0:index+1)}>
        {index>steps.length?'从头看':index===steps.length?'看全景':'下一处'}<ChevronRight size={16}/></button>
    </div>
  </div>
}
export function ReadingCompanion({book,notes,at,items,go,art}:{items:GuideItem[];art?:string}&Navigation){
  const [reveal,show]=useState<number[]>([])
  const [focus,setFocus]=useState<number>()
  const preview=(s:Spot)=>{
    if(!notes.hold)notes.clip(at)
    go(s)
  }
  return <>
    <p className="nt-description">这里的内容来自作品清单。回看时自动夹住当前位置。{items.some(i=>i.kind==='choice')&&(notes.hold?'临时翻查期间，选择分支也会保留原进度。':'选择分支会记录新的阅读进度。')}</p>
    {items.map((item,i)=>{
      const point=anchorSpot(book,item.at,at)
      const hidden=item.kind==='behind'&&!reveal.includes(i)
      const destination='to' in item&&item.to&&typeof item.to!=='string'?anchorSpot(book,item.to,at):undefined
      return <section className="nt-companion" key={i}>
        <small>{guideNames[item.kind]} · {spotLabel(book,point)}</small>
        {hidden?<button className="secondary" onClick={()=>show([...reveal,i])}>查看幕后 · 可能剧透</button>:<>
          {item.kind!=='choice'&&<h3>{item.title}</h3>}
          {'text'in item&&<p>{item.text}</p>}
          {item.kind==='companion'&&<a className="secondary" href={item.to} target="_blank" rel="noopener noreferrer">
            在新标签页看{item.at.page?'小说':'漫画'}<ArrowUpRight size={16}/></a>}
          {item.kind==='detail'&&(focus===i?<Details src={art} steps={item.steps}/>:
            <button className="secondary" onClick={()=>setFocus(i)}>从全景开始 · {item.steps.length} 处细节</button>)}
          {destination&&(item.kind==='choice'?<button className="primary" onClick={()=>{
            notes.setBranches(stack=>[...stack.slice(-31),{from:at,title:item.title,to:destination}])
            notes.setRoute(undefined)
            go(destination)
          }}><GitFork size={16}/>{item.title}</button>:
            <button className="secondary" onClick={()=>preview(destination)}>
              <Undo2 size={16}/>回看{spotLabel(book,destination)}</button>)}
        </>}
      </section>
    })}
  </>
}
