import {useEffect,useState,type RefObject} from 'react'
import {proseText} from './audioFiles.ts'
import {fingerprint,type Spot} from './notebook.ts'
import type {PrivateEntry,Ink} from './personalLibrary.ts'
import {cutOf,validCut,type ChapterText,type Piece} from './readerAnchors.ts'

type SelectionAt={paragraph:number;cut?:string}
function selected(article:HTMLElement,content:ChapterText):SelectionAt|undefined{
  const sel=window.getSelection()
  if(!sel?.rangeCount||sel.isCollapsed)return
  const range=sel.getRangeAt(0)
  function row(node:Node){
    const el=node instanceof Element?node:node.parentElement
    if(!el||el.closest('.nt-inline'))return
    return el.closest<HTMLElement>('[data-prose]')
  }
  const block=row(range.startContainer)
  if(!block||!article.contains(block)||block!==row(range.endContainer))return
  const paragraph=Number(block.dataset.prose)
  const text=proseText(content.blocks[paragraph].text,content.markdown)
  const before=range.cloneRange()
  before.selectNodeContents(block)
  before.setEnd(range.startContainer,range.startOffset)
  const words=range.toString()
  const start=before.toString().length
  if(!words.trim()||text.slice(start,start+words.length)!==words)return
  return {paragraph,cut:cutOf(text,start,start+words.length)}
}
export function useProseSelection(ref:RefObject<HTMLElement|null>,content:ChapterText|undefined,blocked:boolean){
  const [where,select]=useState<SelectionAt>()
  useEffect(()=>{
    select(undefined)
    if(blocked||!content)return
    const change=()=>select(ref.current?selected(ref.current,content):undefined)
    document.addEventListener('selectionchange',change)
    return ()=>document.removeEventListener('selectionchange',change)
  },[blocked,ref,content])
  return where
}

type Span={start:number;end:number;cut?:string;ink?:Ink;focus?:'voice'|'link'}
export type Marks=Map<number,Span[]>
export function highlights(content:ChapterText|undefined,items:Map<string,PrivateEntry>,target:SelectionAt,active?:Piece){
  const result:Marks=new Map()
  if(!content)return result
  function add(at:SelectionAt,attrs:Partial<Span>,stamp?:number){
    const i=at.paragraph
    const block=content!.blocks[i]
    if(!block?.text)return
    const text=proseText(block.text,content!.markdown)
    if(stamp!==undefined&&stamp!==fingerprint(text))return
    const r=at.cut?validCut(text,at.cut):{start:0,end:text.length}
    if(!r)return
    const spans=result.get(i)??[]
    spans.push({start:r.start,end:r.end,cut:at.cut,...attrs})
    result.set(i,spans)
  }
  const same=(s:Spot)=>s.chapter===content.chapter&&s.language===content.language
  for(const {at,ink,note,stamp} of items.values()){
    if(same(at)&&(ink||note))add({paragraph:at.paragraph!,cut:at.cut},{ink:ink||'honey'},stamp)
  }
  if(active&&same(active.at))add({paragraph:active.at.paragraph!,cut:active.at.cut},{focus:'voice'},active.stamp)
  else if(target.cut)add(target,{focus:'link'})
  return result
}

// Keep text nodes in document order, with no duplicate text or Markdown markers.
// Split marks at emphasis boundaries and where the reader's highlights overlap.
export function inline(text:string,markdown:boolean,spans?:Span[]){
  let cursor=0
  function draw(words:string){
    if(!spans)return words
    const offset=cursor
    cursor+=words.length
    const stops=new Set([offset,cursor])
    for(const {start,end} of spans){
      if(start>offset&&start<cursor)stops.add(start)
      if(end>offset&&end<cursor)stops.add(end)
    }
    return Array.from(stops).sort((a,b)=>a-b).map((end,i,all)=>{
      if(!i)return null
      const start=all[i-1]
      const chunk=words.slice(start-offset,end-offset)
      const ranges=spans.filter(s=>s.start<=start&&s.end>=end)
      if(!ranges.length)return chunk
      const active=ranges.find(s=>s.focus)
      const picked=active??ranges.reduce((a,b)=>b.end-b.start<a.end-a.start?b:a)
      return <mark key={start} data-cut={picked.cut||''} data-current={active?.focus}
        className={'ink-'+(picked.ink||'honey')}>{chunk}</mark>
    })
  }
  return markdown?text.split(/(\*\*[^*\n]+\*\*)/g).map((chunk,i)=>i%2?
    <strong key={i}>{draw(chunk.slice(2,-2))}</strong>:draw(chunk)):draw(text)
}
