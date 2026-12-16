import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import {
  ArrowLeftRight, Bookmark, ChevronLeft, ChevronRight, Eye, EyeOff, ImageOff, Layers,
  List, MessageCircle, PanelsTopLeft, RotateCcw, Square, X,
} from 'lucide-react'
import { entire, focusOf, linkedSteps, sceneAt, stepsFor, type Focus, type Line, type PictureMode, type Point, type Rect } from './guided.ts'
import type { Book, Edition, Page, Position } from './model.ts'
import type { LiteImages } from './lite.ts'
import { SceneZones, type ShowScene } from './SceneText.tsx'
import { IconButton, Spinner } from './ui.tsx'
import './guided.css'

type StageProps={
  book:Book; edition:Edition; pos:Position; lite:boolean; images?:LiteImages
  prevPage:boolean; nextLabel:string; changeFocus:(focus:Focus)=>void
  seek:(cue?:string)=>void; turn:(direction:1|-1)=>void
  chapters:()=>void; original:()=>void; retry:()=>void; qualityError:string
  favorite?:()=>void; saved:boolean; showScene:ShowScene; regions?:Page['sceneText']
}

const pct=(n:number)=>100*n+'%'
export function frameStyle([x,y,w,h]:Rect):CSSProperties {
  return {width:pct(1/w),height:pct(1/h),left:pct(-x/w),top:pct(-y/h)}
}
function layerStyle([x,y,w,h]:Rect,offset:number,[left,top,width,height]:Rect):CSSProperties {
  return {width:pct(w/width),height:pct(h/height),left:pct((x+offset-left)/width),top:pct((y-top)/height)}
}
function croppedLine(line:Line,[x,y,w,h]:Rect):Line {
  function point([a,b]:Point):Point {return [(a-x)/w,(b-y)/h]}
  return {...line,at:line.at&&point(line.at),tail:line.tail&&point(line.tail)}
}

// The anchor lives in actual image coordinates, never in the letterboxing.
// Long translations remain readable in full in the adjacent transcript.
export function Bubble({line,text,lang,shift}:{line:Line;text:string;lang?:string;shift:number}) {
  const label=useRef<HTMLSpanElement>(null)
  const [size,measure]=useState({w:0,h:0,bw:0,bh:0,tooLong:false})
  useLayoutEffect(()=>{
    const b=label.current!, canvas=b.parentElement!
    const read=()=>{
      measure({w:canvas.clientWidth,h:canvas.clientHeight,bw:b.offsetWidth,bh:b.offsetHeight,tooLong:b.scrollHeight>b.clientHeight+1})
    }
    read()
    const observer=new ResizeObserver(read)
    observer.observe(b);observer.observe(canvas)
    return ()=>observer.disconnect()
  },[text])
  const {w,h,bw,bh,tooLong}=size
  const at=line.at??[0.5,0.14]
  const x=Math.max(bw/2+4,Math.min(w-bw/2-4,w*(at[0]+shift)))
  const y=Math.max(bh/2+4,Math.min(h-bh/2-4,h*at[1]))
  let tail=''
  if (line.tail && w && h) {
    const dx=(line.tail[0]+shift)*w-x, dy=line.tail[1]*h-y
    const distance=Math.hypot(dx,dy)
    if (distance>1) {
      const u=dx/distance,v=dy/distance
      const edge=Math.min(bw/(2*Math.abs(u)),bh/(2*Math.abs(v)))
      if (distance>edge+4) {
        const length=Math.min(distance,edge+Math.min(w*.068,44))
        const a=x+u*edge*.64,b=y+v*edge*.64,t=Math.min(bh*.36,16)
        tail=[a-v*t,b+u*t,x+u*length,y+v*length,a+v*t,b-u*t].join(' ')
      }
    }
  }
  return <span className="speech" aria-hidden="true" style={{visibility:!w||tooLong?'hidden':undefined}}>
    {tail && <svg className="speech-tail">
      {/* Draw the outline before filling both shapes so the tail joins the bubble without a seam. */}
      {['outline','paper'].map(pass=><g key={pass} stroke={pass==='paper'?'none':undefined}>
        <rect x={x-bw/2+1} y={y-bh/2+1} width={Math.max(0,bw-2)} height={Math.max(0,bh-2)}
          rx={line.speaker?Math.min(bh*.73,bw/2):3} ry={line.speaker?bh/2:3}/>
        <polygon points={tail}/>
      </g>)}
    </svg>}
    <span className={line.speaker?'speech-words':'speech-words voiceover'} ref={label} lang={lang} dir="auto"
      style={{left:x,top:y}}>{text}</span>
  </span>
}

function Art({src,layers,rect,url,problem,alt,pan,bubble,loading,background,regions}:{
  regions?:Page['sceneText']
  background:boolean
  src:string;layers:ReturnType<typeof sceneAt>['layers'];rect:Rect;url:(src:string)=>string|undefined
  problem:(src:string)=>void;alt:string;pan:number;bubble?:{line:Line;text:string;lang?:string};loading:boolean
}) {
  const [ratio,setRatio]=useState(0)
  const [loaded,setLoaded]=useState<Set<string>>(()=>new Set())
  const fit=ratio*rect[2]/rect[3]
  const ready=!loading&&!!ratio&&layers.every(l=>loaded.has(l.src))
  const shift=bubble?.line.follow?-(layers.find(l=>l.id===bubble.line.follow)?.shift??0)*pan/rect[2]:0
  // Background has a small overscan in depth mode. A static overlay keeps the base pixel-aligned.
  const base:Rect=background&&rect===entire?[.01+pan*.008,.01,.98,.98]:rect
  return <>
    {!ready&&<span className="guided-loading" role="status" aria-label="加载画面"><Spinner/></span>}
    <span className="guided-frame" style={{visibility:ready?'visible':'hidden',width:'min(100cqw, '+fit*100+'cqh)',aspectRatio:fit||1}}>
      {url(src)&&<img className="guided-page" draggable={false} referrerPolicy="no-referrer" src={url(src)} alt={alt}
        style={frameStyle(base)} onLoad={e=>setRatio(e.currentTarget.naturalWidth/e.currentTarget.naturalHeight)}
        onError={()=>problem(src)}/>}
      {layers.map(l=><img className="guided-layer" key={l.id} alt="" draggable={false} referrerPolicy="no-referrer"
        style={layerStyle(l.rect??entire,-(l.shift??0)*pan,rect)}
        src={url(l.src)} onLoad={()=>setLoaded(set=>new Set(set).add(l.src))} onError={()=>problem(l.src)}/>)}
      {regions&&ready&&<SceneZones regions={regions} style={frameStyle(base)}/>}
      {bubble&&<Bubble key={bubble.line.id} {...bubble} shift={shift}/>}
    </span>
  </>
}

function Artwork({book,page,pos,edition,images,lite,original,qualityError,retry,turn,step,mode,pan,hidden,advance,setPan,showScene,regions}:StageProps&{
  setPan:(x:number)=>void
  page:Page;step:number;mode:PictureMode;pan:number;hidden:boolean;advance:string
}) {
  const drag=useRef<{id:number;x:number;y:number;pan:number}|undefined>(undefined)
  const moved=useRef(false)
  const view=useRef<HTMLButtonElement>(null)
  const [failed,setFailed]=useState<Set<string>>(()=>new Set())
  const [attempt,setAttempt]=useState(0)
  const focus=focusOf(page,pos)
  const linked=focus==='linked'?linkedSteps(page)?.[step-1]:undefined
  const dialogue=focus==='dialogue'||linked?.line?page.dialogue:undefined
  const line=linked?.line??dialogue?.lines[step-1]
  const speech=linked&&line?page.dialogue!.lines.indexOf(line)+1:step
  const translation=page.translations?.[edition.language]
  const translated=line&&translation?.lines?.[line.id]
  const url=(name:string)=>lite?images?.get(name)?.url:book.image(name)
  const unavailable=(name:string)=>failed.has(name)||(lite&&!!images&&!images.has(name))
  let scene=dialogue?sceneAt(page,speech,mode):{src:page.src,layers:[]}
  let warning=''
  if (mode==='layers' && (unavailable(scene.src)||scene.layers.some(l=>unavailable(l.src)))) {
    scene=sceneAt(page,speech,'story')
    warning='图层未能加载，已切回整图。'
  }
  if (unavailable(scene.src)) {
    scene={src:dialogue?.cleanSrc||page.src,layers:[]}
    warning='动作图未能加载，已显示底图。'
  }
  const plain=unavailable(scene.src)
  if (plain) {
    scene={src:page.src,layers:[]}
    warning='无字底图未能加载，已显示原页。'
  }
  const error=qualityError|| (unavailable(scene.src)?'第 '+(pos.page+1)+' 页暂时无法显示。':'')
  const problem=(name:string)=>setFailed(s=>new Set(s).add(name))
  const canDrag=mode==='layers'&&!warning&&dialogue?.layers?.some(l=>l.shift)
  // Avoid a synthetic click after a horizontal drag. Preserve native vertical and pinch gestures.
  useEffect(()=>{
    const node=view.current
    if (!node || !canDrag) return
    function moving(e:TouchEvent) {
      const start=drag.current
      if (!start || !e.cancelable || e.touches.length!==1) return
      const finger=e.touches[0]
      if (Math.abs(finger.clientX-start.x)>Math.max(5,Math.abs(finger.clientY-start.y))) e.preventDefault()
    }
    node.addEventListener('touchmove',moving,{passive:false})
    return ()=>node.removeEventListener('touchmove',moving)
  },[canDrag,error])
  const retryArt=()=>{if (qualityError) retry();setFailed(new Set());setAttempt(x=>x+1)}
  const panel=linked?page.panels?.find(p=>p.id===linked.panelId):undefined
  const crop=panel&&(scene.src===page.src||dialogue?.sheet)
  const rect=focus==='panels'?page.panels?.[step-1]?.rect??entire:crop?panel.rect:entire
  const bubble=line&&!hidden&&!plain ? {line:crop?croppedLine(line,rect):line,text:translated||line.text,lang:translated?edition.language:book.comic.language}:undefined
  return <div className="guided-canvas">
    {error?<div className="sheet-error" role="alert"><ImageOff size={32}/><strong>{error}</strong>
      <button onClick={retryArt}>重试</button>{lite&&<button onClick={original}>切换到原图</button>}</div>:<>
      <button ref={view} className={'guided-view'+(canDrag?' depth':'')} aria-label={'点画面'+advance+(bubble?'，'+bubble.text:'')} aria-description={page.alt}
        onPointerDown={e=>{
          if (!e.isPrimary || e.button!==0) return
          moved.current=false
          if (!canDrag) return
          drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,pan}
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={e=>{
          const start=drag.current
          if (!start||e.pointerId!==start.id) return
          const dx=e.clientX-start.x
          if (!moved.current && Math.abs(dx)<Math.max(6,Math.abs(e.clientY-start.y))) return
          moved.current=true
          setPan(Math.max(-1,Math.min(1,start.pan-dx*3/e.currentTarget.clientWidth)))
        }}
        onPointerUp={()=>{drag.current=undefined}}
        onLostPointerCapture={()=>{drag.current=undefined}}
        onPointerCancel={()=>{drag.current=undefined}}
        onClick={e=>{
          if (e.detail&&moved.current) return
          const id=(e.target as HTMLElement).dataset.scene
          if (id) showScene(pos.page,id,regions)
          else turn(1)
        }}>
        <Art key={JSON.stringify([scene.src,scene.layers.map(l=>l.id),lite,attempt])} {...scene} rect={rect} url={url} problem={problem}
          regions={scene.src===page.src&&!scene.layers.length&&!canDrag?regions:undefined}
          background={!!(canDrag&&dialogue?.background)} alt={page.alt||'第 '+(pos.page+1)+' 页'} pan={pan} bubble={bubble} loading={lite&&!images}/>
      </button>
      {warning&&<div className="guided-warning" role="status">{warning}<button onClick={retryArt}>重试</button></div>}
    </>}
  </div>
}

function Pictures({page,mode,choose,pan,setPan}:{
  page:Page;mode:PictureMode;choose:(mode:PictureMode)=>void;pan:number;setPan:(x:number)=>void
}) {
  const d=page.dialogue!
  const frames=d.lines.some(l=>l.src)
  const depth=d.layers?.some(l=>l.shift)
  if (!frames && !d.layers) return null
  return <div className="picture-choices">
    <div role="group" aria-label="画面表现">
      {frames&&<button onClick={()=>choose('still')} aria-pressed={mode==='still'}>固定原画</button>}
      <button onClick={()=>choose('story')} aria-pressed={mode==='story'}>{frames?'随对白换画':'原画'}</button>
      {d.layers&&<button onClick={()=>choose('layers')} aria-pressed={mode==='layers'}><Layers size={15}/>{depth?'分层视差':'显示图层'}</button>}
    </div>
    {mode==='layers'&&depth&&<div className="pan-controls"><ArrowLeftRight size={16}/>视角
      <input type="range" aria-label="移动分层视角" min={-100} max={100} value={pan*100}
        onChange={e=>setPan(e.target.valueAsNumber/100)}/>
      <button type="button" onClick={()=>setPan(0)}>居中</button>
    </div>}
  </div>
}

export function GuidedStage(props:StageProps) {
  const {pos,book,edition,turn,seek,chapters,changeFocus,prevPage,nextLabel}=props
  const page=book.comic.chapters[pos.chapter].pages[pos.page]
  const focus=focusOf(page,pos)
  const sequence=linkedSteps(page)
  const linked=focus==='linked'
  const d=focus==='dialogue'||linked?page.dialogue:undefined
  const units=linked?sequence!:stepsFor(page,focus)!
  const step=units.findIndex(item=>item.id===pos.cue)+1
  const [mode,setMode]=useState<PictureMode>('story')
  const [pan,setPan]=useState(0)
  const [hide,setHide]=useState<string>()
  const hidden=!!pos.cue&&pos.cue===hide
  const [all,setAll]=useState(false)
  const active=useRef<HTMLButtonElement>(null)
  const list=useRef<HTMLDivElement>(null)
  const translation=page.translations?.[edition.language]
  const lines=translation?.lines
  const unit=linked?sequence?.[step-1]:undefined
  const current=linked?unit?.line:d?.lines[step-1]
  const panelId=unit?.panelId||current?.panelId
  const panelIndex=page.panels?.findIndex(p=>p.id===panelId)??-1
  const newPanel=linked&&step&&sequence?.[step]?.panelId!==panelId
  const wasPanel=linked&&step>1&&sequence?.[step-2]?.panelId!==panelId
  const action=step===units.length?nextLabel:!step?linked?'开始跟读':d?'开始旁读':'开始逐格':newPanel?'下一格':d?'下一句':'下一格'
  const previous=step===1?linked?'看整页':d?'看原画':'看整页':!step?(pos.page===0?'上一话':'上一页'):wasPanel?'上一格':d?'上一句':'上一格'
  const label=linked?'逐句跟读':d?'旁读':'逐格'
  useEffect(()=>{setHide(undefined)},[pos.cue])
  useLayoutEffect(()=>{
    const rail=list.current,button=active.current
    if (!rail) return
    if (!button) {rail.scrollTop=0;return}
    const t=button.offsetTop,b=t+button.offsetHeight
    if (t<rail.scrollTop || b>rail.scrollTop+rail.clientHeight) {
      rail.scrollTop=Math.max(0,t-Math.max(0,(rail.clientHeight-button.offsetHeight)/2))
    }
  },[step,edition,mode,all])
  function select(id:string) {
    if (id===pos.cue) {
      if (current) setHide(hidden?undefined:id)
      else seek()
    } else seek(id)
  }
  return <>
    <div className="stage guided-stage">
      <section className="guided-visual" aria-label="漫画画面">
        <Artwork {...props} setPan={setPan} page={page} step={step} mode={mode} pan={pan} hidden={hidden} advance={action}/>
        {focus==='dialogue'&&<Pictures page={page} mode={mode} choose={m=>{setMode(m);setPan(0)}} pan={pan} setPan={setPan}/>}
        {sequence&&(focus==='panels'||linked)&&<div className="picture-choices follow-choice">
          <div role="group" aria-label="逐格方式">
            <button aria-pressed={!linked} onClick={()=>changeFocus('panels')}><PanelsTopLeft size={15}/>只看画格</button>
            <button aria-pressed={linked} onClick={()=>changeFocus('linked')}><MessageCircle size={15}/>逐句跟读</button>
          </div>
        </div>}
      </section>
      <aside className={'guided-rail'+(units.length>=100||pos.page>=999?' long-count':'')} aria-label={d?'逐句旁读':'画格顺序'}>
        <header>
          <div className="guided-tabs" role="group" aria-label="漫画阅读方式">
            <button onClick={()=>changeFocus('page')}><Square size={15}/>整页</button>
            {page.panels&&<button aria-pressed={focus==='panels'||linked} onClick={()=>changeFocus('panels')}><PanelsTopLeft size={16}/>逐格</button>}
            {page.dialogue&&<button aria-pressed={focus==='dialogue'} onClick={()=>changeFocus('dialogue')}><MessageCircle size={16}/>旁读</button>}
          </div>
          <IconButton label={'退出'+label} onClick={()=>changeFocus('page')}><X size={17}/></IconButton>
        </header>
        <div className="guided-summary"><span>{linked&&panelIndex>=0?'第 '+(panelIndex+1)+' 格':'第 '+(pos.page+1)+' 页'} · {step} / {units.length} {linked?'步':d?'句':'格'}</span>
          {d?step===units.length?<span>本页完</span>:<button onClick={()=>setAll(v=>!v)} aria-pressed={all}>{all?'逐句揭晓':'展开全文'}</button>:
            <button onClick={()=>seek()}><RotateCcw size={14}/>全页预览</button>}
        </div>
        {edition.language&&(!d||!lines)&&(!translation?.sceneText||translation.text||translation.src||lines)&&<button className="guided-translation-hint" onClick={()=>changeFocus('page')}>
          {translation?'当前显示原作，切到整页看翻译':'本页暂无译文，显示原作'}</button>}
        <div className={'guided-list'+(!d?' panel-list':'')} ref={list}>
          {d?(linked?sequence!:d.lines.map(line=>({id:line.id,line,panelId:line.panelId}))).map(({id,line:l,panelId:inPanel},i)=>{
            const selected=i+1===step, known=all||i<Math.max(1,step)
            const panelNumber=inPanel?(page.panels?.findIndex(p=>p.id===inPanel)??-1)+1:0
            if (!l) return <button key={id} ref={selected?active:undefined} className="guided-panel silent-panel"
              aria-current={selected?'step':undefined} onClick={()=>select(id)}>第 {panelNumber} 格 · 无对白</button>
            const role=known?(l.speaker||'旁白'):'未读'
            return <button key={l.id} ref={selected?active:undefined} className="guided-line"
              aria-current={selected?'step':undefined} aria-pressed={selected&&!hidden}
              aria-description={'第 '+(i+1)+(linked?' 步':' 句')+(known?'':'，点按揭晓')}
              onClick={()=>select(l.id)}>
              <span className="guided-num">{String(i+1).padStart(2,'0')}</span>
              <span className="guided-speaker">{panelNumber>0&&known&&<span className="line-panel">第 {panelNumber} 格</span>}{role}</span>
              <span className={known?'guided-text':'guided-unread'} dir="auto" lang={lines?edition.language:book.comic.language}>{known?lines?.[l.id]||l.text:'···'}</span>
            </button>
          }):page.panels!.map((p,i)=><button key={p.id} className="guided-panel" ref={i+1===step?active:undefined}
            onClick={()=>select(p.id)} aria-current={i+1===step?'step':undefined} aria-label={'第 '+(i+1)+' 格'}>
              <svg viewBox="0 0 54 54" aria-hidden="true"><rect x="1" y="1" width="52" height="52" rx="3" fill="none" stroke="currentColor" strokeOpacity=".35"/>
                <rect x={p.rect[0]*52+1} y={p.rect[1]*52+1} width={p.rect[2]*52} height={p.rect[3]*52} rx="1" fill="currentColor"/></svg>
              <span>第 {i+1} 格</span>
            </button>)}
        </div>
      </aside>
      <span className="guided-status" aria-live="polite" aria-atomic="true">{!step?label+'，第 '+(pos.page+1)+' 页':current?
        hidden?'已收起气泡':(current.speaker||'旁白')+'，'+(lines?.[current.id]||current.text):'第 '+(linked?panelIndex+1:step)+' 格'}</span>
    </div>
    <footer className="reader-bar guided-bar">
      <button className="toc" aria-label="目录" onClick={chapters}><List size={20}/><span>目录</span></button>
      <nav aria-label={label+'进度'}>
        <button disabled={!step&&!prevPage} onClick={()=>turn(-1)}><ChevronLeft size={18}/>{previous}</button>
        {d?<button className="bubble-switch" onClick={()=>setHide(hidden?undefined:pos.cue)} disabled={!current}>
          {hidden||!step?<EyeOff size={17}/>:<Eye size={17}/>}{!step?linked?'整页':'无字原画':!current?'无对白':hidden?'显示气泡':'收起气泡'}</button>:
          <span>{step || '全页'} / {units.length}</span>}
        <button className="next-cue" onClick={()=>turn(1)}>{action}<ChevronRight size={18}/></button>
      </nav>
      <span className="guided-pages">第 {pos.page+1} / {book.comic.chapters[pos.chapter].pages.length} 页</span>
      {props.favorite&&<IconButton className="mobile-save" label={props.saved?'取消收藏':'收藏漫画'} onClick={props.favorite} aria-pressed={props.saved}>
        <Bookmark fill={props.saved?'currentColor':'none'}/>
      </IconButton>}
    </footer>
  </>
}
