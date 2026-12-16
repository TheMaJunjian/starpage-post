// Fractions of the displayed page, independent of zoom, device size and quality.
export type Box={x:number;y:number;w:number;h:number}
export type Point={x:number;y:number}
export type Handle='new'|'move'|'nw'|'ne'|'sw'|'se'
export type Drag={from:Point;box:Box;handle:Handle}
const limit=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n))
const small=.045

export function panelBox(after?:Box,ratio=1):Box {
  const h=after?.h??Math.min(.326,ratio*.78)
  const gap=Math.min(.012,ratio*.018)
  const y=after?Math.min(1-h,after.y+h+gap):Math.min(.007,ratio*.01)
  return {x:after?.x??.01,y,w:after?.w??.98,h}
}

export function moveBox({from,box,handle}:Drag,to:Point,ratio=1):Box {
  const minHeight=Math.min(small,small*ratio)
  const {x,y,w,h}=box
  const dx=to.x-from.x,dy=to.y-from.y
  if (handle==='move') return {...box,x:limit(x+dx,0,1-w),y:limit(y+dy,0,1-h)}
  if (handle==='new') {
    const width=limit(Math.abs(dx),small,1),height=limit(Math.abs(dy),minHeight,1)
    return {x:limit(Math.min(from.x,to.x),0,1-width),y:limit(Math.min(from.y,to.y),0,1-height),w:width,h:height}
  }
  const l=handle.endsWith('w')?limit(x+dx,0,x+w-small):x
  const t=handle.startsWith('n')?limit(y+dy,0,y+h-minHeight):y
  const r=handle.endsWith('e')?limit(x+w+dx,x+small,1):x+w
  const b=handle.startsWith('s')?limit(y+h+dy,y+minHeight,1):y+h
  return {x:l,y:t,w:r-l,h:b-t}
}
