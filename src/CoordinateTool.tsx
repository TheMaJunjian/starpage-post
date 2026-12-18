import {useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent} from 'react'
import {flushSync} from 'react-dom'
import {ArrowDown, ArrowLeft, ArrowUp, Check, Crosshair, Download, Eye, FolderOpen, ImagePlus,
  MessageCircle, PanelsTopLeft, Plus, RotateCcw, ScanText, Trash2, Undo2} from 'lucide-react'
import {Bubble, frameStyle} from './GuidedStage.tsx'
import {panelClip, resizePanel, shaped} from './panelShape.ts'
import {remapDialogue, sceneAt, sceneKinds, switchFocus, type ArtPanel, type Line, type Point, type Rect} from './guided.ts'
import {download, samples} from './library.ts'
import {IMG, message, parsePage, picture, type Page, type Position} from './model.ts'
import {CopyButton, IconButton} from './ui.tsx'
import {currentPage, openDesk, withPage, readPlan, changesOf, outstanding, savePlan, review, type Desk} from './annotationDesk.ts'
import {DeskReview, ExportPlan, PageTurner, ProofReader} from './AnnotationTools.tsx'
import {parseChanges, type Revision} from './annotations.ts'
import {itemRegions, itemText, kindLabel, readTranscript, type Region, type TranscriptItem} from './transcript.ts'
import {InkHighlight} from './PrintedRail.tsx'
import './coordinates.css'

type Draft={script?:TranscriptItem[];main?:File;clean?:File;initial?:Page;cleanPath?:string;sheet?:boolean;regions?:Page['sceneText'];panels:ArtPanel[];lines:Line[]}
const sample=samples.find(b=>b.source.kind==='sample'&&b.source.id==='ferry')!
const demo=sample.comic.chapters[0].pages[0]
function starter():Draft {
  return {panels:demo.panels!,lines:remapDialogue(demo.dialogue!,p=>p,false).lines}
}
function pageOf({script,main,clean,initial,cleanPath,sheet,regions,panels,lines}:Draft):Page {
  const cleanSrc=initial?cleanPath:main?clean?.name:demo.dialogue!.cleanSrc
  const {dialogue,...page}=initial??{src:main?.name||demo.src}
  return {...page,transcript:script,sceneText:regions,panels:panels.length?panels:undefined,
    dialogue:lines.length?{...dialogue,cleanSrc,lines,...(sheet!==undefined&&{sheet})}:undefined}
}
function draftOf(desk:Desk):Draft {
  const initial=currentPage(desk)
  return {initial,main:desk.files.get(initial.src),cleanPath:initial.dialogue?.cleanSrc,sheet:initial.dialogue?.sheet,
    script:initial.transcript,regions:initial.sceneText,panels:initial.panels??[],lines:initial.dialogue?.lines??[]}
}
function between(a:Point,b:Point):Rect {
  return [Math.min(a[0],b[0]),Math.min(a[1],b[1]),round(Math.abs(a[0]-b[0])),round(Math.abs(a[1]-b[1]))]
}
const round=(n:number)=>Math.round(Math.max(0,Math.min(1,n))*1e6)/1e6
const percent=(n:number)=>Math.round(n*1e8)/1e6+'%'
const dot=([x,y]:Point)=>({left:percent(x),top:percent(y)})
function fromPointer(e:PointerEvent<HTMLButtonElement>):Point {
  const box=e.currentTarget.getBoundingClientRect()
  return [round((e.clientX-box.left)/box.width),round((e.clientY-box.top)/box.height)]
}
function usePicture(file?:File) {
  const [url,setUrl]=useState<{file:File;src:string}>()
  useLayoutEffect(()=>{
    if (!file) { setUrl(undefined);return }
    const next=URL.createObjectURL(file)
    setUrl({file,src:next})
    return ()=>URL.revokeObjectURL(next)
  },[file])
  return url?.file===file?url?.src:undefined
}

type BoardProps={
  src?:string; name:string; preview:boolean; panels:ArtPanel[]; index:number; line?:Line
  highlight?:Region[]; start?:Point; mark:(pt:Point,from?:Point)=>void
}
function Board({src,name,preview,panels,index,line,start,mark,highlight}:BoardProps) {
  const [size,setSize]=useState<Point>()
  const [error,setError]=useState(false)
  const [wide,setWide]=useState(false)
  const [cursor,setCursor]=useState<Point>()
  const drag=useRef<Point|undefined>(undefined)
  const [end,setEnd]=useState<Point>()
  const rect=preview&&!highlight?panels[index]?.rect:undefined
  const ratio=size?(size[0]/size[1])*(rect?rect[2]/rect[3]:1):1
  const pending=end&&(start||drag.current)
  const outline=pending&&end?between(pending,end):undefined
  const frame=(r:Rect,i:number)=><span key={i} aria-hidden="true" className={'marker-box'+(i===index||i===-1?' marked':'')}
    style={{left:percent(r[0]),top:percent(r[1]),width:percent(r[2]),height:percent(r[3])}}>
    {i>=0&&<b>{i+1}</b>}
  </span>
  return <div className="marker-board">
    <div className="marker-info"><span title={name}>{name}</span>{size&&<small>{size[0]} × {size[1]}</small>}
      <button onClick={()=>setWide(!wide)}>{wide?'适应画面':'铺满宽度'}</button></div>
    <div className="marker-matte">
      {error?<p role="alert">图片未能打开，请选择可正常显示的图片。</p>:
      <div className="marker-sheet" style={{width:wide?'100%':'min(100%, '+ratio*56+'dvh)', aspectRatio:ratio,visibility:size?'visible':'hidden',
        clipPath:rect&&shaped(panels[index])?panelClip(panels[index],'crop'):undefined}}>
        <img alt={preview?'试读当前标注':''} src={src} draggable={false} style={rect?frameStyle(rect):undefined} onError={()=>setError(true)}
          onLoad={e=>setSize([e.currentTarget.naturalWidth,e.currentTarget.naturalHeight])}/>
        {!preview&&<button type="button" className="marker-surface" aria-label="在图上标注位置"
        aria-description="可用方向键移动十字，按回车或空格标注。按住 Shift 可加快移动。"
        onPointerDown={e=>{
          if (!e.isPrimary || e.button!==0) return
          setCursor(undefined)
          drag.current=fromPointer(e)
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={e=>{
          if (!line&&e.isPrimary&&(drag.current||start)) setEnd(fromPointer(e))
        }}
        onPointerUp={e=>{
          if (!e.isPrimary||!drag.current) return
          const point=fromPointer(e)
          const origin=drag.current
          drag.current=undefined;setEnd(undefined)
          const region=between(origin,point)
          mark(point,!line&&!start&&region[2]>.012&&region[3]>.012?origin:undefined)
        }}
        onPointerCancel={()=>{drag.current=undefined;setEnd(undefined)}}
        onPointerLeave={()=>{if(!drag.current)setEnd(undefined)}}
        onContextMenu={e=>e.preventDefault()}
        onKeyDown={e=>{
          const pt:Point=cursor??[.5,.5]
          const by=e.shiftKey ? .05 : .005
          const dx=e.key==='ArrowLeft'?-by:e.key==='ArrowRight'?by:0
          const dy=e.key==='ArrowUp'?-by:e.key==='ArrowDown'?by:0
          if (dx||dy) {e.preventDefault();setCursor([round(pt[0]+dx),round(pt[1]+dy)])}
        }}
        onClick={e=>{if(e.detail===0)mark(cursor??[.5,.5])}}
        onBlur={()=>setCursor(undefined)}/>}
        <span className="visually-hidden" role="status">{cursor&&!preview&&'横向 '+percent(cursor[0])+'，纵向 '+percent(cursor[1])}</span>
        {preview&&highlight&&<InkHighlight areas={highlight}/>}
        {!preview&&panels.map((p,i)=>frame(p.rect,i))}
        {line?.text.trim()&&<Bubble line={line} text={line.text} shift={0}/>}
        {!preview&&<>
          {outline&&frame(outline,-1)}
          {start&&<span className="marker-dot" style={dot(start)}/>}
          {line?.at&&<span className="marker-dot" style={dot(line.at)}/>}
          {line?.tail&&<span className="marker-dot tail" style={dot(line.tail)}/>}
          {cursor&&<Crosshair size={25} className="marker-cursor" style={dot(cursor)}/>}
        </>}
      </div>}
    </div>
  </div>
}

export default function CoordinateTool({onDirty}:{onDirty?:(value:boolean)=>void}) {
  const [desk,setDesk]=useState<Desk>()
  const [report,setReport]=useState<Revision>()
  const [proof,setProof]=useState<Position>()
  const [feedback,setFeedback]=useState('')
  const folder=useRef<HTMLInputElement>(null)
  const [loading,setLoading]=useState(false)
  const [draft,update]=useState<Draft>(starter)
  const [history,setHistory]=useState<Draft[]>([])
  const [saved,setSaved]=useState<Draft>()
  const readId=useRef(0)
  const [tool,setTool]=useState<'panels'|'speech'|'scene'|'printed'>('panels')
  const printed=tool==='printed'
  const pasted=useRef<HTMLTextAreaElement>(null)
  const [rebox,setRebox]=useState<number>()
  const speech=tool==='speech'
  const scene=tool==='scene'&&!!draft.regions
  const [index,setIndex]=useState(0)
  const [preview,setPreview]=useState(false)
  const [tail,setTail]=useState(false)
  const [first,setFirst]=useState<Point>()
  const [replace,setReplace]=useState(false)
  const [notice,setNotice]=useState('')
  const picker=useRef<HTMLInputElement>(null)
  const cleanPicker=useRef<HTMLInputElement>(null)
  const json=useRef<HTMLTextAreaElement>(null)
  const output=useRef<HTMLDetailsElement>(null)
  const serial=useRef(1)
  const {panels,lines,main,clean}=draft
  const items=printed?draft.script??[]:speech?lines:scene?draft.regions!:panels
  const current=Math.min(index,Math.max(0,items.length-1))
  const cue=printed?draft.script?.[current]:undefined
  const line=speech?lines[current]:undefined
  const region=scene?draft.regions?.[current]:undefined
  const raw=useMemo(()=>pageOf(draft),[draft])
  const name=speech?clean?.name||(!lines.length&&draft.cleanPath)||sceneAt(raw,current+1,'story').src:raw.src
  const url=usePicture(desk?desk.files.get(name):speech&&clean?clean:main)
  const changed=history.length>0
  const ready=useMemo(()=>desk&&withPage(desk,raw),[desk,raw])
  const waiting=ready?outstanding(ready):[]
  const issue=ready?.edits.has(ready.cursor)?ready.pending.get(ready.cursor):undefined
  const another=waiting.find(i=>i!==ready?.cursor)
  const locked=!!desk&&!!draft.initial?.dialogue&&(!!desk.list[desk.cursor].item.dialogue||desk.imported.has(desk.cursor))
  const dirty=useMemo(()=>ready?JSON.stringify(changesOf(ready))!==ready.saved:!!main&&changed&&saved!==draft,[ready,main,changed,saved,draft])
  const images=useMemo(()=>desk?Array.from(desk.files.keys()).filter(f=>IMG.test(f)):[],[desk?.files])
  useEffect(()=>{
    onDirty?.(dirty)
    return ()=>onDirty?.(false)
  },[dirty,onDirty])
  useEffect(()=>{
    if (!dirty) return
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[dirty])
  function reset(n=0) {
    setIndex(n);setRebox(undefined);setFirst(undefined);setTail(false);setReplace(false);setNotice('');setPreview(false)
  }
  function commit(change:Partial<Draft>) {
    setHistory(values=>[...values.slice(-39),draft])
    update({...draft,...change})
    setNotice('');setFeedback('')
  }
  function undo() {
    if (!changed) return
    update(history.at(-1)!);setHistory(history.slice(0,-1));reset(current)
  }
  function show(next:Desk,keep=false) {
    const item=currentPage(next)
    const change=next.edits.get(next.cursor)?.markup
    const target=change?.positions?.[0]?.id
    const sceneId=change?.scenePositions?.[0]?.id
    const printedId=change?.textPositions?.[0]?.id
    const showPrinted=!!item.transcript&&(keep?printed:!!printedId||!!change?.transcript||(!item.panels&&!sceneId))
    const showRegions=!!item.sceneText&&(keep?scene:!!sceneId||(!item.panels&&!item.dialogue))
    const highlight=showPrinted&&printedId?item.transcript?.findIndex(l=>l.id===printedId):showRegions&&sceneId?item.sceneText?.findIndex(r=>r.id===sceneId):
      !keep&&target?item.dialogue?.lines.findIndex(l=>l.id===target):undefined
    setDesk(next);update(draftOf(next));setHistory([]);reset(highlight??0)
    const showSpeech=keep?speech:!!item.dialogue&&(!item.panels||!!target||!!change?.dialogue)
    setTool(showPrinted?'printed':showRegions?'scene':showSpeech?'speech':'panels')
    setFeedback('')
    serial.current=1
  }
  function unique(prefix:string) {
    let id:string
    do { id=prefix+serial.current++ } while (panels.some(p=>p.id===id)||lines.some(l=>l.id===id))
    return id
  }
  function clearDesk() {
    if (scene) setTool('panels')
    setDesk(undefined);setReport(undefined);setProof(undefined);setFeedback('');setLoading(false)
  }
  function canReplace() {
    return !dirty||window.confirm('更换文件会清除尚未保存的标注。已保存需要的内容吗？')
  }
  async function load(selected:File[],plan=false) {
    if (!selected.length||!canReplace()) return
    const id=++readId.current
    setLoading(true);setFeedback('')
    try {
      const next=plan&&desk?await readPlan(desk,selected[0]):await openDesk(selected)
      if (id!==readId.current) return
      show(next)
      if (plan) setFeedback('已核对原清单和图片路径，导入 '+next.edits.size+' 页改动。'+(next.pending.size?'请核对下方列出的页面。':''))
    } catch(e) {
      if (id===readId.current) setFeedback(message(e)+' 当前标注已保留。')
    } finally { if (id===readId.current) setLoading(false) }
  }
  async function submit(save=false) {
    if (!ready||loading) return
    const id=++readId.current
    try {
      if (!save) {setReport(review(ready));return}
      setLoading(true)
      const data=await savePlan(ready)
      if (id!==readId.current) return
      download(JSON.stringify(data,null,2)+'\n','annotations.json')
      // WebKit can deliver the next file input event before batched async updates render.
      flushSync(()=>{
        setDesk({...ready,saved:JSON.stringify(data.pages)})
        setFeedback('已生成 annotations.json，含所改页面的图片摘要，请与原清单配套保存。')
      })
    } catch(e) { if (id===readId.current) setFeedback(message(e)) }
    finally { if (id===readId.current) setLoading(false) }
  }
  function confirmArtwork() {
    if (!ready||!issue) return
    const pending=new Map(ready.pending)
    pending.delete(ready.cursor)
    const next={...ready,pending,saved:''}
    if (another!==undefined) show({...next,cursor:another})
    else setDesk(next)
    setFeedback(another===undefined?'已核对所有待确认页。请重新下载标注，保存本次图片摘要。':'已打开下一待核对页。')
  }
  async function choose(file?:File,extra=false) {
    if (!file) return
    const id=++readId.current
    try { picture(file.name,'文件名') } catch(e) {setNotice(message(e));return}
    const img=new Image()
    const objectURL=URL.createObjectURL(file)
    try {
      img.src=objectURL
      await img.decode()
    } catch {
      if (id===readId.current) setNotice('图片未能打开。当前标注已保留，请确认文件可以正常显示。')
      return
    } finally { URL.revokeObjectURL(objectURL) }
    if (id!==readId.current) return
    if (extra) {
      if (file.name===main?.name) {setNotice('请给原页和无字图使用不同的文件名。');return}
      commit({clean:file})
    } else {
      if (!canReplace()) return
      clearDesk()
      serial.current=1
      update({main:file,panels:[],lines:speech?[{id:'l'+serial.current++,text:''}]:[]});setHistory([])
    }
    reset()
  }
  function edit(value:Partial<Line>) {
    commit({lines:lines.map((l,i)=>i===current?{...l,...value}:l)})
  }
  function addLine() {
    if (lines.length>=256) return
    commit({lines:[...lines,{id:unique('l'),text:''}]})
    reset(lines.length)
  }
  function loadScript(){
    try {
      const script=readTranscript(parseChanges(pasted.current?.value??''),'文字稿',raw)
      commit({script});reset()
    }catch(e){setNotice(message(e))}
  }
  function editCue(changes:Partial<TranscriptItem>) {
    commit({script:draft.script?.map((row,i)=>i===current?{...row,...changes}:row)})
    reset(current)
  }
  function mark(point:Point,from?:Point) {
    if (preview) return
    if (speech) {
      if (line) edit(tail?{tail:point}:{at:point})
      else {commit({lines:[{id:unique('l'),text:'',at:point}]});reset()}
      return
    }
    if (printed&&!cue?.text) {setNotice('请先选择带文字的条目。画内文字请在「画内字」中调整。');return}
    const corner=from||first
    if (!corner) {setFirst(point);return}
    const rect=between(corner,point)
    if (!rect[2]||!rect[3]) {setNotice('两个角需同时有宽度和高度。');return}
    if (printed&&cue) {
      const regions=cue.regions?.slice()??[]
      if (rebox!==undefined&&regions[rebox]) {
        const {id,...area}=resizePanel({...regions[rebox],id:cue.id},rect)
        regions[rebox]=area
      } else if (regions.length<16) regions.push({rect})
      else {setNotice('每句最多标注 16 处。');return}
      editCue({regions})
    } else if (scene) {
      commit({regions:draft.regions!.map((r,i)=>i===current?{...r,rect}:r)})
      reset(current)
    } else if (replace&&panels[current]) {
      commit({panels:panels.map((p,i)=>i===current?resizePanel(p,rect):p)})
      reset(current)
    } else {
      if (panels.length>=128) {setNotice('本页已标注 128 个画格。');return}
      commit({panels:[...panels,{id:unique('p'),rect}]})
      reset(panels.length)
    }
  }
  function reorder(direction:-1|0|1) {
    function move<T>(list:T[]) {
      const next=list.slice()
      const [chosen]=next.splice(current,1)
      if (direction) next.splice(current+direction,0,chosen)
      return next
    }
    if (!direction&&!speech&&draft.script?.some(l=>l.panelId===panels[current].id)) {
      setNotice('文字稿仍在使用此格。请在「原字定位」中先解除或改选关联。')
      return
    }
    if (!direction&&!speech&&lines.some(l=>l.panelId===panels[current].id)) {
      const linked=lines.flatMap((l,i)=>l.panelId===panels[current].id?[i+1]:[])
      if (!window.confirm('第 '+linked.join('、')+' 句关联此格。删除画格并解除这些关联吗？台词和气泡位置会保留。')) return
      commit({panels:move(panels),lines:lines.map(l=>l.panelId===panels[current].id?{...l,panelId:undefined}:l)})
    } else commit(speech?{lines:move(lines)}:{panels:move(panels)})
    reset(current+direction)
  }
  let data='',problem=''
  if (first||replace) problem='请先完成或取消当前选框。'
  else if (!desk&&!panels.length&&!lines.length&&!draft.script) problem='先标出画格或添加一句台词。'
  else if (lines.some(l=>!l.text.trim())) problem='请填写第 '+(lines.findIndex(l=>!l.text.trim())+1)+' 句台词，或删除空白句。'
  else try { data=JSON.stringify(parsePage(raw,'本页'),null,2) }
  catch(e) { problem=message(e) }

  const note=printed?preview?'原图逐句预览。没有文字框时突出所属画格。':first?'再点对角，完成定位。':
    replace?'拖框调整这处范围，保留已有轮廓。':'选择原句，再拖框标出已有文字。一句话可标多处。':
    scene?preview?'对照局部原图，核对是否框全了文字。':first?'再点对角，完成选框。':'选中一处画内文字，再点两个对角或拖框调整位置。':
    preview?'试读当前'+(speech?'对白。选择其他句子可以切换画面。':'画格。选择其他编号可以切换画格。'):
    speech?tail?'点说话人所在的位置，气泡尾巴会指向这里。':'点画面放置气泡，避开人物表情。':
      first?'再点对角，完成选框。':replace?'点选两个对角，重画第 '+(current+1)+' 格。':'按阅读顺序点选画格的两个对角，也可以用鼠标拖框。'
  return <main className="shell coordinates">
    <a className="link" href="?view=guide#dialogue"><ArrowLeft size={16}/>返回旁读指南</a>
    <div className="marker-heading">
      <div><h1>画格与气泡标注</h1>
        <p>{desk?'《'+desk.base.comic.title+'》 · '+desk.list.length+' 页。可来回翻页，最后一起保存标注。':'选一张图，或打开含 comic.json 的作品目录，复核 AI 标注。'}图片和台词不会上传。</p></div>
      <div>
        {main&&<button className="link" onClick={()=>{
          if (!canReplace()) return
          ++readId.current;clearDesk();update(starter());setTool('panels');setHistory([]);reset()
        }}><RotateCcw size={15}/>恢复示例</button>}
        <button className="secondary" disabled={loading} onClick={()=>picker.current?.click()}><ImagePlus size={17}/>{main?'换一张漫画':'选择本机图片'}</button>
        <button className="ink-button" disabled={loading} onClick={()=>folder.current?.click()}><FolderOpen size={17}/>{desk?'更换目录':'打开作品目录'}</button>
        <input type="file" aria-label="选择漫画作品目录" hidden multiple ref={el=>{folder.current=el;el?.setAttribute('webkitdirectory','')}}
          onChange={e=>{void load(Array.from(e.target.files??[]));e.target.value=''}}/>
        <input type="file" accept=".webp,.jpg,.jpeg,.png,.avif,.gif" ref={picker} hidden aria-label="选择本机漫画"
          onChange={e=>{choose(e.target.files?.[0]);e.target.value=''}}/>
      </div>
    </div>
    {ready&&<PageTurner desk={ready} read={file=>load([file],true)} turn={n=>show({...ready,cursor:n},true)}
      busy={loading} invalid={!!problem||loading} inspect={()=>submit()}/>}
    {(feedback||loading)&&<p className="desk-status" role="status">{loading?'正在读取本机文件…':feedback}</p>}
    {ready&&waiting.length>0&&<section className="desk-warning" aria-label="待核对图片">
      <div>
        <strong>还有 {waiting.length} 页待核对</strong>
        {issue?<><p>第 {issue.chapter} 话第 {issue.page} 页
          {!!issue.changed.length&&<> · 图片已更换 {issue.changed.join('、')}</>}
          {!!issue.unverified.length&&<> · 原标注缺少摘要 {issue.unverified.join('、')}</>}</p>
          <p>请在「预览与核对」中对照画格、对白及气泡位置。确认前可继续编辑和试读。</p></>:
          <p>换图或缺少摘要的页面需要核对后才能导出。</p>}
      </div>
      <div className="desk-tools">
        {issue&&<button className="ink-button" disabled={loading||!!problem} onClick={confirmArtwork}><Check size={16}/>我已核对本页</button>}
        {another!==undefined&&<button className="link" disabled={loading||!!problem} onClick={()=>show({...ready,cursor:another})}>下一待核对页</button>}
      </div>
    </section>}
    <section className="marker-studio" inert={loading}>
      <div className="marker-work">
        <header>
          <div role="group" className="marker-switch" aria-label="标注内容">
            <button aria-pressed={!speech&&!scene&&!printed} onClick={()=>{setTool('panels');reset()}}><PanelsTopLeft size={17}/>画格</button>
            {main&&!lines.length&&<button aria-pressed={printed} onClick={()=>{setTool('printed');reset()}}><ScanText size={17}/>原字定位</button>}
            {!draft.script&&<button aria-pressed={speech} onClick={()=>{setTool('speech');reset(main?0:1)}}><MessageCircle size={17}/>气泡</button>}
            {draft.regions&&<button aria-pressed={scene} onClick={()=>{setTool('scene');reset()}}><ScanText size={17}/>画内字</button>}
          </div>
          <button className="marker-play" aria-pressed={preview} disabled={!items.length||!!first||replace||!!(speech&&!line?.text.trim())}
            onClick={()=>setPreview(!preview)}>{preview?<><Crosshair size={16}/>继续标注</>:<><Eye size={16}/>试读效果</>}</button>
        </header>
        <Board key={name+':'+(url||'demo')+':'+tool} src={main?url:sample.image(name)} name={name} preview={preview}
          highlight={cue?itemRegions(raw,cue):undefined}
          panels={printed?cue?.regions?.map((r,i)=>({...r,id:String(i)}))??[]:speech?[]:scene?draft.regions!:panels} index={printed?rebox??-2:current} line={line} start={first} mark={mark}/>
        <div className="marker-note" role="status"><span>{note}</span>
          {(first||replace)&&<button onClick={()=>reset(current)}>取消选框</button>}</div>
      </div>
      <aside className="marker-aside" aria-label="编辑当前页">
        <div className="marker-form">
          <div className="marker-title"><h2>{printed?'原图文字稿':speech?'逐句对白':scene?'画内文字':'阅读顺序'}</h2>
            {ready?<span>第 {ready.list[ready.cursor].ref.chapter} 话第 {ready.list[ready.cursor].ref.page} 页</span>:main?<span>本机图片</span>:<span>示例 · 明早的船</span>}</div>
          {items.length>0?<div className="marker-order" role="group" aria-label={printed?'文字稿顺序':speech?'对白顺序':scene?'画内文字位置':'画格顺序'}>
            {items.map((item,i)=><button key={item.id} aria-label={'选择第 '+(i+1)+(printed?' 项':speech?' 句':scene?' 处':' 格')} aria-pressed={i===current}
              onClick={()=>{reset(i);if(preview)setPreview(true)}}>{i+1}</button>)}
          </div>:<p>{speech?'添加原作台词，或直接点图标注第一句。':'用已排好字的成稿标注画格，不需要切图。'}</p>}
          {printed&&!cue&&<>
            <label className="field">粘贴文字稿 JSON
              <textarea key={name} ref={pasted} rows={5} placeholder='[{"id":"s1","speaker":"…","text":"…"}]'/>
            </label>
            <button onClick={loadScript} className="secondary">导入本页文字稿</button>
          </>}
          {cue&&<div className="marker-scene">
            <strong>{cue.speaker||kindLabel[cue.kind]} · {cue.id}</strong>
            <p dir="auto">{itemText(raw,cue)??(cue.ms??850)+' 毫秒'}</p>
            {Object.keys(raw.translations??{}).map(lang=>itemText(raw,cue,lang)&&
              <p key={lang}>{lang} <bdi lang={lang}>{itemText(raw,cue,lang)}</bdi></p>)}
            {!!panels.length&&<label className="field">文字稿所属画格
              <select value={cue.panelId??''} onChange={e=>editCue({panelId:e.target.value||undefined})}>
                <option value="">未关联</option>
                {panels.map((p,i)=><option value={p.id} key={p.id}>第 {i+1} 格 · {p.id}</option>)}
              </select>
            </label>}
            {cue.sceneId&&<p>请在「画内字」中调整 {cue.sceneId} 的位置。</p>}
            {cue.regions?.map((area,i)=><div className="desk-tools" key={i}>
              <button className="link" onClick={()=>{reset(current);setRebox(i);setReplace(true)}}>重标第 {i+1} 处{area.outline?'轮廓':''}</button>
              <button className="link" onClick={()=>editCue({regions:cue.regions!.length===1?undefined:cue.regions!.filter((_,j)=>j!==i)})}>移除第 {i+1} 处</button>
            </div>)}
            <p>只调整位置。保留原字、署名和顺序，不绘制气泡。</p>
          </div>}
          {region&&<div className="marker-scene">
            <strong>{sceneKinds[region.kind??'other']} · {region.id}</strong>
            <p dir="auto">{region.text}</p>
            {Object.entries(raw.translations??{}).map(([code,t])=>t.sceneText&&Object.hasOwn(t.sceneText,region.id)?
              <p key={code}><small>{code}</small> <bdi lang={code}>{t.sceneText[region.id]}</bdi></p>:null)}
            <p>这里只校正选区，保留编号、原文和已有译文。</p>
          </div>}
          {speech&&desk&&(locked?<p>保留已有对白、译文和图层。可调整关联画格、气泡中心和尾巴指向。</p>:
            <label className="field">旁读底图
              <select value={draft.cleanPath||''} onChange={e=>commit({cleanPath:e.target.value||undefined})}>
                <option value="">沿用原页（请确认画面无字）</option>
                {images.filter(p=>p!==raw.src).map(path=><option key={path} value={path}>{path}</option>)}
              </select>
            </label>)}
          {speech&&!!main&&!desk&&<div className="marker-clean">
            <button className="link" onClick={()=>cleanPicker.current?.click()}><ImagePlus size={16}/>{clean?'更换无字版':'另选无字版'}</button>
            <input type="file" ref={cleanPicker} hidden accept=".webp,.jpg,.jpeg,.png,.avif,.gif" aria-label="选择单独的无字图"
              onChange={e=>{choose(e.target.files?.[0],true);e.target.value=''}}/>
            {clean?<button className="link" onClick={()=>commit({clean:undefined})}>沿用原图</button>:
              <p>如果原图已有字，建议单独选择一张无字阅读图。</p>}
          </div>}
          {line&&<>
            {!!panels.length&&<label className="field">对应画格
              <select value={line.panelId??''} onChange={e=>edit({panelId:e.target.value||undefined})}>
                <option value="">不关联</option>
                {panels.map((p,i)=><option value={p.id} key={p.id}>第 {i+1} 格 · {p.id}</option>)}
              </select>
            </label>}
            {!locked&&!!panels.length&&!!(draft.cleanPath||clean)&&<label className="marker-sheet-option">
              <input type="checkbox" checked={!!draft.sheet} onChange={e=>commit({sheet:e.target.checked||undefined})}/>
              无字图与原页画格对齐，跟读时按格裁切
            </label>}
            <label className="field">说话人
              <input readOnly={locked} value={line.speaker||''} maxLength={48} autoComplete="off" placeholder="留空显示为旁白"
                onChange={e=>edit({speaker:e.target.value||undefined})}/>
            </label>
            <label className="field">第 {current+1} 句台词
              <textarea readOnly={locked} value={line.text} maxLength={600} rows={2} placeholder="填入作者已确认的台词"
                onChange={e=>edit({text:e.target.value})}/>
            </label>
            {!preview&&<div role="group" aria-label="定位气泡" className="marker-switch">
              <button aria-pressed={!tail} onClick={()=>setTail(false)}>气泡中心</button>
              <button aria-pressed={tail} onClick={()=>setTail(true)}>尾巴指向</button>
              {line.tail&&<button onClick={()=>{edit({tail:undefined});setTail(false)}}>去掉尾巴</button>}
            </div>}
          </>}
          {!printed&&!scene&&items.length>0&&(!locked||!speech)&&<div className="marker-actions">
            {speech?<button className="link" disabled={lines.length>=256} onClick={addLine}><Plus size={17}/>添加台词</button>:
              <button className="link" onClick={()=>{reset(current);setReplace(true)}}><Crosshair size={16}/>重标此格</button>}
            <IconButton label="向前移动" disabled={current===0} onClick={()=>reorder(-1)}><ArrowUp size={17}/></IconButton>
            <IconButton label="向后移动" disabled={current>=items.length-1} onClick={()=>reorder(1)}><ArrowDown size={17}/></IconButton>
            <IconButton label={speech?'删除此句':'删除此格'} onClick={()=>reorder(0)}><Trash2 size={17}/></IconButton>
          </div>}
          {!items.length&&speech&&<button className="link" onClick={addLine}><Plus size={17}/>添加台词</button>}
          <button className="link marker-undo" disabled={!changed} onClick={undo}><Undo2 size={16}/>撤销上一步</button>
          {notice&&<p role="alert" className="form-error">{notice}</p>}
        </div>
        {ready?<ExportPlan count={ready.edits.size} save={()=>submit(true)} dirty={dirty} problem={problem||(waiting.length?'请先核对所列图片。':'')} canReset={ready.edits.has(ready.cursor)}
          reset={()=>{commit(draftOf({...ready,edits:new Map()}));reset()}}/>:<div className="marker-export">
          <h2>本页数据</h2>
          <p>{panels.length} 个画格 · {draft.script?draft.script.length+' 条文字稿':lines.length+' 句对白'}</p>
          {data?<><details ref={output}>
            <summary>查看 JSON</summary>
            <textarea ref={json} aria-label="本页 JSON" value={data} readOnly onFocus={e=>e.currentTarget.select()}/>
          </details>
          <div>
            <CopyButton label="复制本页" text={data} className="primary" onCopied={()=>setSaved(draft)}
              onFail={()=>{if(output.current)output.current.open=true;json.current?.select()}}/>
            <button className="secondary" onClick={()=>{download(data+'\n','page.json');setSaved(draft)}}><Download size={16}/>下载 JSON</button>
          </div></>:<p role="status">{problem}</p>}
          <p className="marker-foot"><Check size={16}/>{saved===draft?'已导出本页。':'离开前保存这一页。'}把数据交给 AI，合入 comic.json 的 pages 数组，并核对相对路径。单页文件无需上传。</p>
        </div>}
      </aside>
    </section>
    {report&&ready&&(proof?<ProofReader desk={ready} result={report} initial={proof} leave={()=>{setProof(undefined);setReport(undefined)}}/>:
      <DeskReview desk={ready} result={report} close={()=>setReport(undefined)} read={focus=>{
        const {chapter,page}=ready.list[ready.cursor].ref
        const here:Position={chapter:chapter-1,page:page-1,focus:printed?'transcript':speech?'dialogue':scene?'page':'panels',cue:printed?cue?.id:speech?line?.id:scene?undefined:panels[current]?.id}
        setProof(switchFocus(raw,here,focus))
      }}/>)}
  </main>
}
