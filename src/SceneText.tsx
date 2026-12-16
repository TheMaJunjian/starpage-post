import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { ChevronLeft, ChevronRight, LocateFixed, ScanText } from 'lucide-react'
import { sceneKinds, type Rect, type SceneText } from './guided.ts'
import type { Page } from './model.ts'
import { languageName } from './editions.ts'
import { IconButton, Modal } from './ui.tsx'
import './sceneText.css'

export type ShowScene = (index:number,id?:string,regions?:SceneText[])=>void
export type SceneSelection = {page:Page;index?:number;id?:string;surface:HTMLElement|null}

export function SceneButton({regions,open}:{regions?:SceneText[];open:()=>void}) {
  if (!regions?.length) return null
  return <button className="scene-button" title="点原图中的文字，或在这里逐处查看" aria-haspopup="dialog"
    aria-label={'画内文字，'+regions.length+' 处'} onClick={open}>
    <ScanText size={18}/><span>画内字</span><b>{regions.length}</b>
  </button>
}

export function scenePosition([x,y,w,h]:Rect):CSSProperties {
  return {left:x*100+'%',top:y*100+'%',width:w*100+'%',height:h*100+'%'}
}

// In guided mode the artwork is already a button. Its click handler handles the
// spans, with the same keyboard-accessible reader available in the toolbar.
export function SceneZones({regions,style,open}:{regions:SceneText[];style:CSSProperties;open?:(id:string)=>void}) {
  return <span className="scene-zones" style={style} aria-hidden={!open||undefined}>
    {regions.map(({id,kind,rect},i)=>open?
      <button key={id} className="scene-hit" style={scenePosition(rect)} data-scene={id} aria-haspopup="dialog"
        aria-label={'查看'+sceneKinds[kind??'other']+'，第 '+(i+1)+' 处'}
        onClick={e=>{e.stopPropagation();open(id)}}/>:
      <span key={id} className="scene-hit" style={scenePosition(rect)} data-scene={id}/>)}
  </span>
}

// Draw only from an already loaded page, including its low-bandwidth variant.
// Never load a second file or read/export pixel data from a cross-origin canvas.
function Detail({img,rect}:{img:HTMLImageElement;rect:Rect}) {
  const ref=useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{
    const canvas=ref.current!
    const [x,y,w,h]=rect
    const iw=img.naturalWidth,ih=img.naturalHeight
    if (!iw||!ih) return
    const scale=Math.min(840/(w*iw),320/(h*ih),3)
    canvas.width=Math.max(1,Math.round(w*iw*scale))
    canvas.height=Math.max(1,Math.round(h*ih*scale))
    canvas.getContext('2d')?.drawImage(img,x*iw,y*ih,w*iw,h*ih,0,0,canvas.width,canvas.height)
  },[img,rect])
  return <div className="scene-detail" aria-hidden="true"><canvas ref={ref}/></div>
}

export function SceneDialog({selection,original,language,remember,close}:{
  selection:SceneSelection;original?:string;language:string;remember?:(lang:string)=>void;close:()=>void
}) {
  const {page,index,id,surface}=selection
  const regions=page.sceneText!
  const [number,select]=useState(()=>Math.max(0,regions.findIndex(r=>r.id===id)))
  const region=regions[number]
  const languages=Object.keys(page.translations??{}).filter(code=>{
    const map=page.translations![code].sceneText
    return map && regions.some(r=>Object.hasOwn(map,r.id))
  })
  const [lang,choose]=useState(()=>language||languages.find(code=>Object.hasOwn(page.translations![code].sceneText!,region.id))||languages[0]||'')
  const map=page.translations?.[lang]?.sceneText
  const text=map && Object.hasOwn(map,region.id)?map[region.id]:undefined
  const hit=surface?.querySelector<HTMLElement>('[data-scene="'+region.id+'"]')
  const img=hit && surface?.querySelector<HTMLImageElement>('img')
  const kind=sceneKinds[region.kind??'other']
  function locate() {
    close()
    requestAnimationFrame(()=>{
      if (!hit?.isConnected) return
      hit.scrollIntoView({block:'nearest',inline:'nearest'})
      hit.animate([{boxShadow:'inset 0 0 0 2px white, 0 0 0 3px #d83b26'},{boxShadow:'none'}],
        {duration:2200,easing:'ease-in'})
    })
  }
  return <Modal title="画内文字" close={close} variant="scene-dialog">
    <div className="scene-nav">
      <span>{index===undefined?'示例':'第 '+(index+1)+' 页'}</span>
      {regions.length>3 ? <select aria-label="选择画内文字" value={number} onChange={e=>select(Number(e.target.value))}>
        {regions.map((r,i)=><option key={r.id} value={i}>{i+1} · {sceneKinds[r.kind??'other']} · {r.text.slice(0,24)}</option>)}
      </select> : <strong><ScanText size={17}/>{kind}</strong>}
      {regions.length>1 && <div>
        <IconButton label="上一处" disabled={!number} onClick={()=>select(number-1)}><ChevronLeft size={17}/></IconButton>
        <span>{number+1} / {regions.length}</span>
        <IconButton label="下一处" disabled={number===regions.length-1} onClick={()=>select(number+1)}><ChevronRight size={17}/></IconButton>
      </div>}
    </div>
    {img?.complete && !!img.naturalWidth && <Detail img={img} rect={region.rect}/>}
    <div aria-live="polite" aria-atomic="true" className="scene-copy">
      <div className="scene-label">原文</div>
      <p lang={original} dir="auto">{region.text}</p>
      {lang && <>
        <div className="scene-label">译文
          {languages.length>1 || (!languages.includes(lang) && languages.length>0) ?
            <select value={lang} onChange={e=>{choose(e.target.value);remember?.(e.target.value)}} aria-label="画内文字译文语言">
              {[...new Set([lang,...languages])].map(code=><option key={code} value={code}>{languageName(code)}</option>)}
            </select>:<span>{languageName(lang)}</span>}
        </div>
        {text?<p lang={lang} dir="auto">{text}</p>:<p className="scene-missing">此处暂无该语言译文。</p>}
      </>}
    </div>
    {hit && <button className="scene-locate" onClick={locate}><LocateFixed size={16}/>在画中定位</button>}
  </Modal>
}
