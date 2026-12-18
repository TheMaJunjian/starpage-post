import {useCallback,useEffect,useRef,useState} from 'react'
import { Download, Mic, Square, Trash2, Upload } from 'lucide-react'
import {downloadBlob} from './library.ts'
import {verifiedAudio} from './personalLibrary.ts'
import {maxClip} from './audioFiles.ts'

function useFileUrl(blob?:Blob){
  const [url,set]=useState('')
  useEffect(()=>{
    if(!blob){set('');return}
    const src=URL.createObjectURL(blob)
    set(src)
    return ()=>URL.revokeObjectURL(src)
  },[blob])
  return url
}

export function TrialRecorder({original,saved,load,save,dirty}:{
  original?:string;saved?:string;load:()=>Promise<Blob|undefined>;save:(file?:Blob)=>Promise<void>;dirty:(v:boolean)=>void
}){
  const [state,setState]=useState<'idle'|'asking'|'recording'|'encoding'|'saving'>('idle')
  const [draft,setDraft]=useState<Blob>()
  const [existing,setExisting]=useState<Blob>()
  const [error,fail]=useState('')
  const [notice,info]=useState('')
  const [duration,time]=useState(0)
  const [decoding,ready]=useState<'pending'|'supported'|'unsupported'>('pending')
  const [confirm,ask]=useState(false)
  const [listenAuthor,listen]=useState(false)
  const current=useRef<{cancel:()=>void;finish:()=>void}|null>(null)
  const ref=useRef<HTMLDivElement>(null)
  const input=useRef<HTMLInputElement>(null)
  const url=useFileUrl(draft||existing)
  const canRecord=!!navigator.mediaDevices?.getUserMedia&&typeof MediaRecorder!=='undefined'
  const busy=state!=='idle'
  useEffect(()=>{dirty(!!draft||busy)},[draft,busy,dirty])
  useEffect(()=>{
    let alive=true
    if(saved)load().then(blob=>{if(alive)setExisting(blob)}).catch(()=>{if(alive)fail('暂时不能读出本机配音。')})
    return ()=>{alive=false}
  },[saved])
  const stop=useCallback(()=>current.current?.finish(),[])
  useEffect(()=>{
    const hide=()=>{if(document.hidden)stop()}
    document.addEventListener('visibilitychange',hide)
    window.addEventListener('pagehide',stop)
    return ()=>{
      current.current?.cancel()
      current.current=null
      document.removeEventListener('visibilitychange',hide)
      window.removeEventListener('pagehide',stop)
    }
  },[stop])
  function quiet(skip?:HTMLAudioElement){
    ref.current?.querySelectorAll('audio').forEach(a=>{if(skip!==a)a.pause()})
  }
  async function useFile(file:Blob){
    setState('encoding');quiet();fail('');info('')
    try{
      const audio=await verifiedAudio(file)
      ready('pending');setDraft(audio);ask(false)
    }catch(e){fail(e instanceof Error?e.message:'读取音频失败。')}
    finally{setState('idle')}
  }
  async function record(){
    if(current.current||busy)return
    quiet();info('');fail('');ask(false);time(0);setState('asking')
    let recorder:MediaRecorder|undefined,stream:MediaStream|undefined,tick=0
    const chunks:Blob[]=[]
    let bytes=0
    const release=()=>{
      window.clearInterval(tick)
      stream?.getTracks().forEach(t=>t.stop())
    }
    const job={
      cancel(){
        current.current=null
        if(recorder&&recorder.state!=='inactive')recorder.stop()
        release()
      },
      finish(){
        if(!recorder){job.cancel();setState('idle');return}
        if(recorder.state!=='inactive'){setState('encoding');recorder.stop()}
        release()
      },
    }
    current.current=job
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:true})
      if(current.current!==job||document.hidden){release();return}
      recorder=new MediaRecorder(stream)
      recorder.ondataavailable=e=>{
        bytes+=e.data.size
        if(e.data.size&&bytes<=maxClip)chunks.push(e.data)
        if(current.current===job&&bytes>maxClip)stop()
      }
      recorder.onerror=()=>{
        if(current.current!==job)return
        job.cancel();setState('idle');fail('录音中断。请重新录制或导入音频。')
      }
      recorder.onstop=()=>{
        release()
        if(current.current!==job)return
        current.current=null
        if(bytes>maxClip){fail('录音超过 12 MiB，请缩短后重录。');setState('idle');return}
        void useFile(new Blob(chunks,{type:recorder!.mimeType}))
      }
      recorder.start(500)
      const start=Date.now()
      setState('recording')
      tick=window.setInterval(()=>{
        const elapsed=Math.floor((Date.now()-start)/1000)
        time(elapsed)
        if(elapsed>=90)stop()
      },250)
    }catch{
      release()
      if(current.current!==job)return
      current.current=null;setState('idle')
      fail('无法使用麦克风。请检查浏览器权限，或导入已有音频。')
    }
  }
  async function commit(blob?:Blob){
    setState('saving');quiet();info('');fail('')
    try{
      await save(blob)
      setExisting(blob);setDraft(undefined);ask(false)
      info(blob?'已保存个人配音。':'个人配音已移除。')
    }catch(e){fail(e instanceof Error?e.message:'未能保存。')}
    finally{setState('idle')}
  }
  function download(){
    const b=draft||existing
    if(!b)return
    const ext=({'audio/mpeg':'mp3','audio/mp4':'m4a'} as Record<string,string>)[b.type]||b.type.split('/')[1]
    downloadBlob(b,'starpage-take.'+ext)
  }
  return <div className="trial" ref={ref}>
    <div className="studio-title"><h3>我来配音</h3>
      {original&&<button className="link" disabled={busy} onClick={()=>listen(!listenAuthor)}>{listenAuthor?'收起原版':'试听原版'}</button>}
    </div>
    {listenAuthor&&original&&!busy&&<audio aria-label="作者配音" src={original} controls preload="metadata" onPlay={e=>quiet(e.currentTarget)}/>}
    <p>录音最长 90 秒，单段最多 12 MiB。保存在本机，可先试听。</p>
    <input hidden ref={input} aria-label="选择配音文件" type="file" accept="audio/*,.wav,.mp3,.m4a,.ogg,.opus,.webm" onChange={e=>{
      const file=e.currentTarget.files?.[0]
      e.currentTarget.value=''
      if(file)void useFile(file)
    }}/>
    <div className="studio-buttons">
      {state==='asking'||state==='recording'?<button className="ink-button rec" onClick={stop}><Square size={15}/>{state==='asking'?'取消请求':'停止录音 · '+duration+' 秒'}</button>:
        canRecord&&<button className="secondary" disabled={busy} onClick={record}><Mic size={16}/>{draft?'重录':'开始录音'}</button>}
      <button className="secondary" disabled={busy} onClick={()=>input.current?.click()}><Upload size={15}/>导入音频</button>
    </div>
    {!canRecord&&<p>此浏览器未提供录音功能，仍可导入已有配音。</p>}
    {url&&!busy&&<>
      <p>{draft?'待保存 · 试听后确认':saved}</p>
      <audio key={url} aria-label="个人配音试听" src={url} controls preload="metadata"
        onPlay={e=>quiet(e.currentTarget)} onLoadedMetadata={()=>ready('supported')}
        onError={()=>ready('unsupported')}/>
      {decoding==='unsupported'&&<p role="alert">当前浏览器无法试听这份音频。请核对文件或换浏览器，仍可保存后导出到其他设备。</p>}
      <div className="studio-buttons">
        {draft&&<button className="ink-button" disabled={decoding==='pending'} onClick={()=>commit(draft)}>{decoding==='unsupported'?(saved?'仍替换配音':'仍保存配音'):saved?'替换个人配音':'保存配音'}</button>}
        <button className="link" onClick={download}><Download size={15}/>下载音频</button>
        {draft?<button className="link" onClick={()=>{setDraft(undefined);ready('pending');fail('')}}>放弃试音</button>:
          saved&&<button className="link" onClick={()=>confirm?commit():ask(true)}><Trash2 size={15}/>{confirm?'确认删除配音':'删除配音'}</button>}
      </div>
    </>}
    {notice&&<p role="status">{notice}</p>}
    {error&&<p role="alert">{error}</p>}
  </div>
}
