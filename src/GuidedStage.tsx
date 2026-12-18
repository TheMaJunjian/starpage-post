import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import {
  ArrowLeftRight, Bookmark, ChevronLeft, ChevronRight, Eye, EyeOff, ImageOff, Layers,
  List, RotateCcw, X,
} from 'lucide-react'
import { pageLines } from './readingText.ts'
import { InkHighlight, PrintedRail } from './PrintedRail.tsx'
import type { Notes } from './useNotebook.ts'
import { itemRegions, readingSteps, type Region } from './transcript.ts'
import { languageName } from './editions.ts'
import { contours, panelClip, shaped } from './panelShape.ts'
import { artPoint, entire, focusOf, linkedSteps, sceneAt, stepsFor, type ArtPanel, type Focus, type Line, type PictureMode, type Point, type Rect } from './guided.ts'
import type { Book, Edition, Page, Position } from './model.ts'
import type { LiteImages } from './lite.ts'
import { scenePosition, SceneZones, type ShowScene } from './SceneText.tsx'
import { IconButton, Spinner } from './ui.tsx'
import { sourcePage } from './sources.ts'
import './guided.css'

type StageProps={
  book:Book; edition:Edition; pos:Position; lite:boolean; images?:LiteImages
  solid?:boolean; rtl?:boolean; paused?:boolean; alreadyRead?:(id:string)=>boolean; notes:Notes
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

type Spotlight={panels:ArtPanel[];current:ArtPanel;solid:boolean}

// All geometry is relative to the contained page, never to its letterboxing.
// The cutout reveals the existing full-resolution image, with no resampling.
function SpotlightMask({panels,current,solid,image}:Spotlight&{image:RefObject<HTMLImageElement|null>}) {
  const mist=useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{
    // Some engines accept backdrop-filter but only dim the image. Keep the
    // film opaque and soften a tiny preview drawn from this very image.
    // Never read pixels back or export it, including for cross-origin art.
    const sheet=image.current, canvas=mist.current
    if (!canvas||!sheet?.naturalWidth||!sheet.naturalHeight) return
    const scale=Math.min(1,48/sheet.naturalWidth,96/sheet.naturalHeight)
    canvas.width=Math.max(1,Math.round(sheet.naturalWidth*scale))
    canvas.height=Math.max(1,Math.round(sheet.naturalHeight*scale))
    canvas.getContext('2d')?.drawImage(sheet,0,0,canvas.width,canvas.height)
  },[image,solid])
  return <span className={'spotlight-mask'+(solid?' solid':'')} aria-hidden="true">
    <span className="spotlight-fog" style={{clipPath:panelClip(current,'fog')}}>
      {!solid&&<canvas ref={mist}/>}
      {panels.map(panel=>panel!==current&&<span key={panel.id} data-panel={panel.id}
        className="spotlight-target" style={{...scenePosition(panel.rect),clipPath:shaped(panel)?panelClip(panel,'crop'):undefined}}/>)}
    </span>
    {shaped(current)?<svg viewBox="0 0 1 1" preserveAspectRatio="none" className="spotlight-contours">
      {contours(current).map((ring,i)=><polygon key={i} points={ring.map(pt=>pt.join(',')).join(' ')}
        vectorEffect="non-scaling-stroke" strokeWidth={1.5}/>)}
    </svg>:<span className="spotlight-window" style={scenePosition(current.rect)}/>}
  </span>
}

function Art({src,layers,rect,url,problem,alt,pan,bubble,loading,background,regions,spotlight,mask,areas}:{
  areas?:Region[]
  spotlight?:Spotlight
  mask?:ArtPanel
  regions?:Page['sceneText']
  background:boolean
  src:string;layers:ReturnType<typeof sceneAt>['layers'];rect:Rect;url:(src:string)=>string|undefined
  problem:(src:string)=>void;alt:string;pan:number;bubble?:{line:Line;text:string;lang?:string};loading:boolean
}) {
  const image=useRef<HTMLImageElement>(null)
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
      <span className="guided-art" style={{clipPath:mask&&shaped(mask)?panelClip(mask,'crop'):undefined}}>
      {url(src)&&<img className="guided-page" ref={image} draggable={false} referrerPolicy="no-referrer" src={url(src)} alt={alt}
        style={frameStyle(base)} onLoad={e=>setRatio(e.currentTarget.naturalWidth/e.currentTarget.naturalHeight)}
        onError={()=>problem(src)}/>}
      {layers.map(l=><img className="guided-layer" key={l.id} alt="" draggable={false} referrerPolicy="no-referrer"
        style={layerStyle(l.rect??entire,-(l.shift??0)*pan,rect)}
        src={url(l.src)} onLoad={()=>setLoaded(set=>new Set(set).add(l.src))} onError={()=>problem(l.src)}/>)}
      {areas&&ready&&<InkHighlight areas={areas}/>}
      {spotlight&&ready&&<SpotlightMask {...spotlight} image={image}/>}
      {regions&&ready&&<SceneZones regions={regions} style={{...frameStyle(base),clipPath:spotlight&&panelClip(spotlight.current,'page')}}/>}
      </span>
      {bubble&&<Bubble key={bubble.line.id} {...bubble} shift={shift}/>}
    </span>
  </>
}

function Artwork({book,page,pos,edition,images,lite,original,qualityError,retry,turn,step,mode,pan,hidden,advance,setPan,showScene,regions,solid,seek,rtl}:StageProps&{
  setPan:(x:number)=>void
  page:Page;step:number;mode:PictureMode;pan:number;hidden:boolean;advance:string
}) {
  const drag=useRef<{id:number;x:number;y:number;pan:number}|undefined>(undefined)
  const moved=useRef(false)
  const view=useRef<HTMLButtonElement>(null)
  const [failed,setFailed]=useState<Set<string>>(()=>new Set())
  const [attempt,setAttempt]=useState(0)
  const focus=focusOf(page,pos)
  const spotlight=focus==='spotlight'&&page.panels?{panels:page.panels,current:page.panels[step-1],solid:!!solid}:undefined
  const linked=focus==='linked'?linkedSteps(page)?.[step-1]:undefined
  const dialogue=focus==='dialogue'||linked?.line?page.dialogue:undefined
  const line=linked?.line??dialogue?.lines[step-1]
  const speech=linked&&line?page.dialogue!.lines.indexOf(line)+1:step
  const translation=page.translations?.[edition.language]
  const translated=line&&translation?.lines?.[line.id]
  const url=(name:string)=>lite?images?.get(name)?.url:book.image(name)
  const unavailable=(name:string)=>failed.has(name)||(lite&&!!images&&!images.has(name))
  let scene=dialogue?sceneAt(page,speech,mode,pos.phase):{src:page.src,layers:[]}
  let warning=''
  if (mode==='layers' && (unavailable(scene.src)||scene.layers.some(l=>unavailable(l.src)))) {
    scene=sceneAt(page,speech,'story',pos.phase)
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
  // Keep the browser from treating a panel swipe as a fling and consuming
  // the next tap. Preserve vertical scrolling and multi-finger gestures.
  const handlesSwipe=!!canDrag||!!spotlight||focus==='transcript'
  useEffect(()=>{
    const node=view.current
    if (!node || !handlesSwipe) return
    function moving(e:TouchEvent) {
      const start=drag.current
      if (!start || !e.cancelable || e.touches.length!==1 || (window.visualViewport?.scale??1)>1.05) return
      const finger=e.touches[0]
      if (Math.abs(finger.clientX-start.x)>Math.max(5,Math.abs(finger.clientY-start.y))) e.preventDefault()
    }
    node.addEventListener('touchmove',moving,{passive:false})
    return ()=>node.removeEventListener('touchmove',moving)
  },[handlesSwipe,error])
  const retryArt=()=>{if (qualityError) retry();setFailed(new Set());setAttempt(x=>x+1)}
  const panel=linked?page.panels?.find(p=>p.id===linked.panelId):undefined
  const crop=panel&&(scene.src===page.src||dialogue?.sheet)
  const mask=focus==='panels'?page.panels?.[step-1]:crop?panel:undefined
  const rect=mask?.rect??entire
  const printed=focus==='transcript'?readingSteps(page)[step-1]:undefined
  const bubble=line&&!hidden&&!plain ? {line:crop?croppedLine(line,rect):line,text:translated||line.text,lang:translated?edition.language:book.comic.language}:undefined
  return <div className="guided-canvas">
    {error?<div className="sheet-error" role="alert"><ImageOff size={32}/><strong>{error}</strong>
      <button onClick={retryArt}>重试</button>{lite&&<button onClick={original}>切换到原图</button>}
      {book.source.kind==='github'&&<a className="link" target="_blank" rel="noreferrer" href={sourcePage(book.source)}>查看原仓库</a>}</div>:<>
      <button ref={view} className={'guided-view'+(canDrag?' depth':'')}
        aria-label={(spotlight?'点当前格':'点画面')+advance+(bubble?'，'+bubble.text:'')} aria-description={printed||mask||spotlight?undefined:page.alt}
        onPointerDown={e=>{
          if (!e.isPrimary || e.button!==0) return
          moved.current=false
          if (!handlesSwipe) return
          drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,pan}
          if (canDrag) e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={e=>{
          const start=drag.current
          if (!canDrag||!start||e.pointerId!==start.id) return
          const dx=e.clientX-start.x
          if (!moved.current && Math.abs(dx)<Math.max(6,Math.abs(e.clientY-start.y))) return
          moved.current=true
          setPan(Math.max(-1,Math.min(1,start.pan-dx*3/e.currentTarget.clientWidth)))
        }}
        onPointerUp={e=>{
          const start=drag.current
          drag.current=undefined
          if ((!spotlight&&!printed)||!start||start.id!==e.pointerId||(window.visualViewport?.scale??1)>1.05) return
          const dx=e.clientX-start.x
          if (Math.abs(dx)>Math.max(50,Math.abs(e.clientY-start.y)*1.6)) {
            moved.current=true
            turn((dx>0)===!!rtl?1:-1)
          }
        }}
        onLostPointerCapture={()=>{drag.current=undefined}}
        onPointerCancel={()=>{drag.current=undefined}}
        onClick={e=>{
          if (e.detail&&moved.current) return
          const {scene:id,panel:chosen}=(e.target as HTMLElement).dataset
          if (id) showScene(pos.page,id,regions)
          else if (spotlight&&chosen) seek(chosen)
          else turn(1)
        }}>
        <Art key={JSON.stringify([scene.src,scene.layers.map(l=>l.id),lite,attempt])} {...scene} rect={rect} url={url} problem={problem}
          areas={printed?itemRegions(page,printed):undefined}
          mask={mask} spotlight={spotlight} regions={scene.src===page.src&&!scene.layers.length&&!canDrag?regions:undefined}
          background={!!(canDrag&&dialogue?.background)} alt={!printed&&!mask&&!spotlight&&page.alt||'第 '+(pos.page+1)+' 页'} pan={pan} bubble={bubble} loading={lite&&!images}/>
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

function translatedPanel(page:Page,pos:Position,language:string) {
  if(!language||!pos.cue||!page.transcript)return []
  return pageLines(page,pos,language,true).filter(r=>r.kind!=='停顿')
}
function previousChapter(book:Book,pos:Position){
  const title=book.comic.chapters[pos.chapter-1]?.title??''
  return /^第[^卷]{1,16}卷/.test(title)?'上一卷':/^(番外|附录|特别篇)/.test(title)?'上一章':'上一话'
}
function SpotlightStage(props:StageProps) {
  const {pos,book,turn,prevPage,nextLabel,changeFocus,chapters}=props
  const page=book.comic.chapters[pos.chapter].pages[pos.page]
  const panels=page.panels!
  const step=Math.max(0,panels.findIndex(item=>item.id===pos.cue))+1
  const back=step>1?'上一格':pos.page?'上一页':previousChapter(book,pos)
  const advance=step<panels.length?'下一格':nextLabel
  const language=props.edition.language
  const translation=page.translations?.[language]
  const lines=page.transcript?translatedPanel(page,pos,language):page.dialogue?.lines.flatMap(line=>
    line.panelId===panels[step-1].id&&translation?.lines&&Object.hasOwn(translation.lines,line.id)
      ?[{speaker:line.speaker,text:translation.lines[line.id]}]:[])
  const caption=language&&(lines?.length||!translation?.sceneText||translation.lines||translation.text||translation.src)
  return <>
    <div className={'stage spotlight-stage'+(caption?' has-caption':'')}>
      <Artwork {...props} page={page} step={step} mode="story" pan={0} setPan={()=>{}} hidden advance={advance}/>
      {caption&&<aside className="caption spotlight-caption" aria-label="本格译文">
        <div className="caption-body" key={language+':'+step} tabIndex={0} aria-live="polite">
          <div className="caption-label">{languageName(language)} · 第 {step} 格</div>
          {lines?.length?<div className="caption-text">
            {lines.map((line,i)=><p key={i} lang={language} dir="auto">
              {line.speaker&&<bdi lang={book.comic.language}>{line.speaker}　</bdi>}{line.text}
            </p>)}
          </div>:<p className="caption-hint">{!translation?'本页暂无翻译。':linkedSteps(page)&&translation.lines?'这一格没有对白。':'本格没有单独译文。退出聚焦可看整页翻译。'}</p>}
        </div>
      </aside>}
      <span className="guided-status" aria-live="polite" aria-atomic="true">
        整页聚焦，第 {pos.page+1} 页，第 {step} 格，共 {panels.length} 格。点当前格{advance}，点其他格可切换。
      </span>
    </div>
    <footer className="reader-bar guided-bar spotlight-bar">
      <button className="toc" aria-label="目录" onClick={chapters}><List size={20}/><span>目录</span></button>
      <nav aria-label="整页聚焦进度">
        <button disabled={step===1&&!prevPage} onClick={()=>turn(-1)}><ChevronLeft size={18}/>{back}</button>
        <span className="spotlight-count"><span>第 {pos.page+1} 页 · </span>{step} / {panels.length} 格</span>
        <button className="next-cue" onClick={()=>turn(1)}>{advance}<ChevronRight size={18}/></button>
      </nav>
      <button className="spotlight-exit" onClick={()=>changeFocus('page')}><X size={17}/>退出聚焦</button>
    </footer>
  </>
}

export function GuidedStage(props:StageProps) {
  if(props.pos.focus==='transcript')return <PrintedStage {...props}/>
  return props.pos.focus==='spotlight'?<SpotlightStage {...props}/>:<SequenceStage {...props}/>
}

function PrintedStage(props:StageProps){
  const {book,pos,turn,chapters,prevPage,nextLabel,changeFocus}=props
  const page=book.comic.chapters[pos.chapter].pages[pos.page]
  const steps=readingSteps(page)
  const index=Math.max(0,steps.findIndex(s=>s.id===pos.cue))
  const advance=index===steps.length-1?nextLabel:'下一句'
  return <>
    <div className="stage guided-stage ink-stage">
      <section className="guided-visual" aria-label="带字原图">
        <Artwork {...props} page={page} step={index+1} mode="story" pan={0} setPan={()=>{}} hidden advance={advance}/>
      </section>
      <PrintedRail {...props}/>
    </div>
    <footer className="reader-bar guided-bar ink-bar">
      <button className="toc" aria-label="目录" onClick={chapters}><List size={20}/><span>目录</span></button>
      <nav aria-label="原图逐句进度">
        <button disabled={!index&&!prevPage} onClick={()=>turn(-1)}><ChevronLeft size={18}/>{index?'上一句':pos.page?'上一页':previousChapter(book,pos)}</button>
        <button className="ink-exit" onClick={()=>changeFocus('page')}>回到整页</button>
        <button className="next-cue" onClick={()=>turn(1)}>{advance}<ChevronRight size={18}/></button>
      </nav>
      <span className="guided-pages">第 {pos.page+1} 页 · 原图逐句</span>
    </footer>
  </>
}

function SequenceStage(props:StageProps) {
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
  const point=artPoint(page,pos)
  const phase=point&&pos.phase
  const opening=phase==='before'
  const lastLine=point?.next?.phase==='after'
  const hidden=!!phase||(!lastLine&&!!pos.cue&&pos.cue===hide)
  const [all,setAll]=useState(false)
  const active=useRef<HTMLButtonElement>(null)
  const list=useRef<HTMLDivElement>(null)
  const translation=page.translations?.[edition.language]
  const lines=translation?.lines
  const captions=focus==='panels'?translatedPanel(page,pos,edition.language):[]
  const unit=linked?sequence?.[step-1]:undefined
  const current=linked?unit?.line:d?.lines[step-1]
  const panelId=unit?.panelId||current?.panelId
  const panelIndex=page.panels?.findIndex(p=>p.id===panelId)??-1
  const newPanel=linked&&step&&sequence?.[step]?.panelId!==panelId
  const wasPanel=linked&&step>1&&sequence?.[step-2]?.panelId!==panelId
  const label=linked?'逐句跟读':d?'旁读':'逐格'
  const backLabel=pos.page===0?previousChapter(book,pos):'上一页'
  const first=point?!point.previous:!step
  const done=point?!point.next:step===units.length
  const pause=opening?'开场原画':phase==='after'?'收尾原画':undefined
  const progress=opening?step-1:step
  const location=(linked||(point&&sequence))&&panelIndex>=0?'第 '+(panelIndex+1)+' 格':'第 '+(pos.page+1)+' 页'
  const action=done?nextLabel:point?
    opening?'显示首句':lastLine?'收起气泡':phase||!current?'下一格':'下一句':
    !step?linked?'开始跟读':d?'开始旁读':'开始逐格':newPanel?'下一格':d?'下一句':'下一格'
  const previous=first?backLabel:point?
    opening||!current?'上一格':phase==='after'?'看末句':point.previous?.phase==='before'?'看原画':'上一句':
    step===1?d&&!linked?'看原画':'看整页':wasPanel?'上一格':d?'上一句':'上一格'
  useEffect(()=>{setHide(undefined)},[pos.cue,phase,pos.pace])
  useLayoutEffect(()=>{
    const rail=list.current,button=active.current
    if (!rail) return
    if (!button) {rail.scrollTop=0;return}
    const t=button.offsetTop,b=t+button.offsetHeight
    if (t<rail.scrollTop || b>rail.scrollTop+rail.clientHeight) {
      rail.scrollTop=Math.max(0,t-Math.max(0,(rail.clientHeight-button.offsetHeight)/2))
    }
  },[step,edition,mode,all,phase,pos.pace])
  function select(id:string) {
    if (id===pos.cue) {
      if (phase) seek(id)
      else if (lastLine) turn(1)
      else if (current) setHide(hidden?undefined:id)
      else if (!point) seek()
    } else seek(id)
  }
  return <>
    <div className="stage guided-stage">
      <section className="guided-visual" aria-label="漫画画面">
        <Artwork {...props} setPan={setPan} page={page} step={step} mode={mode} pan={pan} hidden={hidden} advance={action}/>
        {focus==='dialogue'&&<Pictures page={page} mode={mode} choose={m=>{setMode(m);setPan(0)}} pan={pan} setPan={setPan}/>}
      </section>
      <aside className="guided-rail" aria-label={d?'逐句旁读':'画格顺序'}>
        <div className="guided-summary"><span>{location} · {progress} / {units.length} {linked?'步':d?'句':'格'}</span>
          {d?done?<span>本页完</span>:<button onClick={()=>setAll(v=>!v)} aria-pressed={all}>{all?'逐句揭晓':'展开全文'}</button>:
            <button onClick={()=>seek()}><RotateCcw size={14}/>全页预览</button>}
        </div>
        {captions.length?<div className="panel-subtitle" aria-label="本格译文" key={pos.cue} tabIndex={0} aria-live="polite">
          {captions.map((r,i)=><p key={i} lang={edition.language} dir="auto">
            <strong>{r.speaker||r.kind}</strong> {r.text}
          </p>)}
        </div>:edition.language&&(!d||!lines)&&(!translation?.sceneText||translation.text||translation.src||lines)&&<button className="guided-translation-hint" onClick={()=>changeFocus('page')}>
          {translation?'当前显示原作，切到整页看翻译':'本页暂无译文，显示原作'}</button>}
        <div className={'guided-list'+(!d?' panel-list':'')} ref={list}>
          {d?(linked?sequence!:d.lines.map(line=>({id:line.id,line,panelId:line.panelId}))).map(({id,line:l,panelId:inPanel},i)=>{
            const selected=i+1===step, known=all||i<(point?progress:Math.max(1,step))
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
      <span className="guided-status" aria-live="polite" aria-atomic="true">{pause?location+'，'+pause+'，点画面'+action:!step?label+'，第 '+(pos.page+1)+' 页':current?
        hidden?'已收起气泡':(current.speaker||'旁白')+'，'+(lines?.[current.id]||current.text):'第 '+(linked?panelIndex+1:step)+' 格'}</span>
    </div>
    <footer className="reader-bar guided-bar">
      <button className="toc" aria-label="目录" onClick={chapters}><List size={20}/><span>目录</span></button>
      <nav aria-label={label+'进度'}>
        <button disabled={first&&!prevPage} onClick={()=>turn(-1)}><ChevronLeft size={18}/>{previous}</button>
        {pause||lastLine?<span className="art-state">{pause||'最后一句'}</span>:d?<button className="bubble-switch" onClick={()=>setHide(hidden?undefined:pos.cue)} disabled={!current}>
          {hidden||!step?<EyeOff size={17}/>:<Eye size={17}/>}{!step?linked?'整页':d.cleanSrc?'无字原画':'旁读底图':!current?'无对白':hidden?'显示气泡':'收起气泡'}</button>:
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
