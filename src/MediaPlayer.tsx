import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Captions, Gauge, Maximize, Play, RotateCcw } from 'lucide-react'
import { languageName } from './editions.ts'
import { parseVtt, decodeVtt } from './mediaChecks.ts'
import { requestText } from './sources.ts'
import { externalVideo, MAX_VTT, videoTime, type Clip, type LibraryWork } from './video.ts'
import './video.css'

type ScreenProps={
  book:LibraryWork; item:Clip; poster?:string; resume?:number; language?:string; requested?:boolean
  progress?:(time:number,duration:number,ended:boolean)=>void
  finish?:()=>void; onLanguage?:(lang:string)=>void; rate?:number; onRate?:(rate:number)=>void
}

async function captions(book:LibraryWork,path:string,signal:AbortSignal){
  if(book.localFile){
    const file=book.localFile(path)
    if(!file||file.size>MAX_VTT)throw Error('未找到可读字幕。')
    return parseVtt(decodeVtt(new Uint8Array(await file.arrayBuffer())))
  }
  return parseVtt(await requestText(book.image(path),signal,false,MAX_VTT,true)??'')
}
const safeText=(text:string)=>text.replaceAll('<','&lt;').replaceAll('>','&gt;')

export function MediaPlayer({book,item,poster,resume=0,language='',requested,finish,progress,onLanguage,rate=1,onRate}:ScreenProps){
  const video=useRef<HTMLVideoElement>(null)
  const tracks=useRef(new Map<string,TextTrack>())
  const [attempt,change]=useState(0)
  const [error,fail]=useState('')
  const [restart,offerRestart]=useState(false)
  const target=useRef(0)
  const [subError,warn]=useState(false)
  const [ready,setReady]=useState(false)
  const [portrait,setPortrait]=useState(false)
  const [done,setDone]=useState(false)
  const [speed,setSpeed]=useState(rate)
  const external=externalVideo(item.src)
  const {start=0,end,subtitles}=item
  const langs=Object.keys(subtitles??{})
  const [lang,setLanguage]=useState(()=>language==='off'?'':langs.includes(language)?language:langs[0]??'')
  const chosen=lang?subtitles?.[lang]:undefined
  const started=useRef(false)
  const ending=useRef(false)
  const playing=useRef(false)
  const last=useRef(0)
  const notify=useRef(progress)
  notify.current=progress

  function begin(){
    const el=video.current
    if(!el)return
    fail('');setReady(false);setDone(false);change(n=>n+1)
    target.current=restart?0:resume
    offerRestart(false)
    ending.current=false
    started.current=true
    playing.current=false
    const url=external?item.src:book.image(item.src)
    if(!url||url==='data:,'){fail('找不到视频，请核对作品目录。');return}
    el.src=url+(start||end?'#t='+start+(end?','+end:''):'')
    el.defaultPlaybackRate=speed;el.playbackRate=speed
    void el.play().catch(e=>{
      if(e.name==='NotAllowedError')setReady(true)
      else if(e.name!=='AbortError')fail('暂时无法播放。请核对文件、网络或浏览器支持的编码。')
    })
  }

  // A clip may mount directly after the reader presses its play button.
  // A direct link, an episode change and an external host always wait for a click here.
  useLayoutEffect(()=>{
    const el=video.current!
    let active=true
    if(requested&&!external)queueMicrotask(()=>{if(active)begin()})
    const hide=()=>{if(!document.hidden)return;el.pause()}
    const pause=()=>{save(el,true,el.ended);el.pause()}
    document.addEventListener('visibilitychange',hide)
    window.addEventListener('pagehide',pause)
    return ()=>{
      active=false
      document.removeEventListener('visibilitychange',hide)
      window.removeEventListener('pagehide',pause)
      save(el,true,el.ended)
      el.pause()
      if(el.hasAttribute('src')){
        el.removeAttribute('src')
        el.load()
      }
    }
  },[])
  useEffect(()=>{
    for(const track of tracks.current.values())track.mode='disabled'
    warn(false)
    if(!attempt||!chosen)return
    const el=video.current!,task=new AbortController()
    const existing=tracks.current.get(lang)
    if(existing){existing.mode='showing';return}
    void captions(book,chosen,task.signal).then(cues=>{
      if(task.signal.aborted)return
      const track=el.addTextTrack('subtitles',languageName(lang),lang)
      track.mode='hidden'
      for(const cue of cues)track.addCue(new VTTCue(cue.start,cue.end,safeText(cue.text)))
      tracks.current.set(lang,track)
      track.mode='showing'
    }).catch(()=>{if(!task.signal.aborted)warn(true)})
    return ()=>task.abort()
  },[attempt,lang,chosen,book])

  // A server may ignore Range requests. Chromium then clamps currentTime to
  // zero on every seek. Do not keep seeking from the seeking event or play
  // a different part of the movie when the requested segment isn't available.
  function cannotSeek(el:HTMLVideoElement){
    el.pause()
    target.current=0
    offerRestart(!finish)
    fail(finish?'片源暂不支持跳转，无法定位到这个片段。请返回漫画或稍后重试。':'片源暂不支持跳转，无法从指定时间续播。')
  }
  function seek(el:HTMLVideoElement,t:number){
    try{
      el.currentTime=t
      if(Math.abs(el.currentTime-t)<.1)return true
    }catch{ /* This media source is not seekable. */ }
    cannotSeek(el)
    return false
  }
  function metadata(el:HTMLVideoElement){
    const duration=el.duration
    if(Number.isFinite(duration)&&(start>=duration||end!==undefined&&end>duration+.15)){
      el.pause();fail('片段时间超过视频长度，请作者核对起止秒数。');return
    }
    const t=target.current>start&&target.current<duration?target.current:start
    target.current=0
    if(t&&!seek(el,t))return
    el.defaultPlaybackRate=speed;el.playbackRate=speed
    setPortrait(el.videoHeight>el.videoWidth)
    setReady(true)
  }
  function save(el:HTMLVideoElement,force=false,ended=false){
    if(!playing.current||!Number.isFinite(el.duration)||!el.duration)return
    if(!force&&Date.now()-last.current<1500)return
    last.current=Date.now()
    notify.current?.(ended?el.duration:el.currentTime,el.duration,ended)
  }
  function complete(el:HTMLVideoElement){
    if(ending.current)return
    ending.current=true
    save(el,true,true)
    playing.current=false
    el.pause()
    setDone(true)
    finish?.()
  }
  function clamp(el:HTMLVideoElement){
    if(!started.current||el.readyState<1||el.seeking||error)return
    if(el.currentTime<start-.05){seek(el,start);return}
    if(end!==undefined&&el.currentTime>=end-.01){complete(el);return}
    save(el)
  }
  function fullscreen(){
    const el=video.current as HTMLVideoElement&{webkitEnterFullscreen?:()=>void}
    if(el.requestFullscreen)void el.requestFullscreen().catch(()=>el.webkitEnterFullscreen?.())
    else el.webkitEnterFullscreen?.()
  }
  const pending=!!attempt&&!error&&!ready
  useEffect(()=>{
    if(!pending)return
    const el=video.current!
    const since=Date.now()
    const timer=setInterval(()=>{
      if(!started.current||el.readyState>=1)return
      // Some engines report audio time without ever producing video metadata.
      const unsupported=el.currentTime>1
      if(!unsupported&&Date.now()-since<30000)return
      started.current=false
      el.pause();el.removeAttribute('src');el.load()
      fail(unsupported?'此浏览器未能解码画面，请换一个浏览器或设备试播。':'片源加载超时，请检查网络后重试。')
    },1000)
    return ()=>clearInterval(timer)
  },[pending,attempt])
  const message=error||(!attempt&&external?'播放时连接 '+new URL(item.src).hostname:'')
  return <div className="movie-player">
    <div className={'movie-frame'+(portrait?' portrait':'')}>
      {poster&&!ready&&<img src={poster} alt=""/>}
      <video ref={video} crossOrigin="anonymous" playsInline preload="none" controls={ready&&!error}
        aria-label={item.title||'动画片段'} disablePictureInPicture={!!finish}
        onLoadedMetadata={e=>metadata(e.currentTarget)}
        onRateChange={e=>{setSpeed(e.currentTarget.playbackRate);onRate?.(e.currentTarget.playbackRate)}}
        onPlaying={e=>{playing.current=true;ending.current=false;setDone(false);save(e.currentTarget,true)}}
        onPause={e=>{const el=e.currentTarget;if(end!==undefined&&el.currentTime>=end-.01)complete(el);else save(el,true,el.ended)}}
        onTimeUpdate={e=>clamp(e.currentTarget)}
        onSeeked={e=>{const el=e.currentTarget;clamp(el);if(el.paused&&!el.seeking)save(el,true,el.ended)}}
        onEnded={e=>complete(e.currentTarget)}
        onError={()=>{if(started.current)fail('视频未能加载。请检查网络、视频编码'+(external?'及外站跨域授权':'')+'。')}}/>
      {(!ready||!!error)&&<div className="movie-start">
        {message&&<span role={error?'alert':'status'}>{message}</span>}
        <button disabled={pending} onClick={begin}>
          {error?<RotateCcw/>:<Play fill="currentColor"/>}
          {restart?'从头播放':error?'重试播放':pending?'正在加载…':resume>=1?'从 '+videoTime(resume)+' 继续':'播放'}
        </button>
        {pending&&<button className="movie-stop" onClick={()=>{video.current?.pause();video.current?.removeAttribute('src');video.current?.load();change(0);started.current=false}}>取消加载</button>}
      </div>}
    </div>
    <div className="movie-settings">
      {langs.length>0&&<label><Captions size={18}/><select aria-label="字幕" value={lang} onChange={e=>{setLanguage(e.target.value);onLanguage?.(e.target.value||'off')}}>
        {langs.map(l=><option key={l} value={l}>{languageName(l)}</option>)}<option value="">关闭字幕</option>
      </select></label>}
      <label><Gauge size={17}/><select aria-label="播放速度" value={speed} onChange={e=>{
        const value=Number(e.target.value)
        setSpeed(value);video.current!.defaultPlaybackRate=value;video.current!.playbackRate=value
      }}>{[...new Set([.5,.75,1,1.25,1.5,1.75,2,speed])].sort((a,b)=>a-b).map(v=>
        <option key={v} value={v}>{v}×</option>)}</select></label>
      {ready&&<button onClick={fullscreen}><Maximize size={16}/>全屏</button>}
      {done&&<span role="status">本集已结束</span>}
    </div>
    {subError&&<p role="alert">字幕暂时无法显示，可以换一种语言或关闭字幕。视频可继续播放。</p>}
  </div>
}
