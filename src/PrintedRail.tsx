import { useEffect, useId, useMemo, useRef } from 'react'
import { Play, Repeat1, Square, Volume2 } from 'lucide-react'
import { contours } from './panelShape.ts'
import { dots, itemRegions, itemText, kindLabel, readingSteps, type Region } from './transcript.ts'
import { RoleVoices, useReaderVoice } from './RoleVoices.tsx'
import type { Notes } from './useNotebook.ts'
import type { Book, Edition, Position } from './model.ts'

// Independent cutouts form a union, even if two text boxes overlap.
// The underlying, already-lettered image is never replaced or sampled.
export function InkHighlight({areas}:{areas:Region[]}){
  const id=useId()
  if(!areas.length)return null
  const paths=areas.map((r,i)=>contours({...r,id:String(i)}).map(ring=>'M'+ring.map(p=>p.join(' ')).join('L')+'Z').join(''))
  return <svg className="ink-highlight" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
    <defs><mask id={id} x="0" y="0" width="1" height="1" maskUnits="userSpaceOnUse">
      <rect width="1" height="1" fill="white"/>
      {paths.map((d,i)=><path key={i} fillRule="evenodd" d={d} fill="black"/>)}
    </mask></defs>
    <rect width="1" height="1" mask={'url(#'+id+')'} fill="#12151c" opacity=".76"/>
    {paths.map((d,i)=><path className="ink-ring" key={i} d={d} vectorEffect="non-scaling-stroke"
      strokeLinejoin="round" stroke="#ffc880" strokeWidth="2" fill="none"/>)}
  </svg>
}

export function PrintedRail({book,notes,pos,edition,seek,paused,alreadyRead}:{alreadyRead?:(id:string)=>boolean;book:Book;notes:Notes;pos:Position;edition:Edition;seek:(id:string)=>void;paused?:boolean}){
  const page=book.comic.chapters[pos.chapter].pages[pos.page]
  const {play,stop,available,playing,error,names}=useReaderVoice(book,notes)
  const voiceStep=useRef<string|undefined>(undefined)
  const language=edition.language
  const sequence=useMemo(()=>{
    const descriptions=book.comic.reading?.filter(a=>a.kind==='description'&&a.at.page===pos.page+1&&a.at.ch===pos.chapter+1)??[]
    return readingSteps(page).map(row=>{
      const translation=language?itemText(page,row,language):undefined
      const silent=row.id.startsWith('~')
      const description=silent?descriptions.flatMap(a=>a.kind==='description'&&a.at.panel===row.panelId?[a.text]:[]).join(' '):''
      const original=itemText(page,row)||description
      const text=translation||original||'…'
      const ms=!description&&(row.kind==='pause'||dots(text))?row.ms??850:undefined
      return {row,translation,original,text,ms,speaker:row.speaker,lang:translation?language:book.comic.language||'zh-CN',
        role:row.speaker||(description?'动作':silent?'无对白':kindLabel[row.kind])}
    })
  },[book,page,pos.chapter,pos.page,language])
  const index=Math.max(0,sequence.findIndex(s=>s.row.id===pos.cue))
  const {row,translation,original,text,lang,role,ms}=sequence[index]
  const panel=page.panels?.findIndex(p=>p.id===row.panelId)??-1
  const boxes=itemRegions(page,row)
  const previous:number[]=[]
  for(let i=index-1;i>=0&&previous.length<4;i--){
    if(!sequence[i].ms&&alreadyRead?.(sequence[i].row.id))previous.unshift(i)
  }
  useEffect(()=>{
    if(paused||voiceStep.current!==row.id)stop()
  },[paused,row.id,stop])
  useEffect(()=>stop(),[sequence,stop])
  function start(series=false,repeat=false){
    play(sequence,index,{series,repeat,onStep:i=>{
      const id=sequence[i].row.id
      voiceStep.current=id
      if(i!==index)seek(id)
    }})
  }
  return <aside className="guided-rail ink-rail" aria-label="原图逐句字幕">
    <div className="guided-summary">
      <span>{panel>=0?'第 '+(panel+1)+' 格 · ':''}{index+1} / {sequence.length}</span>
      {names&&!paused&&<RoleVoices names={names} notes={notes} compact stop={stop} lang={lang}
        visible={[sequence[index],...previous.map(i=>sequence[i])]}/>}
      <span>{!boxes.length?'仅字幕':row.regions||row.sceneId?'原字高亮':'画格高亮'}</span>
    </div>
    <div className="ink-current" key={row.id} aria-live="polite" tabIndex={0}>
      <strong dir="auto">{role}{ms&&row.speaker?' · 停顿':''}</strong>
      <p lang={lang} dir="auto">{text}</p>
      {translation&&<small dir="auto" lang={book.comic.language}>{original}</small>}
      {language&&!translation&&original&&!ms&&<small>本句暂无译文，显示原文。</small>}
      {error&&<small role="alert">{error}</small>}
      {!available&&<small>当前浏览器没有语音服务。</small>}
    </div>
    {previous.length>0&&<nav className="ink-history" aria-label="本页已读原句">
      <small>本页回看</small>
      {previous.map(i=>{
        const step=sequence[i]
        return <button key={step.row.id} onClick={()=>{stop();seek(step.row.id)}}>
          <span>{i+1}</span><bdi><strong>{step.role}</strong> {step.text}</bdi>
        </button>
      })}
    </nav>}
    {sequence.length>1&&<input className="ink-position" type="range" aria-label="文字稿进度" min={1} max={sequence.length}
      value={index+1} onChange={e=>{stop();seek(sequence[Number(e.target.value)-1].row.id)}}/>}
    {available&&<div className="ink-audio">
      {playing<0?<><button onClick={()=>start()}><Volume2 size={16}/>听本句</button>
        <button onClick={()=>start(false,true)}><Repeat1 size={16}/>复读</button>
        <button onClick={()=>start(true)}><Play size={16}/>连续朗读</button></>:
        <button onClick={stop}><Square size={16}/>停止朗读</button>}
    </div>}
  </aside>
}
