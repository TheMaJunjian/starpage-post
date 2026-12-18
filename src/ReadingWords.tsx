import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, Play, RotateCcw, Search, Square, Volume2 } from 'lucide-react'
import { novelLanguages, type Work } from './novel.ts'
import { availableLanguages, languageName } from './editions.ts'
import { spotLabel, type Notebook, type Spot } from './notebook.ts'
import { comicIndex, comicPassages, quote, searchStory, storyText, type Passage } from './readingText.ts'
import { Spinner } from './ui.tsx'

type Props={book:Work; at:Spot; notes:Notebook; go:(s:Spot)=>void}
function Hit({book,row,go,term=''}:{book:Work;row:Passage;go:Props['go'];term?:string}){
  const excerpt=quote(row.text,term,110)
  const i=term?excerpt.toLocaleLowerCase().indexOf(term.toLocaleLowerCase()):-1
  return <button className="nt-hit" onClick={()=>go(row.at)}>
    <span><small>{spotLabel(book,row.at)}{row.language?' · '+languageName(row.language):''} {row.speaker||row.kind}</small>
      {i<0?excerpt:<>{excerpt.slice(0,i)}<mark>{excerpt.slice(i,i+term.length)}</mark>{excerpt.slice(i+term.length)}</>}</span>
    <ArrowUpRight size={16}/>
  </button>
}
export function FindWords({book,notes,at,go,people=false}:Props&{people?:boolean}){
  const novel='novel'in book
  const [all,setAll]=useState(false)
  const [input,setInput]=useState('')
  const [term,setTerm]=useState('')
  const [name,choose]=useState('')
  const [progress,setProgress]=useState('')
  const [lang,setLang]=useState(at.language||'')
  const [story,setStory]=useState<Awaited<ReturnType<typeof searchStory>>>()
  const task=useRef<AbortController|undefined>(undefined)
  const comic=useMemo(()=>novel?null:comicIndex(book,notes,all,term,people),[book,notes,novel,all,term,people])
  const hits=story?.results||comic?.results||[]
  function reset(){
    task.current?.abort();setProgress('');setTerm('');setStory(undefined);choose('')
  }
  useEffect(()=>()=>task.current?.abort(),[])
  async function run(){
    reset()
    const word=input.trim()
    if(!word)return
    setTerm(word)
    if(!novel)return
    const abort=task.current=new AbortController()
    try{
      const found=await searchStory(book,notes,word,lang,all,abort.signal,(n,total)=>setProgress('正在查找 '+n+' / '+total+' 章'))
      if(!abort.signal.aborted)setStory(found)
    }finally{if(!abort.signal.aborted)setProgress('')}
  }
  const langs=novel?novelLanguages(book.novel):[]
  const group=comic?.names.get(name)
  return <>
    <div className="nt-choices" role="group" aria-label="查找范围">
      <button aria-pressed={!all} onClick={()=>{reset();setAll(false)}}>只看已读</button>
      <button aria-pressed={all} onClick={()=>{reset();setAll(true)}}>全书 · 可能剧透</button>
    </div>
    <p className="nt-description">{all?(novel?'将按章读取所选版本，缺少译文用原文。可随时停止。':'包括未读位置，可能提前看到后文。'):'根据本机记录查找，跳过的位置不算已读。'}</p>
    {people&&comic?<>{comic.names.size>0?<><div className="nt-names">
      {[...comic.names].map(([who])=><button key={who} className="secondary" aria-pressed={name===who}
        onClick={()=>choose(name===who?'':who)}>{who}</button>)}</div>
      {group?<><h3>{name} · 按书中顺序倒排</h3>{[...group].reverse().map((row,i)=><Hit key={i} row={row} book={book} go={go}/>)}</>:
        <p>点名字查看最近的发言，最多列出 150 句。只按原稿署名归类。</p>}</>:
      <p className="nt-empty">{!all?'已读位置还没有署名台词。':'作品没有标出说话人。可在书中搜索名字。'}</p>}</>:<>
      {langs.length>0&&<label className="nt-select">正文语言<select value={lang} onChange={e=>{reset();setLang(e.target.value)}}>
        <option value="">原文</option>{langs.map(code=><option key={code} value={code}>{languageName(code)}</option>)}
      </select></label>}
      <form className="nt-query" onSubmit={e=>{e.preventDefault();void run().catch(()=>{})}}>
        <input aria-label="书内关键词" placeholder={novel?'输入一段原文':'搜台词、招牌、译文…'} type="search" maxLength={80}
          value={input} onChange={e=>setInput(e.target.value)}/>
        {progress?<button key="stop" type="button" className="secondary" onClick={e=>{e.preventDefault();reset()}}>停止</button>:
          <button key="search" type="submit" className="primary" disabled={!input.trim()}><Search size={17}/>查找</button>}
      </form>
      {comic&&<p className="nt-description">{comic.withText?'含文字或说明的页面 '+comic.withText+' / '+comic.total+'。':'整部作品只有图片，暂无可搜索的文字。'}不识别图片中的字。</p>}
      {comic&&comic.missing.length>0&&<details className="nt-readback">
        <summary>哪些页没有文字索引（{comic.total-comic.withText} 页）</summary>
        <p className="nt-description">仅列页码，最多 100 处。点选会直接打开对应页面。</p>
        <div className="nt-names">{comic.missing.map(s=><button key={s.chapter+'/'+s.page}
          className="secondary" onClick={()=>go(s)}>{spotLabel(book,s)}</button>)}</div>
      </details>}
      <div role="status">{progress?<p><Spinner/> {progress}</p>:term&&<p className="nt-description">
        {hits.length?'找到 '+hits.length+' 处':'此范围未找到匹配文字。'}{(story?.truncated||comic?.truncated)&&'仅显示前 120 处，请缩小范围。'}
        {!!story?.failed&&' 有 '+story.failed+' 章无法读取。'}</p>}</div>
      {!progress&&hits.map((row,i)=><Hit key={i} row={row} book={book} term={term} go={go}/>)}
    </>}
  </>
}

export function ReadAloud({book,at,go}:Omit<Props,'notes'>){
  const novel='novel'in book
  const languages=novel?novelLanguages(book.novel):availableLanguages(book.comic).map(t=>t.code)
  const [lang,setLang]=useState(at.language||'')
  const [whole,setWhole]=useState(false)
  const [rows,setRows]=useState<Passage[]>([])
  const [error,setError]=useState('')
  const [playing,setPlaying]=useState(-1)
  const [speed,setSpeed]=useState(1)
  const [repeat,setRepeat]=useState(false)
  const [limit,setLimit]=useState(40)
  const reading=useRef(0)
  const speech=typeof window.speechSynthesis!=='undefined'&&typeof SpeechSynthesisUtterance!=='undefined'
  const guided=!novel&&!!book.comic.chapters[at.chapter].pages[at.page].dialogue&&at.focus!=='page'
  const part=novel?book.novel.chapters[at.chapter]:undefined
  const langCode=(novel&&!part?.translations?.[lang]?'':lang)||(novel?book.novel.language:book.comic.language)||'zh-CN'
  // Paragraph numbers only identify a place in a specific text file.
  const changedText=novel&&part?.translations?.[lang]?.src!==part?.translations?.[at.language||'']?.src
  function stop(){
    if(reading.current){reading.current++;if(speech)window.speechSynthesis.cancel()}
    setPlaying(-1)
  }
  const current=useRef(at)
  useEffect(()=>{
    const signal=new AbortController()
    const s=current.current
    setRows([]);setError('');setLimit(40)
    if('novel'in book)storyText(book,s.chapter,lang,signal.signal).then(text=>{
      if(signal.signal.aborted)return
      const start=whole||changedText?0:s.paragraph||0
      setRows(text.slice(start).map((t,i):Passage=>({text:t,language:lang,at:{...s,language:lang,paragraph:start+i,offset:0}})).filter(r=>r.text))
    }).catch(()=>{if(!signal.signal.aborted)setError('正文暂时无法读取，请返回重试。')})
    else setRows(comicPassages(book,s,lang,whole))
    return ()=>{signal.abort();stop()}
  },[book,lang,whole,speech,changedText])
  function speak(index:number,series=false){
    stop()
    if(!speech)return
    const id=++reading.current
    const say=(i:number,remaining?:string)=>{
      if(reading.current!==id)return
      if(!rows[i]){setPlaying(-1);return}
      setPlaying(i)
      setLimit(n=>Math.max(n,i+1))
      const row=rows[i]
      const text=remaining??((series&&row.speaker?row.speaker+'，':'')+row.text)
      const chunk=text.match(/^[\s\S]{1,160}(?:[。！？.!?，,；]|\s|$)/u)?.[0]||Array.from(text).slice(0,140).join('')
      const u=new SpeechSynthesisUtterance(chunk)
      u.lang=langCode;u.rate=speed
      u.onend=()=>{
        if(reading.current!==id)return
        if(chunk.length<text.length)say(i,text.slice(chunk.length))
        else if(series)say(i+1)
        else if(repeat)say(i)
        else setPlaying(-1)
      }
      u.onerror=()=>{if(id===reading.current){setPlaying(-1);setError('语音播放失败，请检查设备是否支持当前语言。')}}
      window.speechSynthesis.speak(u)
    }
    setError('')
    say(index)
  }
  return <>
    <p className="nt-description">{novel?'按段朗读，可随时回到选中的段落。':'按现有画面说明和文字朗读。未标注的动作、人物可能缺失。'}{!speech?'当前浏览器不支持语音，可阅读下方文字。':'使用设备提供的语音，部分语音需要联网。'}</p>
    {languages.length>0&&<div className="nt-choices" aria-label="听读语言">
      {['',...languages].map(code=><button key={code} aria-pressed={lang===code} onClick={()=>setLang(code)}>{code?languageName(code):'原文'}</button>)}</div>}
    {novel&&lang&&!part?.translations?.[lang]&&<p>本章暂无译文，使用原文。</p>}
    {changedText&&<p className="nt-description">不同版本的分段可能不同，切换语种后从章首列出，点句子即可听读。</p>}
    {!changedText&&(guided||novel||at.cue)&&<label className="nt-check"><input type="checkbox" checked={whole} onChange={e=>setWhole(e.target.checked)}/>
      {novel?'从章首开始':'展开整页口述（含后续对白）'}</label>}
    {speech&&rows.length>0&&<div className="nt-speech">
      {playing>=0?<button className="primary" onClick={stop}><Square size={15}/>停止朗读</button>:
        <button className="primary" onClick={()=>speak(0,true)}><Play size={15}/>连续朗读</button>}
      <select aria-label="语速" value={speed} onChange={e=>{stop();setSpeed(+e.target.value)}}>
        {[0.7,0.85,1,1.2,1.5,2].map(s=><option key={s} value={s}>{s} ×</option>)}</select>
      <button className="link" aria-pressed={repeat} onClick={()=>{stop();setRepeat(!repeat)}}><RotateCcw size={15}/>{repeat?'复读中':'单句复读'}</button>
    </div>}
    {error&&<p role="alert">{error}</p>}
    {!error&&!rows.length&&<p className="nt-empty">此处没有可听读的{lang?'译文':'文字'}。{guided?'可以展开整页口述。':''}</p>}
    {rows.slice(0,limit).map((row,i)=><div className="nt-sentence" key={i} aria-current={playing===i?'true':undefined}>
      <button disabled={!speech} onClick={()=>speak(i)} lang={langCode}>
        {speech&&<Volume2 size={16}/>}<span><small>{row.speaker||row.kind||'第 '+((row.at.paragraph||0)+1)+' 段'}</small>{row.text}
          {row.original&&'comic'in book&&<small lang={book.comic.language} dir="auto">{row.original}</small>}</span>
      </button>
      <button aria-label={'定位第 '+(i+1)+' 条'} onClick={()=>go(row.at)}><ArrowUpRight size={17}/></button>
    </div>)}
    {limit<rows.length&&<button className="link" onClick={()=>setLimit(n=>n+40)}>显示更多段落</button>}
  </>
}
