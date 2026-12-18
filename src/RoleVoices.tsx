import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AudioLines, ChevronRight, Square, Volume2 } from 'lucide-react'
import type { Work } from './novel.ts'
import type { Notes } from './useNotebook.ts'
import type { VoicePrefs } from './notebook.ts'
import { languageName } from './editions.ts'
import { dots } from './transcript.ts'
import { useVoice, type Spoken } from './useVoice.ts'
import { castOf, defaultVoices, languageKey, planVoices, roleId, voiceId } from './voiceRoles.ts'
import { Modal } from './ui.tsx'
import './roles.css'

function inventory():SpeechSynthesisVoice[]{
  try{return window.speechSynthesis.getVoices?.()??[]}catch{return []}
}

// Prompt asynchronous voice discovery without playing audio. Take a new
// snapshot on each click, then keep it stable until the user stops playback.
export function useReaderVoice(book:Work,notes:Notes){
  const player=useVoice()
  const names='comic'in book?castOf(book.comic):undefined
  const hasCast=!!names?.length&&player.available
  useEffect(()=>{if(hasCast)inventory()},[hasCast])
  function play(...[rows,index,options]:Parameters<typeof player.play>){
    if(!names?.length)return player.play(rows,index,options)
    const voices=inventory()
    const prefs=notes.data.voices
    const plans=new Map<string,ReturnType<typeof planVoices>>()
    player.play(rows,index,{...options,cast:(lang,speaker)=>{
      const key=languageKey(lang)
      if(!plans.has(key))plans.set(key,planVoices(names,key,voices,prefs?.[key]))
      return plans.get(key)!.delivery(speaker)
    }})
  }
  return {...player,play,names:hasCast?names:undefined}
}

type Props={notes:Notes; names:string[]; lang:string; visible:Spoken[]; speed?:number; compact?:boolean}
export function RoleVoices(props:Props&{stop:()=>void}){
  const [open,setOpen]=useState(false)
  const enabled=props.notes.data.voices?.[languageKey(props.lang)]?.enabled!==false
  return <>
    <button className="voice-open" aria-label="分角色朗读" aria-haspopup="dialog"
      onClick={()=>{props.stop();setOpen(true)}}>
      <AudioLines size={16}/>{props.compact?'分角色':'分角色朗读'}
      {!props.compact&&<><span>{enabled?'已开启':'已关闭'}</span><ChevronRight size={16}/></>}
    </button>
    {open&&createPortal(<VoiceDialog {...props} close={()=>setOpen(false)}/>,document.body)}
  </>
}
const label=(v:SpeechSynthesisVoice)=>v.name+' · '+v.lang+(v.localService?'':' · 联网')
const shortName=(v:SpeechSynthesisVoice)=>v.name.replace(/^Microsoft (.+?) - .+$/,'$1')

function VoiceDialog({names,notes,lang,visible,speed,close}:Props&{close:()=>void}){
  const [voices,refresh]=useState(inventory)
  const {play,stop,playing,error}=useVoice()
  useEffect(()=>{
    const update=()=>refresh(inventory())
    const speech=window.speechSynthesis
    speech.addEventListener?.('voiceschanged',update)
    update()
    return ()=>speech.removeEventListener?.('voiceschanged',update)
  },[])
  const key=languageKey(lang)
  const prefs=notes.data.voices?.[key]??defaultVoices
  const {pool,toneCount,hasRemote,delivery}=planVoices(names,key,voices,prefs)
  const lines=visible.filter(r=>!r.ms&&!dots(r.text)&&languageKey(r.lang||lang)===key)
  const roles=[...new Set(lines.map(r=>r.speaker).filter((s):s is string=>!!s)),'']
  const previews=roles.map(speaker=>({speaker,lang,text:(lines.find(r=>(r.speaker||'')===speaker)??lines[0])?.text||''}))
  function change(part:Partial<VoicePrefs>){
    stop()
    notes.save(d=>{d.voices={...d.voices,[key]:{...prefs,...part}}})
  }
  function pick(id:string,value:string){
    const picks={...prefs.picks}
    if(value)picks[id]=Number(value)
    else delete picks[id]
    change({picks})
  }
  return <Modal title="分角色朗读" close={close} variant="voice-dialog">
    <label className="voice-toggle"><input type="checkbox" checked={prefs.enabled} onChange={e=>change({enabled:e.target.checked})}/>
      按角色分配音色<span>{languageName(lang)}</span></label>
    {prefs.enabled?<><p className="voice-status" role="status">
      {toneCount>1?'可用 '+toneCount+' 种音色。同一角色在全书使用同一音色。':
        (pool.length?'只有一种可选音色。':'未找到可选音色，使用系统默认语音，可能联网。')+'会尝试微调音高，部分设备听不出差别。'}
    </p>
    {(hasRemote||prefs.online)&&<label className="voice-toggle"><input type="checkbox" checked={prefs.online} onChange={e=>change({online:e.target.checked})}/>
      加入联网音色</label>}
    {prefs.online&&<p>浏览器可能将播放的文字发给语音服务商。</p>}
    <label className="voice-names">连续朗读时报名字
      <select value={prefs.names} onChange={e=>change({names:e.target.value as VoicePrefs['names']})}>
        <option value="auto">音色不足时</option><option value="always">总是</option><option value="never">从不</option>
      </select>
    </label>
    <p>只列出当前可听读的角色。动作、画内字和未署名的文字跟随旁白。</p>
    <div className="voice-roles">
      {roles.map((speaker,i)=>{
        const name=speaker||'旁白'
        const id=roleId(speaker)
        const choice=prefs.picks[id]
        const selected=pool.some(v=>voiceId(v)===choice)
        const v=delivery(speaker).voice
        const listening=playing===i
        return <div className="voice-row" key={speaker}>
          <label><bdi>{name}</bdi>{v&&!v.localService&&<small className="voice-remote">联网</small>}
            <select aria-label={name+'的音色'} title={v&&label(v)} disabled={!pool.length&&choice===undefined} value={selected?choice:''} onChange={e=>pick(id,e.target.value)}>
              <option value="">{selected?'自动分配':'自动 · '+(v?shortName(v):'系统默认')}</option>
              {pool.map(v=><option key={voiceId(v)} value={voiceId(v)}>{label(v)}</option>)}
            </select>
          </label>
          <button className="secondary" aria-label={listening?'停止试听':'试听'+name} disabled={!previews[i].text}
            onClick={()=>listening?stop():play(previews,i,{cast:(_,s)=>delivery(s),rate:speed})}>
            {listening?<Square size={15}/>:<Volume2 size={15}/>}{listening?'停止':'试听'}
          </button>
          {choice!==undefined&&!selected&&<small>已选音色暂不可用，已自动替代。<button className="link" onClick={()=>pick(id,'')}>取消指定</button></small>}
        </div>
      })}
    </div>
    {error&&<p role="alert">{error}</p>}
    </>:<p>使用系统默认声音。连续朗读时会读出署名。</p>}
    <p>{!notes.persistent||notes.unavailable?'设置仅在本次打开时有效。':'此书的音色设置按语言保存在当前浏览器。'}</p>
    <div className="voice-footer"><button className="link" onClick={()=>change(defaultVoices)}>恢复此语言默认设置</button>
      <button className="primary" onClick={close}>完成</button></div>
  </Modal>
}
