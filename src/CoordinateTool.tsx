import {useEffect, useLayoutEffect, useRef, useState, type PointerEvent} from 'react'
import {ArrowDown, ArrowLeft, ArrowUp, Check, Crosshair, Download, Eye, FolderOpen, ImagePlus,
  MessageCircle, PanelsTopLeft, Plus, RotateCcw, Trash2, Undo2} from 'lucide-react'
import {Bubble, frameStyle} from './GuidedStage.tsx'
import {remapDialogue, sceneAt, type ArtPanel, type Line, type Point, type Rect} from './guided.ts'
import {download, samples} from './library.ts'
import {message, parsePage, picture, type Page} from './model.ts'
import {CopyButton, IconButton} from './ui.tsx'
import './coordinates.css'

type Draft={main?:File;clean?:File;panels:ArtPanel[];lines:Line[]}
const sample=samples.find(b=>b.source.kind==='sample'&&b.source.id==='ferry')!
const demo=sample.comic.chapters[0].pages[0]
function starter():Draft {
  return {panels:demo.panels!,lines:remapDialogue(demo.dialogue!,p=>p,false).lines}
}
function pageOf({main,clean,panels,lines}:Draft):Page {
  const cleanSrc=main?clean?.name:demo.dialogue!.cleanSrc
  return {src:main?.name||demo.src,...(panels.length&&{panels}),
    ...(lines.length&&{dialogue:{...(cleanSrc&&{cleanSrc}),lines}})}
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
  const [url,setUrl]=useState<string>()
  useLayoutEffect(()=>{
    if (!file) { setUrl(undefined);return }
    const next=URL.createObjectURL(file)
    setUrl(next)
    return ()=>URL.revokeObjectURL(next)
  },[file])
  return url
}

type BoardProps={
  src?:string; name:string; preview:boolean; panels:ArtPanel[]; index:number; line?:Line
  start?:Point; mark:(pt:Point,from?:Point)=>void
}
function Board({src,name,preview,panels,index,line,start,mark}:BoardProps) {
  const [size,setSize]=useState<Point>()
  const [error,setError]=useState(false)
  const [wide,setWide]=useState(false)
  const [cursor,setCursor]=useState<Point>()
  const drag=useRef<Point|undefined>(undefined)
  const [end,setEnd]=useState<Point>()
  const rect=preview?panels[index]?.rect:undefined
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
      <div className="marker-sheet" style={{width:wide?'100%':'min(100%, '+ratio*56+'dvh)', aspectRatio:ratio,visibility:size?'visible':'hidden'}}>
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

export default function CoordinateTool() {
  const [draft,update]=useState<Draft>(starter)
  const [history,setHistory]=useState<Draft[]>([])
  const [saved,setSaved]=useState<Draft>()
  const readId=useRef(0)
  const [speech,setSpeech]=useState(false)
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
  const items=speech?lines:panels
  const current=Math.min(index,Math.max(0,items.length-1))
  const line=speech?lines[current]:undefined
  const raw=pageOf(draft)
  const name=speech?clean?.name||sceneAt(raw,current+1,'story').src:raw.src
  const url=usePicture(speech&&clean?clean:main)
  const changed=history.length>0
  const dirty=!!main&&changed&&saved!==draft
  useEffect(()=>{
    if (!dirty) return
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[dirty])
  function reset(n=0) {
    setIndex(n);setFirst(undefined);setTail(false);setReplace(false);setNotice('');setPreview(false)
  }
  function commit(change:Partial<Draft>) {
    setHistory(values=>[...values.slice(-39),draft])
    update({...draft,...change})
    setNotice('')
  }
  function undo() {
    if (!changed) return
    update(history.at(-1)!);setHistory(history.slice(0,-1));reset(current)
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
      if (dirty&&!window.confirm('换图会清除本页标注，已复制或下载本页数据吗？')) return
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
    commit({lines:[...lines,{id:'l'+serial.current++,text:''}]})
    reset(lines.length)
  }
  function mark(point:Point,from?:Point) {
    if (preview) return
    if (speech) {
      if (line) edit(tail?{tail:point}:{at:point})
      else {commit({lines:[{id:'l'+serial.current++,text:'',at:point}]});reset()}
      return
    }
    const corner=from||first
    if (!corner) {setFirst(point);return}
    const rect=between(corner,point)
    if (!rect[2]||!rect[3]) {setNotice('两个角需同时有宽度和高度。');return}
    if (replace&&panels[current]) {
      commit({panels:panels.map((p,i)=>i===current?{...p,rect}:p)})
      reset(current)
    } else {
      if (panels.length>=128) {setNotice('本页已标注 128 个画格。');return}
      commit({panels:[...panels,{id:'p'+serial.current++,rect}]})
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
    commit(speech?{lines:move(lines)}:{panels:move(panels)})
    reset(current+direction)
  }
  let data='',problem=''
  if (first||replace) problem='完成或取消当前选框后再复制。'
  else if (!panels.length&&!lines.length) problem='先标出画格或添加一句台词。'
  else if (lines.some(l=>!l.text.trim())) problem='请填写第 '+(lines.findIndex(l=>!l.text.trim())+1)+' 句台词，或删除空白句。'
  else try { data=JSON.stringify(parsePage(raw,'本页'),null,2) }
  catch(e) { problem=message(e) }

  const note=preview?'试读当前'+(speech?'对白。选择其他句子可以切换画面。':'画格。选择其他编号可以切换画格。'):
    speech?tail?'点说话人所在的位置，气泡尾巴会指向这里。':'点画面放置气泡，避开人物表情。':
      first?'再点对角，完成选框。':replace?'点选两个对角，重画第 '+(current+1)+' 格。':'按阅读顺序点选画格的两个对角，也可以用鼠标拖框。'
  return <main className="shell coordinates">
    <a className="link" href="?view=guide#dialogue"><ArrowLeft size={16}/>返回旁读指南</a>
    <div className="marker-heading">
      <div><h1>画格与气泡标注</h1>
        <p>选一张漫画，在本机生成坐标。图片和台词不会上传。</p></div>
      <div>
        {main&&<button className="link" onClick={()=>{
          if (dirty&&!window.confirm('返回示例会清除本页标注，已经保存了吗？')) return
          update(starter());setHistory([]);reset()
        }}><RotateCcw size={15}/>恢复示例</button>}
        <button className="ink-button" onClick={()=>picker.current?.click()}><FolderOpen size={17}/>{main?'换一张漫画':'选择本机图片'}</button>
        <input type="file" accept=".webp,.jpg,.jpeg,.png,.avif,.gif" ref={picker} hidden aria-label="选择本机漫画"
          onChange={e=>{choose(e.target.files?.[0]);e.target.value=''}}/>
      </div>
    </div>
    <section className="marker-studio">
      <div className="marker-work">
        <header>
          <div role="group" className="marker-switch" aria-label="标注内容">
            <button aria-pressed={!speech} onClick={()=>{setSpeech(false);reset()}}><PanelsTopLeft size={17}/>画格</button>
            <button aria-pressed={speech} onClick={()=>{setSpeech(true);reset(main?0:1)}}><MessageCircle size={17}/>气泡</button>
          </div>
          <button className="marker-play" aria-pressed={preview} disabled={!items.length||!!first||replace||!!(speech&&!line?.text.trim())}
            onClick={()=>setPreview(!preview)}>{preview?<><Crosshair size={16}/>继续标注</>:<><Eye size={16}/>试读效果</>}</button>
        </header>
        <Board key={name+':'+(url||'demo')+':'+speech} src={main?url:sample.image(name)} name={name} preview={preview}
          panels={speech?[]:panels} index={current} line={line} start={first} mark={mark}/>
        <div className="marker-note" role="status"><span>{note}</span>
          {(first||replace)&&<button onClick={()=>reset(current)}>取消选框</button>}</div>
      </div>
      <aside className="marker-aside" aria-label="编辑当前页">
        <div className="marker-form">
          <div className="marker-title"><h2>{speech?'逐句对白':'阅读顺序'}</h2>
            {main?<span>本机图片</span>:<span>示例 · 明早的船</span>}</div>
          {items.length>0?<div className="marker-order" role="group" aria-label={speech?'对白顺序':'画格顺序'}>
            {items.map((item,i)=><button key={item.id} aria-label={'选择第 '+(i+1)+(speech?' 句':' 格')} aria-pressed={i===current}
              onClick={()=>{reset(i);if(preview)setPreview(true)}}>{i+1}</button>)}
          </div>:<p>{speech?'添加原作台词，或直接点图标注第一句。':'用已排好字的成稿标注画格，不需要切图。'}</p>}
          {speech&&!!main&&<div className="marker-clean">
            <button className="link" onClick={()=>cleanPicker.current?.click()}><ImagePlus size={16}/>{clean?'更换无字版':'另选无字版'}</button>
            <input type="file" ref={cleanPicker} hidden accept=".webp,.jpg,.jpeg,.png,.avif,.gif" aria-label="选择单独的无字图"
              onChange={e=>{choose(e.target.files?.[0],true);e.target.value=''}}/>
            {clean?<button className="link" onClick={()=>commit({clean:undefined})}>沿用原图</button>:
              <p>如果原图已有字，建议单独选择一张无字阅读图。</p>}
          </div>}
          {line&&<>
            <label className="field">说话人
              <input value={line.speaker||''} maxLength={48} autoComplete="off" placeholder="留空显示为旁白"
                onChange={e=>edit({speaker:e.target.value||undefined})}/>
            </label>
            <label className="field">第 {current+1} 句台词
              <textarea value={line.text} maxLength={600} rows={2} placeholder="填入作者已确认的台词"
                onChange={e=>edit({text:e.target.value})}/>
            </label>
            {!preview&&<div role="group" aria-label="定位气泡" className="marker-switch">
              <button aria-pressed={!tail} onClick={()=>setTail(false)}>气泡中心</button>
              <button aria-pressed={tail} onClick={()=>setTail(true)}>尾巴指向</button>
              {line.tail&&<button onClick={()=>{edit({tail:undefined});setTail(false)}}>去掉尾巴</button>}
            </div>}
          </>}
          {items.length>0&&<div className="marker-actions">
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
        <div className="marker-export">
          <h2>本页数据</h2>
          <p>{panels.length} 个画格 · {lines.length} 句对白</p>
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
        </div>
      </aside>
    </section>
  </main>
}
