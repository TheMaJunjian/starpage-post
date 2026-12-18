import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, Play, RotateCcw, Search, Square, Volume2 } from 'lucide-react'
import { novelLanguages, type Work } from './novel.ts'
import { availableLanguages, languageName } from './editions.ts'
import { spotLabel, type Notebook, type Spot } from './notebook.ts'
import { comicIndex, comicPassages, quote, searchStory, storyText, type Passage } from './readingText.ts'
import { switchFocus } from './guided.ts'
import { hasRead } from './notebook.ts'
import { RoleVoices, useReaderVoice } from './RoleVoices.tsx'
import type { Notes } from './useNotebook.ts'
import { chapterLabel } from './library.ts'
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
function Matches({book,rows,go,term,reversed,order}:{book:Work;rows:Passage[];go:Props['go'];term:string;reversed:boolean;order:(v:boolean)=>void}){
  const size=40
  const count=Math.ceil(rows.length/size)
  const [page,set]=useState(0)
  const top=useRef<HTMLDivElement>(null)
  const first=Math.min(page,Math.max(count-1,0))*size
  const visible=reversed?rows.slice(Math.max(0,rows.length-first-size),rows.length-first).reverse():rows.slice(first,first+size)
  function jump(to:number){
    set(to)
    top.current?.scrollIntoView({block:'nearest'})
  }
  const controls=(position:string)=>count>1&&<nav aria-label={position+'分页'} className="nt-paging">
    <button disabled={!first} onClick={()=>jump(page-1)}>上一批</button>
    <label><select aria-label={position+'跳到第几批'} value={first/size} onChange={e=>jump(Number(e.target.value))}>
      {Array.from({length:count},(_,i)=><option key={i} value={i}>{i+1}</option>)}
    </select> / {count}</label>
    <button disabled={first+size>=rows.length} onClick={()=>jump(page+1)}>下一批</button>
  </nav>
  if(!rows.length)return <p role="status" className="nt-description">此范围未找到匹配文字。</p>
  return <>
    <div className="nt-total" ref={top}><span role="status">共 {rows.length} 条{count>1?' · '+(first+1)+'–'+(first+visible.length):''}</span>
      <button className="link" onClick={()=>{order(!reversed);set(0)}}>{reversed?'故事倒序':'故事正序'}</button>
    </div>
    {controls('结果顶部')}
    {visible.map((row,i)=><Hit key={i} row={row} book={book} term={term} go={go}/>)}
    {controls('结果底部')}
  </>
}

export function FindWords({book,notes,at,go,people=false}:Props&{people?:boolean}){
  const novel='novel'in book
  const chapters=(novel?book.novel:book.comic).chapters
  const [all,setAll]=useState(false)
  const [input,setInput]=useState('')
  const [term,setTerm]=useState('')
  const [name,choose]=useState('')
  const [chapter,select]=useState(-1)
  const [from,start]=useState('')
  const [to,end]=useState('')
  const [reverse,order]=useState(people)
  const [progress,setProgress]=useState('')
  const [lang,setLang]=useState(at.language||'')
  const [story,setStory]=useState<Awaited<ReturnType<typeof searchStory>>>()
  const task=useRef<AbortController|undefined>(undefined)
  const comic=useMemo(()=>novel||people?undefined:comicIndex(book,notes,all,term),[book,notes,novel,all,term,people])
  const names=useMemo(()=>novel?undefined:comicIndex(book,notes,all,'',true).names,[book,novel,notes,all])
  const word=term.toLocaleLowerCase()
  const inScope=(s:Spot)=>(chapter<0||s.chapter===chapter)&&(novel||((!from||s.page+1>=Number(from))&&(!to||s.page+1<=Number(to))))
  const hits=useMemo(()=>{
    if(novel)return story?.results??[]
    const rows=people?names?.get(name)??[]:comic?.results??[]
    return rows.filter(row=>inScope(row.at)&&(!name||name===row.speaker)&&(!people||row.text.toLocaleLowerCase().includes(word)))
  },[comic,story,novel,people,names,name,chapter,from,to,word])
  function reset(clear=true){
    task.current?.abort();setProgress('');setTerm('');setStory(undefined)
    if(clear)choose('')
  }
  useEffect(()=>()=>task.current?.abort(),[])
  async function run(){
    reset(false)
    const query=input.trim()
    setTerm(query)
    if(!query||!novel)return
    const abort=task.current=new AbortController()
    try{
      const found=await searchStory(book,notes,query,lang,all,abort.signal,(n,total)=>setProgress('正在查找 '+n+' / '+total+' 章'),chapter<0?undefined:chapter)
      if(!abort.signal.aborted)setStory(found)
    }finally{if(!abort.signal.aborted)setProgress('')}
  }
  const langs=novel?novelLanguages(book.novel):[]
  const filtered=chapter>=0||from||to||(!people&&name)
  const invalid=!!(from&&to&&Number(from)>Number(to))
  const show=people?!!name:!!term
  return <>
    <div className="nt-choices" role="group" aria-label="查找范围">
      <button aria-pressed={!all} onClick={()=>{reset();setAll(false)}}>只看已读</button>
      <button aria-pressed={all} onClick={()=>{reset();setAll(true)}}>全书 · 可能剧透</button>
    </div>
    <p className="nt-description">{all?(novel?'将按章读取所选版本，缺少译文用原文。可随时停止。':'包括未读位置，可能提前看到后文。'):'根据本机记录查找，跳过的位置不算已读。'}</p>
    {people&&(names?.size?<div className="nt-names">
      {[...names.keys()].map(who=><button key={who} className="secondary" aria-pressed={name===who}
        onClick={()=>choose(name===who?'':who)}>{who}</button>)}
    </div>:<p className="nt-empty">{!all?'已读位置还没有署名台词。':'作品没有标出说话人。可在书中搜索名字。'}</p>)}
    {langs.length>0&&<label className="nt-select">正文语言<select value={lang} onChange={e=>{reset();setLang(e.target.value)}}>
      <option value="">原文</option>{langs.map(code=><option key={code} value={code}>{languageName(code)}</option>)}
    </select></label>}
    {(!people||!!name)&&<>
      <form className="nt-query" onSubmit={e=>{e.preventDefault();void run().catch(()=>{})}}>
        <input aria-label="书内关键词" placeholder={novel?'输入一段原文':people?'在发言中搜索':'搜台词、招牌、译文…'} type="search" maxLength={80}
          value={input} onChange={e=>{setInput(e.target.value);if(!e.target.value)reset(false)}}/>
        {progress?<button key="stop" type="button" className="secondary" onClick={e=>{e.preventDefault();reset()}}>停止</button>:
          <button key="search" type="submit" className="primary" disabled={!input.trim()}><Search size={17}/>查找</button>}
      </form>
      <details className="nt-scope">
        <summary>{novel?'章节范围':people?'卷章及页码范围':'人物、卷章及页码范围'}{filtered?' · 已筛选':''}</summary>
        {!people&&!!names?.size&&<label>说话人<select value={name} onChange={e=>choose(e.target.value)}>
          <option value="">所有人物与文字</option>
          {[...names.keys()].map(who=><option key={who}>{who}</option>)}
        </select></label>}
        <label>限定卷章<select value={chapter} onChange={e=>{if(novel)reset();select(+e.target.value)}}>
          <option value={-1}>全部章节</option>
          {chapters.map((part,i)=><option key={i} value={i}>{novel?part.title:chapterLabel(part.title,i)}</option>)}
        </select></label>
        {!novel&&<label>章内页码<input type="number" min="1" max="20000" aria-label="起始页" placeholder="起始" value={from} onChange={e=>start(e.target.value)}/>
          至<input type="number" min="1" max="20000" aria-label="结束页" placeholder="结束" value={to} onChange={e=>end(e.target.value)}/></label>}
        {invalid&&<p role="alert">起始页不能晚于结束页。</p>}
        {filtered&&<button className="link" onClick={()=>{if(novel)reset();if(!people)choose('');select(-1);start('');end('')}}>清除筛选</button>}
      </details>
    </>}
    {people&&!name&&!!names?.size&&<p className="nt-description">点名字查看全部可见发言，按原稿署名归类。</p>}
    {!people&&comic&&!show&&<>
      <p className="nt-description">{comic.withText?'含文字或说明的页面 '+comic.withText+' / '+comic.total+'。':'整部作品只有图片，暂无可搜索的文字。'}不识别图片中的字。</p>
      {comic.missing.length>0&&<details className="nt-readback">
        <summary>哪些页没有文字索引（{comic.total-comic.withText} 页）</summary>
        <p className="nt-description">仅列页码，最多 100 处。点选会直接打开对应页面。</p>
        <div className="nt-names">{comic.missing.map(s=><button key={s.chapter+'/'+s.page}
          className="secondary" onClick={()=>go(s)}>{spotLabel(book,s)}</button>)}</div>
      </details>}
    </>}
    {progress&&<p role="status"><Spinner/> {progress}</p>}
    {!!story?.failed&&<p role="alert">有 {story.failed} 章无法读取，以下结果仅包含已检查的章节。</p>}
    {!progress&&show&&!invalid&&(!novel||!!story)&&<Matches key={JSON.stringify([term,name,chapter,from,to,lang,all])}
      book={book} rows={hits} go={go} term={term} reversed={reverse} order={order}/>}
  </>
}

export function ReadAloud({book,at,go,notes}:Omit<Props,'notes'>&{notes:Notes}){
  const novel='novel'in book
  const languages=novel?novelLanguages(book.novel):availableLanguages(book.comic).map(t=>t.code)
  const [lang,setLang]=useState(at.language||'')
  const [whole,setWhole]=useState(false)
  const [rows,setRows]=useState<Passage[]>([])
  const [error,setError]=useState('')
  const {available:speech,playing,stop,play,error:voiceError,names}=useReaderVoice(book,notes)
  const [speed,setSpeed]=useState(1)
  const [repeat,setRepeat]=useState(false)
  const [limit,setLimit]=useState(40)
  const page=novel?undefined:book.comic.chapters[at.chapter].pages[at.page]
  const guided=!!page&&at.focus!==undefined&&at.focus!=='page'
  const sentence=page?.transcript?switchFocus(page,at,'transcript'):undefined
  const pageOnly=guided&&page.text&&!page.dialogue&&!page.transcript
  const entirePage=!!page&&hasRead(notes.data,book,{chapter:at.chapter,page:at.page,focus:'page'})
  const part=novel?book.novel.chapters[at.chapter]:undefined
  const langCode=(novel&&!part?.translations?.[lang]?'':lang)||(novel?book.novel.language:book.comic.language)||'zh-CN'
  // Paragraph numbers only identify a place in a specific text file.
  const changedText=novel&&part?.translations?.[lang]?.src!==part?.translations?.[at.language||'']?.src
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
  },[book,lang,whole,stop,changedText])
  function speak(index:number,series=false){
    setError('')
    play(rows,index,{series,repeat,lang:langCode,rate:speed,onStep:i=>setLimit(n=>Math.max(n,i+1))})
  }
  return <>
    {pageOnly&&<p className="nt-description">这页只有整页正文，未标明各格的台词。{entirePage?'本页已纳入已读搜索。':'逐格看完本页后，整页正文会自动纳入已读搜索。'}</p>}
    {sentence&&<button className="link" onClick={()=>go({...sentence,language:lang,images:false})}>在原图上逐句跟听</button>}
    <p className="nt-description">{novel?'按段朗读，可随时回到选中的段落。':'按现有画面说明和文字朗读。未标注的动作、人物可能缺失。'}{!speech?'当前浏览器不支持语音，可阅读下方文字。':'使用设备提供的语音，部分语音需要联网。'}</p>
    {languages.length>0&&<div className="nt-choices" aria-label="听读语言">
      {['',...languages].map(code=><button key={code} aria-pressed={lang===code} onClick={()=>setLang(code)}>{code?languageName(code):'原文'}</button>)}</div>}
    {novel&&lang&&!part?.translations?.[lang]&&<p>本章暂无译文，使用原文。</p>}
    {changedText&&<p className="nt-description">不同版本的分段可能不同，切换语种后从章首列出，点句子即可听读。</p>}
    {!changedText&&(guided||novel||at.cue)&&<label className="nt-check"><input type="checkbox" checked={whole} onChange={e=>setWhole(e.target.checked)}/>
      {novel?'从章首开始':'展开整页口述（含后续对白）'}</label>}
    {names&&rows.length>0&&<RoleVoices names={names} notes={notes} lang={langCode} visible={rows.slice(0,limit)} stop={stop} speed={speed}/>}
    {speech&&rows.length>0&&<div className="nt-speech">
      {playing>=0?<button className="primary" onClick={stop}><Square size={15}/>停止朗读</button>:
        <button className="primary" onClick={()=>speak(0,true)}><Play size={15}/>连续朗读</button>}
      <select aria-label="语速" value={speed} onChange={e=>{stop();setSpeed(+e.target.value)}}>
        {[0.7,0.85,1,1.2,1.5,2].map(s=><option key={s} value={s}>{s} ×</option>)}</select>
      <button className="link" aria-pressed={repeat} onClick={()=>{stop();setRepeat(!repeat)}}><RotateCcw size={15}/>{repeat?'复读中':'单句复读'}</button>
    </div>}
    {(error||voiceError)&&<p role="alert">{error||voiceError}</p>}
    {!error&&!rows.length&&<p className="nt-empty">此处没有可听读的{lang?'译文':'文字'}。{guided?'可以展开整页口述。':''}</p>}
    {rows.slice(0,limit).map((row,i)=><div className="nt-sentence" key={i} aria-current={playing===i?'true':undefined}>
      <button disabled={!speech} onClick={()=>speak(i)} lang={langCode}>
        {speech&&<Volume2 size={16}/>}<span><small>{row.ms?'停顿':row.speaker||row.kind||'第 '+((row.at.paragraph||0)+1)+' 段'}</small>{row.text}
          {row.original&&'comic'in book&&<small lang={book.comic.language} dir="auto">{row.original}</small>}</span>
      </button>
      <button aria-label={'定位第 '+(i+1)+' 条'} onClick={()=>go(row.at)}><ArrowUpRight size={17}/></button>
    </div>)}
    {limit<rows.length&&<button className="link" onClick={()=>setLimit(n=>n+40)}>显示更多段落</button>}
  </>
}
