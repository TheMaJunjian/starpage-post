import { useCallback, useEffect, useRef, useState } from 'react'
import { dots } from './transcript.ts'
import type { Delivery } from './voiceRoles.ts'

export type Spoken={text:string; speaker?:string; ms?:number; lang?:string}
type Settings={series?:boolean; repeat?:boolean; rate?:number; lang?:string; onStep?:(index:number)=>void
  cast?:(lang:string,speaker?:string)=>Delivery|undefined}

// A playback belongs to one visible reader. Invalidate the playback before
// cancelling it because some speech engines synchronously fire an error.
export function useVoice(){
  const available=typeof window.speechSynthesis!=='undefined'&&typeof SpeechSynthesisUtterance!=='undefined'
  const [playing,status]=useState(-1)
  const [error,fail]=useState('')
  const active=useRef<{timer?:number;voice?:SpeechSynthesisUtterance}|undefined>(undefined)
  const cancel=useCallback(()=>{
    const current=active.current
    active.current=undefined
    if(current){
      window.clearTimeout(current.timer)
      if(current.voice)window.speechSynthesis.cancel()
    }
  },[])
  const stop=useCallback(()=>{cancel();status(-1)},[cancel])
  useEffect(()=>cancel,[cancel])
  useEffect(()=>{
    window.addEventListener('starpage:dub',stop)
    return ()=>window.removeEventListener('starpage:dub',stop)
  },[stop])
  function play(rows:Spoken[],index:number,options:Settings={}){
    stop();fail('')
    if(!available||!rows[index])return
    window.dispatchEvent(new Event('starpage:speech'))
    const task:NonNullable<typeof active.current>={}
    active.current=task
    function error(){
      if(active.current!==task)return
      active.current=undefined;status(-1)
      fail('语音播放失败，请检查设备是否支持当前语言。')
    }
    function say(i:number,remaining?:string){
      if(active.current!==task)return
      const row=rows[i]
      if(!row){active.current=undefined;status(-1);return}
      if(remaining===undefined){status(i);options.onStep?.(i)}
      const next=()=>{
        if(active.current!==task)return
        task.voice=undefined
        if(options.series)say(i+1)
        else if(options.repeat)say(i)
        else {active.current=undefined;status(-1)}
      }
      if(row.ms||dots(row.text)){
        task.timer=window.setTimeout(next,row.ms??800)
        return
      }
      const lang=row.lang||options.lang||'zh-CN'
      const part=options.cast?.(lang,row.speaker)
      const announce=options.series&&row.speaker&&part?.announce!==false
      const text=remaining??((announce?row.speaker+'，':'')+row.text)
      const chunk=text.match(/^[\s\S]{1,160}(?:[。！？.!?，,；]|\s|$)/u)?.[0]||Array.from(text).slice(0,140).join('')
      try{
        const voice=task.voice=new SpeechSynthesisUtterance(chunk)
        voice.lang=part?.voice?.lang||lang
        if(part?.voice)voice.voice=part.voice
        if(part)voice.pitch=part.pitch
        voice.rate=options.rate??1
        voice.onend=()=>{
          if(task.voice!==voice)return
          if(chunk.length<text.length)say(i,text.slice(chunk.length))
          else next()
        }
        voice.onerror=()=>{if(task.voice===voice)error()}
        window.speechSynthesis.speak(voice)
      }catch{error()}
    }
    say(index)
  }
  return {available,playing,play,stop,error}
}
