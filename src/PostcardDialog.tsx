import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowLeft, ChevronRight, Download, Plus, RotateCcw, Share2, Trash2 } from 'lucide-react'
import { message } from './model.ts'
import { downloadBlob } from './library.ts'
import { IconButton, Modal } from './ui.tsx'
import { moveBox, panelBox, type Box, type Drag, type Handle } from './crop.ts'
import { drawCard, qr, snapshot, type Credit } from './postcard.ts'
import './postcard.css'

export type CardProps={
  image:HTMLImageElement|null;credit:Credit;lite:boolean;close:()=>void;back:()=>void
}

function fromPointer(e:PointerEvent<HTMLDivElement>) {
  const rect=e.currentTarget.getBoundingClientRect()
  return {x:(e.clientX-rect.left)/rect.width,y:(e.clientY-rect.top)/rect.height}
}
function describe(box:Box) {
  const percent=(n:number)=>Math.round(n*100)+'%'
  return '左 '+percent(box.x)+'，上 '+percent(box.y)+'，宽 '+percent(box.w)+'，高 '+percent(box.h)
}

export default function PostcardDialog({image,credit,lite,close,back}:CardProps) {
  const ratio=image?.naturalHeight?image.naturalWidth/image.naturalHeight:1
  const tall=ratio<.5
  const frame=useRef<HTMLDivElement>(null)
  const [boxes,setBoxes]=useState<Box[]>(()=>[panelBox(undefined,ratio)])
  const [index,setIndex]=useState(0)
  const box=boxes[index]
  const drag=useRef<(Drag & {id:number})|undefined>(undefined)
  const original=useRef<HTMLCanvasElement>(null)
  const postcard=useRef<HTMLCanvasElement>(null)
  const code=useRef<ReturnType<typeof qr>|undefined>(undefined)
  const [file,setFile]=useState<File>()
  const [preview,setPreview]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const reset=()=>{
    setBoxes([panelBox(undefined,ratio)])
    setIndex(0)
    frame.current?.scrollTo(0,0)
  }
  useLayoutEffect(()=>{
    if (!tall || preview) return
    const viewport=frame.current
    const crop=viewport?.querySelector<HTMLElement>('.crop-box')
    if (!viewport || !crop) return
    const shift=crop.getBoundingClientRect().top-viewport.getBoundingClientRect().top
    if (shift<0 || shift+crop.offsetHeight>viewport.clientHeight) viewport.scrollTop+=shift-18
  },[index,tall,preview])

  useLayoutEffect(()=>{
    try {
      if (!image) throw new Error('本页还没有加载完成，请返回阅读器稍后重试。')
      snapshot(original.current!,image)
      code.current=qr(credit.url)
    } catch (e) { setError(message(e)) }
  },[image,credit])

  useLayoutEffect(()=>{
    if (error || !code.current) return
    const canvas=postcard.current!
    try {
      drawCard(canvas,original.current!,boxes,credit,code.current)
    } catch { setError('无法绘制选区，请返回后再试。');return }
    setFile(undefined)
    setNotice('')
    let active=true
    const timer=setTimeout(()=>{
      const name=credit.title.replace(/[<>:"/\\|?*]/g,'-').slice(0,48)+'-第'+credit.chapter+'话-第'+credit.page+'页-星页邮局.png'
      canvas.toBlob(blob=>{
        if (!active) return
        if (blob) setFile(new File([blob],name,{type:'image/png'}))
        else setError('保存图像失败，请缩小选区后重试。')
      },'image/png')
    },140)
    return ()=>{ active=false;clearTimeout(timer) }
  },[boxes,credit,error])

  useEffect(()=>{
    const dialog=postcard.current?.closest('dialog')
    dialog?.scrollTo(0,0)
  },[preview])
  function select(next:Box) {
    setBoxes(items=>items.map((item,i)=>i===index?next:item))
  }
  function start(e:PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button!==0) return
    const handle=(e.target as HTMLElement).dataset.handle as Handle|undefined
    if (!tall || handle || e.pointerType!=='touch') e.preventDefault()
    e.currentTarget.focus({preventScroll:true})
    drag.current={id:e.pointerId,box,handle:handle??'new',from:fromPointer(e)}
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function draw(e:PointerEvent<HTMLDivElement>) {
    const act=drag.current
    if (!act || act.id!==e.pointerId) return
    if (tall && act.handle==='new' && e.pointerType==='touch') return
    const to=fromPointer(e)
    if (act.handle==='new' && Math.hypot(to.x-act.from.x,to.y-act.from.y)<.012) return
    select(moveBox(act,to,ratio))
  }
  function end(e:PointerEvent<HTMLDivElement>) {
    const act=drag.current
    if (!act || act.id!==e.pointerId) return
    drag.current=undefined
    if (tall && act.handle==='new') {
      const to=fromPointer(e)
      if (Math.hypot(to.x-act.from.x,(to.y-act.from.y)/ratio)<.03) {
        select(moveBox({from:{x:box.x+box.w/2,y:box.y+box.h/2},box,handle:'move'},to,ratio))
      }
    }
  }
  function key(e:KeyboardEvent) {
    const step=e.altKey ? .002 : .012
    const x=e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0
    const y=e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0
    if (!x && !y) return
    e.preventDefault()
    select(moveBox({from:{x:0,y:0},box,handle:e.shiftKey?'se':'move'},{x,y:tall?y*ratio:y},ratio))
  }
  async function share() {
    if (!file) return
    try { await navigator.share({files:[file],title:credit.title}) }
    catch (e) {
      if (!(e instanceof DOMException && e.name==='AbortError')) setNotice('此设备无法直接分享图片，请先保存明信片。')
    }
  }
  const shareable=file && navigator.canShare?.({files:[file]})
  return <Modal title="漫画明信片" close={close} variant="postcard-dialog">
    {error?<><p role="alert">{error}</p>
      <div className="modal-actions"><button className="primary" onClick={back}>返回分享链接</button></div>
    </>:<div className={'postcard-layout'+(preview?' show-card':'')}>
      <section className="postcard-select">
        <header>
          <strong>选画面</strong>
          <button className="link" onClick={reset}><RotateCcw size={14}/>重置</button>
        </header>
        <div ref={frame} className={'crop-desk'+(tall?' crop-tall':'')}>
          <div className="crop-image" style={{'--ratio':ratio} as CSSProperties}
            role="group" aria-label="漫画选区" aria-describedby="crop-how" tabIndex={0}
            onKeyDown={key} onPointerDown={start} onPointerMove={draw} onPointerUp={end}
            onLostPointerCapture={()=>{drag.current=undefined}}>
            <canvas ref={original} aria-label={'第 '+credit.page+' 页'+(lite?'省流版':'')}/>
            <div className="crop-box" data-handle="move"
              style={{left:box.x*100+'%',top:box.y*100+'%',width:box.w*100+'%',height:box.h*100+'%'}}>
              {['nw','ne','sw','se'].map(handle=><i data-handle={handle} key={handle}/>)}
            </div>
          </div>
        </div>
        <div className="crop-tools">
          {boxes.map((b,i)=><button className="crop-number" aria-pressed={i===index} aria-label={'选择第 '+(i+1)+' 格'}
            key={i} title={describe(b)} onClick={()=>setIndex(i)}>{i+1}</button>)}
          {boxes.length<3 && <button className="link" onClick={()=>{
            setIndex(boxes.length);setBoxes([...boxes,panelBox(boxes.at(-1),ratio)])
          }}><Plus size={16}/>再加一格</button>}
          {boxes.length>1 && <IconButton label="移除当前格" onClick={()=>{
            setBoxes(boxes.filter((_,i)=>i!==index));setIndex(Math.max(0,index-1))
          }}><Trash2/></IconButton>}
        </div>
        <p id="crop-how" className="hint">{tall?'框外上下滚动长图，轻点定位，拖动边角调整。':'拖动边角调整范围，框内移动，框外重新画。'}可按顺序选同页 1–3 格。<span>方向键移动，Shift 加方向键缩放。</span></p>
        <button className="primary crop-mobile" onClick={()=>setPreview(true)}>预览明信片<ChevronRight size={17}/></button>
      </section>
      <section className="postcard-result">
        <header><strong>明信片预览</strong><small>{credit.location||'第 '+credit.chapter+' 话 · 第 '+credit.page+' 页'}{lite?' · 省流版':''}</small></header>
        <div className="card-desk">
          <canvas ref={postcard} role="img" aria-label={credit.title+'，'+credit.author+'，'+boxes.length+' 格明信片'}/>
        </div>
        <p className="hint">二维码会打开这一页。图片在本机制作，分享前请留意剧透。</p>
        {notice && <p role="status" className="hint">{notice}</p>}
        <div className="postcard-actions">
          <button className="link crop-mobile" onClick={()=>setPreview(false)}><ArrowLeft size={16}/>调整</button>
          {shareable && <button className="secondary" onClick={share}><Share2 size={16}/>分享</button>}
          <button className="primary" disabled={!file} onClick={()=>file && downloadBlob(file,file.name)}>
            <Download size={17}/>保存明信片
          </button>
        </div>
      </section>
    </div>}
  </Modal>
}
