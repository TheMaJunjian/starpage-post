import { useCallback, useEffect, useRef, useState } from 'react'
import type { Work } from './novel.ts'
import { readSaved,writeSaved } from './library.ts'
import { decodeRoute, emptyNotes, keyFor, noteVisit, readNotes, spotId, type Notebook, type Route, type Spot } from './notebook.ts'

// A local work has no stable public identifier. All of its notes die with
// the reader tab. On disk the per-work records are independent of progress.
import { forgetEntries } from './personalLibrary.ts'
const prefix='aimanpost-v1:notebook:'
export function forgetNotes(key:string){
  void forgetEntries(key)
  try {localStorage.removeItem(prefix+key)}catch{ /* Storage may be disabled. */ }
}
export function clearVisits() {
  try{
    for(const k of Object.keys(localStorage)){
      if(!k.startsWith(prefix))continue
      const id=k.slice('aimanpost-v1:'.length)
      const raw=readSaved(id)
      if(raw&&typeof raw==='object')writeSaved(id,{...raw,recent:[],seen:{}})
    }
  }catch{ /* Reading remains usable without storage. */ }
}

export function useNotebook(book:Work,enabled=true) {
  const persistent=enabled&&book.source.kind!=='local'
  const [data]=useState(()=>persistent?readNotes(book,readSaved(keyFor(book.key))):emptyNotes())
  const [unavailable,setUnavailable]=useState(false)
  const [,changed]=useState(0)
  const [route,setRoute]=useState<{route:Route; index:number}>()
  const [branches,setBranches]=useState<{from:Spot;title:string;to:Spot}[]>([])
  const [invite,setInvite]=useState(()=>enabled?decodeRoute(book,location.hash):undefined)
  const [hold,setHold]=useState<Spot>()
  const held=useRef<Spot|undefined>(undefined)
  const persist=useCallback(()=>{
    if(persistent)setUnavailable(!writeSaved(keyFor(book.key),data))
  },[persistent,book.key,data])
  const save=useCallback((edit:(d:Notebook)=>void)=>{
    edit(data); persist();changed(i=>i+1)
  },[persist,data])
  const visit=useCallback((s:Spot,visible?:[number,number])=>{
    if(!enabled||held.current)return
    noteVisit(data,book,s,visible)
    persist()
    if(('novel'in book?book.novel:book.comic).reading)changed(n=>n+1)
  },[data,persist,book,enabled])
  function clip(s?:Spot) {
    held.current=s
    setHold(s)
  }
  function togglePin(s:Spot) {
    save(d=>{
      const i=d.pins.findIndex(item=>spotId(s)===spotId(item))
      if(i>=0)d.pins.splice(i,1)
      else if(d.pins.length<500)d.pins.unshift(s)
    })
  }
  return {data,visit,save,togglePin,hold,held,clip,route,setRoute,invite,setInvite,branches,setBranches,unavailable,persistent}
}
export type Notes=ReturnType<typeof useNotebook>

export function useComicVisit(root:React.RefObject<HTMLElement|null>,notes:Notes,s:Spot,second:Spot|undefined,active:boolean) {
  const {visit}=notes
  const id=spotId(s)
  const other=second&&spotId(second)
  useEffect(()=>{
    if(!active)return
    // A slow or broken page, a preloaded neighbour and a page crossed while
    // dragging the slider must never unlock an author's spoiler.
    let timer=0
    const host=root.current
    const onScreen=(image:HTMLImageElement|null)=>{
      if(!image?.complete||!image.naturalWidth)return false
      const box=image.closest('.guided-frame,.sheet')?.getBoundingClientRect()
      if(!box||!box.width||!box.height)return false
      const view=image.closest('.viewport,.guided-canvas')?.getBoundingClientRect()
      return Math.min(box.right,view?.right??innerWidth,innerWidth)>Math.max(box.left,view?.left??0,0)&&
        Math.min(box.bottom,view?.bottom??innerHeight,innerHeight)>Math.max(box.top,view?.top??0,0)
    }
    const check=()=>{
      if(document.hidden)return
      if(host?.querySelector('.guided-frame img.guided-page')&&!host.querySelector('.guided-loading,.guided-error')){
        const img=host.querySelector<HTMLImageElement>('.guided-frame img.guided-page')
        if(onScreen(img??null))visit(s)
      }else for(const it of [s,second]){
        if(!it)continue
        const img=host?.querySelector<HTMLImageElement>('.sheet.ok[data-page="'+it.page+'"] img')
        if(onScreen(img??null))visit(it)
      }
    }
    const schedule=()=>{
      window.clearTimeout(timer)
      timer=window.setTimeout(check,360)
    }
    schedule()
    host?.addEventListener('load',schedule,true)
    host?.addEventListener('scroll',schedule,true)
    document.addEventListener('visibilitychange',schedule)
    return ()=>{
      window.clearTimeout(timer);host?.removeEventListener('load',schedule,true);host?.removeEventListener('scroll',schedule,true)
      document.removeEventListener('visibilitychange',schedule)
    }
  },[visit,root,id,other,active])
}
