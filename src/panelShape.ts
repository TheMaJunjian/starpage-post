import type { ArtPanel, Point, Rect } from './guided.ts'

type Ring=Point[]
const corners=([x,y,w,h]:Rect):Ring=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]
export const shaped=(p:ArtPanel)=>!!(p.outline||p.holes)
export const contours=(p:ArtPanel)=>[p.outline??corners(p.rect),...p.holes??[]]
const cross=([x,y]:Point,[a,b]:Point,[u,v]:Point)=>(a-x)*(v-y)-(b-y)*(u-x)
const between=(a:number,b:number,x:number)=>x>=Math.min(a,b)&&x<=Math.max(a,b)
const onEdge=(a:Point,b:Point,x:Point)=>Math.abs(cross(a,b,x))<1e-12&&between(a[0],b[0],x[0])&&between(a[1],b[1],x[1])
function intersects(a:Point,b:Point,c:Point,d:Point) {
  if(onEdge(a,b,c)||onEdge(a,b,d)||onEdge(c,d,a)||onEdge(c,d,b))return true
  return cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0
}
function inside(ring:Ring,pt:Point){
  let yes=false
  const [x,y]=pt
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const a=ring[i],b=ring[j]
    if(onEdge(a,b,pt))return true
    if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])yes=!yes
  }
  return yes
}
export function containsPoint(p:ArtPanel,pt:Point) {
  const [x,y,w,h]=p.rect
  return pt[0]>=x&&pt[0]<=x+w&&pt[1]>=y&&pt[1]<=y+h&&
    (!p.outline||inside(p.outline,pt))&&!p.holes?.some(r=>inside(r,pt))
}

// Author and AI tools may approximate the drawing with polygons. Disallow
// self-intersections, touching holes and runaway vertex counts.
export function readShape(value:Record<string,unknown>,rect:Rect,where:string):Pick<ArtPanel,'outline'|'holes'> {
  const [x,y,w,h]=rect
  function ring(raw:unknown,key:string):Ring {
    if(!Array.isArray(raw)||raw.length<3||raw.length>64)throw new Error(key+' 需要 3 到 64 个顶点，首尾无需重复。')
    const parsed=raw.map((v):Point=>{
      if(!Array.isArray(v)||v.length!==2||!v.every(Number.isFinite)||v[0]<x||v[1]<y||
        v[0]>Math.min(1,x+w+1e-9)||v[1]>Math.min(1,y+h+1e-9))throw new Error(key+' 顶点必须在 rect 内，使用整页的 [x,y]。')
      return [v[0],v[1]]
    })
    let area=0
    parsed.forEach((a,i)=>{
      const b=parsed[(i+1)%parsed.length]
      const c=parsed[(i+2)%parsed.length]
      area+=a[0]*b[1]-a[1]*b[0]
      if(onEdge(a,b,c)||onEdge(b,c,a))throw new Error(key+' 有重复或折返的顶点。')
      for(let j=i+2;j<parsed.length;j++){
        if(i===0&&j===parsed.length-1)continue
        if(intersects(a,b,parsed[j],parsed[(j+1)%parsed.length]))throw new Error(key+' 边界不能自交。')
      }
    })
    if(Math.abs(area)<1e-10)throw new Error(key+' 面积过小。')
    return parsed
  }
  const result:Pick<ArtPanel,'outline'|'holes'>={}
  if(value.outline!==undefined)result.outline=ring(value.outline,where+'.outline')
  if(value.holes!==undefined){
    if(!Array.isArray(value.holes)||!value.holes.length||value.holes.length>8)throw new Error(where+'.holes 需要 1 到 8 个挖空区域。')
    const outer=result.outline??corners(rect)
    const all=[outer]
    for(const [i,hole] of value.holes.entries()){
      const inner=ring(hole,where+'.holes['+i+']')
      if(!inside(outer,inner[0])||all.some((r,n)=>
        (n>0&&(inside(r,inner[0])||inside(inner,r[0])))||
        r.some((a,j)=>inner.some((b,k)=>intersects(a,r[(j+1)%r.length],b,inner[(k+1)%inner.length]))))){
        throw new Error(where+'.holes 须在轮廓内部，不能相交、相切或嵌套。')
      }
      all.push(inner)
    }
    result.holes=all.slice(1)
  }
  return result
}

// CSS evenodd, with each closed loop connected by a retraced edge.
export function panelClip(panel:ArtPanel,space:'crop'|'page'|'fog') {
  const [x,y,w,h]=space==='crop'?panel.rect:[0,0,1,1]
  const rings=contours(panel)
  if(space==='fog')rings.unshift(corners([0,0,1,1]))
  const start=rings[0][0]
  const path=rings.flatMap(r=>[...r,r[0],start])
  return 'polygon(evenodd, '+path.map(([a,b])=>(a-x)/w*100+'% '+(b-y)/h*100+'%').join(',')+')'
}
export function resizePanel(p:ArtPanel,rect:Rect):ArtPanel {
  const [x,y,w,h]=p.rect
  const fit=(ring:Ring)=>ring.map(([a,b]):Point=>[
    Math.min(1,rect[0]+(a-x)*rect[2]/w),Math.min(1,rect[1]+(b-y)*rect[3]/h)
  ])
  return {...p,rect,...p.outline&&{outline:fit(p.outline)},...p.holes&&{holes:p.holes.map(fit)}}
}
