import { useEffect, useRef, type RefObject } from 'react'

export function Magnifier({view,locked,suppress}:{view:RefObject<HTMLDivElement|null>;locked:boolean;suppress:RefObject<number>}){
  const glass=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    const root=view.current,el=glass.current
    if(!root||!el)return
    const context=el.getContext('2d')
    if(!context)return
    let active=false,timer=0,down:PointerEvent|undefined
    function end(){
      clearTimeout(timer)
      if(active)suppress.current=Date.now()+450
      el!.hidden=true;active=false;down=undefined
    }
    function draw(x:number,y:number){
      const sheet=document.elementFromPoint(x,y)?.closest<HTMLElement>('.sheet.ok')
      const img=sheet?.querySelector('img')
      if(!img||!root!.contains(sheet!)||!img.naturalWidth)return false
      const box=img.getBoundingClientRect()
      const scale=Math.min(box.width/img.naturalWidth,box.height/img.naturalHeight)
      if(!scale)return false
      const w=scale*img.naturalWidth,h=scale*img.naturalHeight
      const [ox,oy]=getComputedStyle(img).objectPosition.split(' ').map(v=>v.endsWith('%')?parseFloat(v)/100:.5)
      const dx=x-box.left-(box.width-w)*ox,dy=y-box.top-(box.height-h)*(oy??.5)
      if(dx<0||dy<0||dx>w||dy>h)return false
      const width=Math.min(window.innerWidth-20,268),height=136
      const dpr=Math.min(2,window.devicePixelRatio||1)
      el!.width=width*dpr;el!.height=height*dpr
      const left=Math.max(10,Math.min(innerWidth-width-10,x-width/2))
      const top=y>height+42?y-height-30:Math.min(innerHeight-height-8,y+32)
      Object.assign(el!.style,{width:width+'px',height:height+'px',left:left+'px',top:top+'px'})
      // Draw the decoded image directly. This never reads back any pixels,
      // exports an image, downloads another one or bypasses the quality setting.
      context!.scale(dpr,dpr)
      context!.drawImage(img,width/2-dx*2.6,height/2-dy*2.6,w*2.6,h*2.6)
      el!.hidden=false
      return true
    }
    function start(e:PointerEvent) {
      if(!e.isPrimary){end();return}
      if(e.button!==0||!(e.target as Element).closest('.sheet.ok')||(e.target as Element).closest('button:not(.scene-hit)'))return
      down=e
      const show=()=>{
        active=draw(e.clientX,e.clientY)
        if(active)suppress.current=Date.now()+550
      }
      if(locked)show()
      else timer=window.setTimeout(show,380)
    }
    function move(e:PointerEvent){
      if(!down)return
      if(!active){if(Math.hypot(e.clientX-down.clientX,e.clientY-down.clientY)>8)end();return}
      suppress.current=Date.now()+500
      if(!draw(e.clientX,e.clientY))el!.hidden=true
    }
    function block(e:Event){if(active||locked)e.preventDefault()}
    root.addEventListener('pointerdown',start)
    root.addEventListener('contextmenu',block)
    root.addEventListener('touchmove',block,{passive:false})
    window.addEventListener('pointermove',move)
    window.addEventListener('pointerup',end,true)
    window.addEventListener('pointercancel',end,true)
    window.addEventListener('blur',end)
    return ()=>{
      end()
      root.removeEventListener('pointerdown',start)
      root.removeEventListener('contextmenu',block)
      root.removeEventListener('touchmove',block)
      window.removeEventListener('pointermove',move)
      window.removeEventListener('pointerup',end,true)
      window.removeEventListener('pointercancel',end,true)
      window.removeEventListener('blur',end)
    }
  },[view,locked,suppress])
  return <canvas ref={glass} className="nt-lens" aria-hidden="true" hidden/>
}
