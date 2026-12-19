import { Credits } from './Credits.tsx'
import { OfflineDownload } from './OfflineDownload.tsx'
import { useRef, useState } from 'react'
import { ArrowLeft, Bookmark, ChevronRight, ExternalLink, Film, Play, Share2 } from 'lucide-react'
import type { Progress } from './model.ts'
import { episodeKey, videoTime, type VideoBook, type Screening } from './video.ts'
import { sourcePage, videoLink } from './sources.ts'
import { IconButton, Share } from './ui.tsx'
import { MediaPlayer } from './MediaPlayer.tsx'
import { Follow } from './ReaderSubscriptions.tsx'
import { SupportPanel } from './SupportPanel.tsx'

export default function VideoReader({book,initial,leave,saved,favorite,remove,record}:{
  book:VideoBook;initial:Screening;leave:()=>void;saved:boolean;favorite:()=>void;remove:()=>void
  record:(book:VideoBook,progress:Progress)=>void
}){
  const {video,source}=book
  const [{chapter,seconds},choose]=useState(initial)
  const item=video.chapters[chapter]
  const [share,setShare]=useState('')
  const [finished,finish]=useState(false)
  const stage=useRef<HTMLDivElement>(null)
  const time=useRef(initial.seconds)
  const subLang=useRef(video.language)
  const rate=useRef(1)
  const many=video.chapters.length>1
  function select(i:number){
    if(i===chapter)return
    stage.current?.querySelector('video')?.pause()
    choose({chapter:i,seconds:0})
    time.current=0;finish(false)
    history.replaceState(history.state,'',videoLink(book,i,0,location.href))
    window.scrollTo(0,0)
  }
  function update(t:number,duration:number,ended:boolean){
    time.current=ended?0:t
    finish(ended)
    record(book,{chapter,page:0,chapterTitle:item.title,src:episodeKey(item),updated:Date.now(),seconds:t,duration,
      percent:Math.min(100,Math.floor(t*100/duration)),finished:ended&&chapter===video.chapters.length-1})
    const next=videoLink(book,chapter,time.current,location.href)
    // A pause or unmount can arrive after navigating to a different episode or book.
    const current=new URL(location.href)
    current.searchParams.delete('t')
    if(location.href!==next&&current.href.replaceAll('%2F','/')===videoLink(book,chapter,0,location.href))
      history.replaceState(history.state,'',next)
  }
  function pause(){stage.current?.querySelector('video')?.pause()}
  function invite(){
    pause()
    const current=stage.current?.querySelector('video')
    time.current=current?.readyState&&!current.ended?current.currentTime:time.current
    setShare(videoLink(book,chapter,time.current,location.href))
  }
  return <main className="screening shell">
    <header>
      <button className="link" onClick={()=>{pause();leave()}}><ArrowLeft size={19}/>{history.state?.fromShelf?'返回':'书架'}</button>
      <span><Film size={17}/>星页放映室</span>
      <div><IconButton label={saved?'取消收藏':'收藏视频'} aria-pressed={saved} onClick={favorite}><Bookmark fill={saved?'currentColor':'none'}/></IconButton>
        {source.kind!=='local'&&<IconButton label="分享视频" onClick={invite}><Share2/></IconButton>}</div>
    </header>
    <div className="screening-body">
      <div className="screening-stage" ref={stage}>
        <MediaPlayer book={book} key={chapter} item={item} poster={video.cover?book.image(video.cover):undefined}
          language={subLang.current} onLanguage={l=>{subLang.current=l}} rate={rate.current} onRate={s=>{rate.current=s}}
          resume={seconds} progress={update}/>
        <div className="movie-current"><h2>{many&&<small>第 {chapter+1} 集</small>}{item.title!=='第 '+(chapter+1)+' 集'||!many?item.title:''}</h2>
          {chapter<video.chapters.length-1&&<button className={finished?'primary':'link'} onClick={()=>select(chapter+1)}>下一集<ChevronRight size={18}/></button>}
        </div>
      </div>
      <aside className="screening-list">
        <div className="movie-intro">
          <span>{video.status==='ongoing'?'连载中':video.status==='completed'?'已完结':'动画短剧'} · {video.chapters.length} 集</span>
          <h1>{video.title}</h1>
          {video.author&&<p>{video.author}</p>}
          {video.description&&<p>{video.description}</p>}
        </div>
        <Credits work={video}/>
        {many&&<nav aria-label="选集">{video.chapters.map((ch,i)=>
          <button key={episodeKey(ch)} aria-current={i===chapter?'true':undefined} onClick={()=>select(i)}>
            <span>{String(i+1).padStart(2,'0')}</span>{ch.title}{chapter===i&&<Play size={15} fill="currentColor"/>}
          </button>)}</nav>}
        {source.kind==='github'&&<div className="movie-follow"><Follow book={book}/></div>}
        <SupportPanel book={book}/>
        <OfflineDownload book={book} onOpen={pause}/>
        <div className="movie-links">
          {source.kind==='github'&&<a href={sourcePage(source)} target="_blank" rel="noreferrer">原仓库<ExternalLink size={14}/></a>}
          {source.kind==='sample'&&<a href="?view=guide&task=publish#video">发布自己的视频<ChevronRight size={15}/></a>}
          {source.kind!=='sample'&&<button onClick={()=>{pause();remove()}}>移出书架</button>}
        </div>
      </aside>
    </div>
    {share&&<Share video close={()=>setShare('')} url={share} first={videoLink(book,0,0,location.href)}
      locationLabel={item.title+' · '+videoTime(time.current)}/>}
  </main>
}
