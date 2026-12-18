import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Headphones, Pause, Play, Repeat1, RotateCcw, Square } from 'lucide-react'
import { adjacent, type Book } from './model.ts'
import type { NovelBook, Work } from './novel.ts'
import type { Spot } from './notebook.ts'
import { anchorId, comicChoices, comicTrack, prosePiece, proseChoices, trackIndex, type ChapterText, type Piece } from './readerAnchors.ts'
import type { PrivateLibrary } from './usePrivateLibrary.ts'
import { parseCut } from './audioFiles.ts'
import './interactions.css'

type Common={book:Work; library:PrivateLibrary; blocked:boolean; edit:()=>void}
type Sequence={rows:Piece[];from:number}
type Props=Common & Sequence & {personalTrack?:Sequence;view:string;show:(p:Piece|undefined)=>void;following?:(piece:Piece)=>Piece[]}
type Request={rows:Piece[];i:number;once:boolean}
type Status='idle'|'loading'|'playing'|'paused'|'end'
const key=(s:Spot)=>[s.chapter,s.page,s.focus,s.cue,s.phase,s.pace,s.language].join(':')
const match=(p:Piece,lib:PrivateLibrary)=>!p.ms&&!!lib.items.get(anchorId(p))?.voice

// A real position, not a timer, drives the image. Keep a single media element
// for the whole run so subsequent lines can inherit the user's play gesture.
function DubBar({book,rows:original,from:start,personalTrack,view,show,following,library,blocked,edit}:Props){
  const host=useRef<HTMLDivElement>(null)
  const [preferMine,choose]=useState(true)
  const [status,setStatus]=useState<Status>('idle')
  const [error,fail]=useState('')
  const [request,setRequest]=useState<Request>()
  const origin=useRef<Request|undefined>(undefined)
  const audio=useRef<HTMLAudioElement>(null)
  const task=useRef<{dispose:()=>void;resume:()=>void;pause:()=>void}|null>(null)
  const latest=useRef({show,following})
  useLayoutEffect(()=>{latest.current={show,following}})
  const clear=useCallback(()=>{
    task.current?.dispose()
    task.current=null
  },[])
  const stop=useCallback((final:Status='idle',message='')=>{
    clear()
    setRequest(undefined);setStatus(final);fail(message)
    latest.current.show(undefined)
  },[clear])
  const play=useCallback((r:Request)=>{
    clear();fail('')
    setStatus('loading')
    latest.current.show(r.rows[r.i])
    setRequest(r)
  },[clear])
  const current=request?.rows[request.i]
  const active=!!current
  const author=useMemo(()=>original.some(x=>x.src),[original])
  const personal=useMemo(()=>personalTrack?.rows.some(x=>match(x,library))||original.some(x=>match(x,library)),
    [personalTrack?.rows,original,library.items])
  const has=author||personal
  const useMine=preferMine||!author
  const {rows,from}=useMine&&personalTrack?personalTrack:{rows:original,from:start}
  const at=rows[from]
  const selected=current??at
  const usePersonal=(p:Piece)=>useMine&&match(p,library)
  const label=book.key==='sample/ferry'||book.key==='sample/ferry-pages'?'千问 · AI 配音':'原文配音'

  useEffect(()=>{
    if(!active)return
    const cancel=()=>stop()
    const hidden=()=>{if(document.hidden)stop('idle','已离开阅读页，配音已停止。')}
    window.addEventListener('pagehide',cancel)
    window.addEventListener('starpage:speech',cancel)
    document.addEventListener('visibilitychange',hidden)
    return ()=>{
      window.removeEventListener('pagehide',cancel)
      window.removeEventListener('starpage:speech',cancel)
      document.removeEventListener('visibilitychange',hidden)
    }
  },[active,stop])
  useLayoutEffect(()=>{
    if(blocked){stop();origin.current=undefined;return}
    if(!current){setStatus('idle');fail('');origin.current=undefined;return}
    if('comic'in book&&view!==key(current.at)||'novel'in book&&view!==[current.at.chapter,current.at.language].join(':'))stop()
  },[view,blocked,book,stop])
  useEffect(()=>clear,[clear])
  useEffect(()=>{
    const player=audio.current
    if(!request||!current||!player||blocked)return
    let disposed=false,paused=false,frame=0,timer=0,url='',limit=0
    let remaining=current.ms||0, started=0
    const {rows:run,i,once}=request
    const piece=current
    const mine=usePersonal(piece)
    const root=host.current?.closest('.reader,.novel-reader')
    function next(){
      if(disposed||paused)return
      if(once){stop();return}
      if(i+1<run.length){play({rows:run,i:i+1,once});return}
      const following=latest.current.following?.(piece)
      if(following?.some(p=>p.src||usePersonal(p)))play({rows:following,i:0,once})
      else stop('end')
    }
    function failure(){
      if(!disposed)stop('idle',mine?'本机音频未能播放。请换文件或浏览器，也可以在「试配」中导出。':'这段配音未能播放。可重试，或用阅读工具听读文字。')
    }
    function resume(){
      if(disposed)return
      paused=false
      if(piece.ms&&!mine){
        started=performance.now()
        timer=window.setTimeout(next,remaining)
        setStatus('playing')
      }else{
        setStatus('loading')
        player!.play().catch(error=>{
          if(disposed||paused)return
          if(error?.name==='NotAllowedError'){
            window.clearTimeout(limit);setStatus('paused');fail('浏览器需要再点一次「继续」。')
          }else failure()
        })
      }
    }
    task.current={
      dispose(){
        disposed=true
        window.clearTimeout(timer);window.clearTimeout(limit);cancelAnimationFrame(frame)
        player.onended=player.onerror=player.onplaying=null
        player.pause();player.removeAttribute('src');player.load()
        if(url)URL.revokeObjectURL(url)
      },
      pause(){
        paused=true;player.pause();window.clearTimeout(timer);setStatus('paused')
        if(piece.ms)remaining=Math.max(0,remaining-(performance.now()-started))
      },resume,
    }
    async function start(){
      try{
        if(!piece.ms||mine){
          if(mine){
            const clip=await library.load(anchorId(piece))
            if(disposed)return
            if(!clip)return failure()
            url=URL.createObjectURL(clip)
          }else if(!piece.src){
            stop('idle','到达没有配音的位置，已停在这里。')
            return
          }
          player!.onerror=failure
          player!.onended=next
          player!.onplaying=()=>{if(!disposed){window.clearTimeout(limit);setStatus('playing')}}
          player!.src=url||book.image(piece.src!)
          limit=window.setTimeout(failure,30000)
        }
        resume()
      }catch{failure()}
    }
    const began=performance.now()
    function ready(){
      if(disposed)return
      if(document.hidden){stop();return}
      if('novel'in book){void start();return}
      const image=root?.querySelector<HTMLImageElement>('.guided-frame img.guided-page, .sheet.ok[data-page="'+piece.at.page+'"] img')
      if(image?.complete&&image.naturalWidth&&!root?.querySelector('.guided-loading')&&image.getBoundingClientRect().width){
        void start()
      }else if(root?.querySelector('.sheet-error,.quality-error')||performance.now()-began>20000){
        stop('idle','请等画面加载成功后再播放。')
      }else frame=requestAnimationFrame(ready)
    }
    ready()
    return clear
  },[request,book,clear,play,stop])

  if(!has&&!active&&!error&&status!=='end')return null
  const begin=(once:boolean)=>{
    window.dispatchEvent(new Event('starpage:dub'))
    if(status==='end'&&!once&&origin.current)play(origin.current)
    else if(at){
      const entry={rows,i:from,once}
      if(!once)origin.current=entry
      play(entry)
    }
  }
  const focused=selected&&usePersonal(selected)
  return <div className="dub-strip" ref={host}>
    <audio ref={audio} preload="none" aria-hidden="true"/>
    <div className="dub-row">
      {active?<button className="dub-main" onClick={()=>{
        if(status==='loading')stop()
        else if(status==='paused'){fail('');task.current?.resume()}
        else task.current?.pause()
      }}>{status==='playing'?<Pause/>:<Play/>}{status==='playing'?'暂停配音':status==='paused'?'继续配音':'取消加载'}</button>:
        has&&<button className="dub-main" onClick={()=>begin(false)}>{status==='end'?<RotateCcw/>:<Headphones/>}{status==='end'?'再听一遍':'播放配音'}</button>}
      <span className="dub-who" aria-live="polite">{active&&status==='loading'?'等待画面与配音':status==='end'?'配音结束':focused?'个人配音':selected?.ms?'画面停留':selected&&!selected.src?'此处未配音':label}
        {'novel'in book&&selected?' · 第 '+(selected.at.paragraph!+1)+' 段':current&&request?' · '+(request.i+1)+'/'+request.rows.length:''}</span>
      {active?<button title="停止配音" aria-label="停止配音" onClick={()=>stop()}><Square/></button>:
        at&&(at.src||focused)&&<button title="单独播放当前片段" aria-label="单独播放当前片段" onClick={()=>begin(true)}><Repeat1/></button>}
      {personal&&author&&!active&&<button className="dub-choice" aria-label="优先使用个人配音" aria-pressed={preferMine} onClick={()=>{choose(!preferMine);setStatus('idle');fail('')}}>{preferMine?'我的优先':'只听原版'}</button>}
      <button className="dub-edit" onClick={()=>{stop();edit()}}>试配</button>
    </div>
    {error&&<div className="dub-error" role="alert">{error}</div>}
  </div>
}

export function ComicDub(props:Common&{book:Book;at:Spot;go:(s:Spot)=>void}){
  const {book,at,go,library}=props
  const page=book.comic.chapters[at.chapter].pages[at.page]
  const rows=useMemo(()=>!page.audio&&!library.items.size?[]:comicTrack(book,at),
    [book,page,at.chapter,at.page,at.pace,at.language,library.items])
  const current=library.items.size?comicChoices(book,at)[0]:undefined
  const personalTrack=current&&!current.text&&!at.phase&&match(current,library)?{rows:[current],from:0}:undefined
  return <DubBar {...props} rows={rows} personalTrack={personalTrack} from={trackIndex(rows,at)} view={key(at)}
    show={piece=>{if(piece&&key(piece.at)!==key(at))go(piece.at)}}
    following={piece=>{
      if(!piece.text&&!piece.ms)return []
      const next=adjacent(book.comic,piece.at,1)
      if(next)return comicTrack(book,{...next,language:at.language,pace:at.pace})
      return []
    }}/>
}

function novelSequence(book:NovelBook,content:ChapterText,library?:PrivateLibrary){
  const part=book.novel.chapters[content.chapter]
  const authored=!content.language&&part.audio||undefined
  const recorded=new Map<number,Set<string>>()
  if(library)for(const item of library.items.values()){
    const at=item.at
    if(!item.voice||at.chapter!==content.chapter||at.language!==content.language)continue
    const n=at.paragraph!
    if(!recorded.has(n))recorded.set(n,new Set())
    if(at.cut)recorded.get(n)!.add(at.cut)
  }
  if(!authored&&!recorded.size)return []
  const marked=new Set([...recorded.keys(),...Object.keys(authored??{}).map(k=>parseInt(k)-1)])
  const result:Piece[]=[]
  let covered=false
  for(const [i,block] of content.blocks.entries()){
    if(!block.text||!marked.has(i)&&!covered)continue
    const p=prosePiece(book,content,i)
    if(!p)continue
    const cuts=recorded.get(i)
    // Long chapters may have just one recording. Keep only playable pieces
    // and a single stop at the start of each gap, never skip across a gap.
    if(library&&match(p,library)||p.src&&!cuts?.size){
      result.push(p);covered=true
      continue
    }
    const pieces:Piece[]=[]
    if(marked.has(i)){
      const remaining=new Set(cuts)
      for(const part of proseChoices(book,content,i).slice(1)){
        remaining.delete(part.at.cut!)
        if(part.src||library&&match(part,library))pieces.push(part)
      }
      for(const cut of remaining){
        const take=prosePiece(book,content,i,cut)
        if(take&&library&&match(take,library))pieces.push(take)
      }
      pieces.sort((a,b)=>parseInt(a.at.cut!)-parseInt(b.at.cut!))
    }
    if(p.src&&!pieces.length){result.push(p);covered=true;continue}
    let end=0
    function gap(stop:number){
      if(covered&&p!.text.slice(end,stop).trim()){
        result.push({...p!,src:undefined,text:p!.text.slice(end,stop),
          at:{...p!.at,cut:[end,stop,p!.stamp].join('.')}})
        covered=false
      }
    }
    for(const clip of pieces){
      const range=parseCut(clip.at.cut)!
      gap(range.start)
      end=Math.max(end,range.end)
      result.push(clip);covered=true
    }
    gap(p.text.length)
  }
  return result
}
export function NovelDub(props:Common&{book:NovelBook;content:ChapterText;here:number;selected?:{paragraph:number;cut?:string};show:(piece:Piece|undefined)=>void}){
  const {content,book,library,here}=props
  const rows=useMemo(()=>novelSequence(book,content),[book,content])
  const personal=useMemo(()=>library.items.size?novelSequence(book,content,library):undefined,[book,content,library.items])
  function starting(pieces:Piece[]){
    const selected=props.selected
    if(selected?.cut&&selected.paragraph>=here){
      const index=pieces.findIndex(p=>p.at.paragraph===selected.paragraph&&p.at.cut===selected.cut&&(p.src||match(p,library)))
      if(index!==-1)return index
    }
    const from=pieces.findIndex(p=>p.at.paragraph!>=here&&(p.src||match(p,library)))
    return from>=0?from:Math.max(0,pieces.findIndex(p=>p.src||match(p,library)))
  }
  return <DubBar {...props} rows={rows} from={starting(rows)} personalTrack={personal&&{rows:personal,from:starting(personal)}} view={[content.chapter,content.language].join(':')}/>
}
