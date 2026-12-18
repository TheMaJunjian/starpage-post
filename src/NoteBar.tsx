import { BookmarkPlus, ChevronLeft, ChevronRight, Undo2, X } from 'lucide-react'
import { spotLabel, type Spot } from './notebook.ts'
import type { Notes } from './useNotebook.ts'
import type { Work } from './novel.ts'

export type Navigation={notes:Notes;book:Work;at:Spot;go:(s:Spot)=>void;close:()=>void}
export function NoteBar({notes,book,go,open,commit}:{commit:()=>void;notes:Notes;book:Work;go:(s:Spot)=>void;open:()=>void}){
  const {route,hold,invite}=notes
  const fork=notes.branches.at(-1)
  if(!route&&!hold&&!invite&&!fork)return null
  const r=route?.route
  const i=route?.index??-1
  function step(next:number){
    if(!r?.stops[next])return
    notes.setRoute({route:r,index:next});go(r.stops[next])
  }
  return <div className="nt-bar">
    {fork&&!route&&!hold&&<>
      <button onClick={()=>{notes.setBranches(stack=>stack.slice(0,-1));go(fork.from)}}><Undo2 size={15}/>回到选择点</button>
      <button aria-label="结束分支回退" onClick={()=>notes.setBranches([])}><X size={17}/></button>
    </>}
    {hold&&<button onClick={()=>{notes.clip();notes.setRoute(undefined);go(hold)}} title={'回到 '+spotLabel(book,hold)}>
      <Undo2 size={15}/>{r?'回夹页':'回到夹页 · '+spotLabel(book,hold)}</button>}
    {r?<><button disabled={!i} aria-label="路线上一站" onClick={()=>step(i-1)}><ChevronLeft size={16}/></button>
      <button className="nt-trail-name" onClick={open}><span>{r.name}</span>{i+1}/{r.stops.length}</button>
      <button disabled={i===r.stops.length-1} aria-label="路线下一站" onClick={()=>step(i+1)}><ChevronRight size={16}/></button>
      <button aria-label="退出路线" onClick={()=>notes.setRoute(undefined)}><X size={17}/></button></>:
      hold?<button onClick={()=>{notes.clip();commit()}}>从这里续读</button>:
      invite&&<><button onClick={open} className="nt-trail-name"><BookmarkPlus size={15}/><span>查看选读路线 · {invite.name}</span></button>
        <button aria-label="忽略选读路线" onClick={()=>notes.setInvite(undefined)}><X size={17}/></button></>}
  </div>
}
