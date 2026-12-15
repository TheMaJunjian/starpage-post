import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowUp, BookOpen, Bookmark, Check, ChevronLeft, ChevronRight, ExternalLink, Languages, List, Minus, Plus, Search, Share2, SlidersHorizontal } from 'lucide-react'
import { isObject, message, type Progress } from './model.ts'
import { blocksOf, novelLanguages, type Block, type NovelBook, type Place } from './novel.ts'
import { novelLink, sourcePage } from './sources.ts'
import { languageName } from './editions.ts'
import { readSaved, writeSaved } from './library.ts'
import { SupportPanel } from './SupportPanel.tsx'
import { IconButton, Modal, Share, Spinner } from './ui.tsx'
import './novel.css'

const papers={star:'星纸',white:'月白',night:'夜读'}
const fonts={serif:'宋体',sans:'黑体'}
const spacing=[1.65,1.95,2.3]
type Prefs={size:number; spacing:number; font:keyof typeof fonts; paper:keyof typeof papers; wide:boolean}
function preferences(dark:boolean):Prefs {
  const data=readSaved('novel')
  const v=isObject(data)?data:{}
  return {
    size:typeof v.size==='number'?Math.min(32,Math.max(14,v.size)):19,
    spacing:typeof v.spacing==='number' && spacing.includes(v.spacing) ? v.spacing:spacing[1],
    font:v.font==='sans'?'sans':'serif',wide:v.wide===true,
    paper:v.paper==='white'||v.paper==='night'||v.paper==='star'?v.paper:dark?'night':'star',
  }
}
type Panel='toc'|'settings'|'share'|'languages'
type Props={
  book:NovelBook
  initial:Place
  dark:boolean
  saved:boolean
  favorite:()=>void
  record:(book:NovelBook,progress:Progress)=>void
  leave:()=>void
}
function Settings({prefs,change}:{prefs:Prefs;change:(patch:Partial<Prefs>)=>void}) {
  return <div className="novel-settings">
    <div><strong>字号</strong>
      <div className="font-control">
        <IconButton label="减小字号" disabled={prefs.size<=14} onClick={()=>change({size:prefs.size-1})}><Minus/></IconButton>
        <output>{prefs.size} px</output>
        <IconButton label="增大字号" disabled={prefs.size>=32} onClick={()=>change({size:prefs.size+1})}><Plus/></IconButton>
      </div>
    </div>
    <div><strong>字体</strong><div className="segments">{(Object.keys(fonts) as (keyof typeof fonts)[]).map(font=>
      <button key={font} style={{fontFamily:font==='serif'?'var(--story-serif)':'var(--sans)'}} aria-pressed={prefs.font===font}
        className={prefs.font===font?'active':''} onClick={()=>change({font})}>{fonts[font]}</button>)}</div></div>
    <div><strong>行距</strong><div className="segments">{spacing.map((s,i)=>
      <button key={s} aria-pressed={prefs.spacing===s} className={s===prefs.spacing?'active':''}
        onClick={()=>change({spacing:s})}>{['紧凑','标准','宽松'][i]}</button>)}</div></div>
    <div className="story-width"><strong>行宽</strong><div className="segments">{[false,true].map(wide=>
      <button key={String(wide)} className={wide===prefs.wide?'active':''} aria-pressed={wide===prefs.wide}
        onClick={()=>change({wide})}>{wide?'宽版':'标准'}</button>)}</div></div>
    <div><strong>纸张</strong><div className="story-swatches">{(Object.keys(papers) as (keyof typeof papers)[]).map(paper=>
      <button key={paper} data-swatch={paper} aria-pressed={prefs.paper===paper}
        onClick={()=>change({paper})}>{papers[paper]}</button>)}</div></div>
    <p className="hint">轻点正文收起或显示工具栏。键盘 ← → 切章，C 打开目录，Esc 返回。</p>
  </div>
}

function Contents({book,chapter,select}:{book:NovelBook;chapter:number;select:(index:number)=>void}) {
  const [query,setQuery]=useState('')
  const {novel}=book
  const active=useRef<HTMLButtonElement>(null)
  useEffect(()=>{active.current?.scrollIntoView({block:'nearest'})},[])
  const text=query.trim().toLocaleLowerCase()
  const chapters=novel.chapters.map((ch,i)=>({ch,i})).filter(({ch,i})=>!text || String(i+1)===text || ch.title.toLocaleLowerCase().includes(text))
  return <>
    <p className="story-summary">{novel.title} · {novel.chapters.length} 章{novel.status==='ongoing'?' · 连载中':novel.status==='completed'?' · 已完结':''}</p>
    {novel.chapters.length>8 && <label className="search"><Search size={16}/><input type="search" placeholder="搜索章名或输入章号"
      aria-label="搜索章节" maxLength={160} value={query} onChange={e=>setQuery(e.target.value)}/></label>}
    <div className="chapter-list">
      {chapters.map(({ch,i})=><button key={ch.id} className={i===chapter?'selected':''} ref={i===chapter?active:undefined}
        aria-current={chapter===i?'true':undefined} onClick={()=>select(i)}>
        <small>{String(i+1).padStart(2,'0')}</small><span>{ch.title}</span>{i===chapter?<Check size={16}/>:<ChevronRight size={16}/>}
      </button>)}
      {!chapters.length && <p className="hint">未找到章节，换个关键词试试。</p>}
    </div>
    {book.key==='sample/wind-text' && <a className="link companion" href="?sample=wind"><BookOpen size={16}/>看《风的来信》漫画版</a>}
    {book.source.kind==='github' && <a className="link companion" href={sourcePage(book.source)} target="_blank" rel="noreferrer"><ExternalLink size={16}/>原仓库</a>}
    {book.source.kind==='local' && <p className="hint">本机试读，关闭或刷新页面后请重新选择文件。</p>}
    <SupportPanel book={book}/>
  </>
}

function inline(text:string) {
  return text.split(/(\*\*[^*\n]+\*\*)/g).map((chunk,i)=>i%2?<strong key={i}>{chunk.slice(2,-2)}</strong>:chunk)
}
const Prose=memo(function Prose({blocks,markdown}:{blocks:Block[];markdown:boolean}) {
  return <div className="novel-prose">
    {blocks.map(({kind,text},i)=>{
      if (kind==='break') return <div role="separator" className="story-break" key={i}>✦　✦　✦</div>
      const Element=kind==='heading'?'h2':kind==='quote'?'blockquote':'p'
      return <Element dir="auto" key={i}>{markdown ? inline(text):text}</Element>
    })}
  </div>
})

type Content={blocks:Block[];length:number;target:Place}
const clamp=(v:number,min=0,max=1)=>Math.min(max,Math.max(min,v))

// Store a text location, never a viewport-dependent pixel coordinate.
function locate(scroll:HTMLElement,paragraphs:HTMLCollection,place:Place) {
  const y=scroll.scrollTop+12
  let lo=0,hi=paragraphs.length
  while (lo+1<hi) {
    const mid=(lo+hi)>>1
    if ((paragraphs[mid] as HTMLElement).offsetTop<=y) lo=mid
    else hi=mid
  }
  const el=paragraphs[lo] as HTMLElement
  return {...place,paragraph:lo,offset:clamp((y-el.offsetTop)/Math.max(1,el.offsetHeight))}
}
function restore(scroll:HTMLElement,paragraphs:HTMLCollection,place:Place) {
  const el=paragraphs[clamp(place.paragraph,0,paragraphs.length-1)] as HTMLElement
  scroll.scrollTop=place.paragraph===0 && !place.offset?0:el.offsetTop+place.offset*el.offsetHeight-12
}

export default function NovelReader({book,initial,dark,leave,saved,favorite,record}:Props) {
  const {novel,source}=book
  const [prefs,setPrefs]=useState(()=>preferences(dark))
  const [target,setTarget]=useState(initial)
  const [panel,setPanel]=useState<Panel>()
  const [hidden,setHidden]=useState(false)
  const [content,setContent]=useState<Content>()
  const [error,setError]=useState('')
  const [percent,setPercent]=useState(0)
  const scroll=useRef<HTMLDivElement>(null)
  const prose=useRef<HTMLDivElement>(null)
  const place=useRef(initial)
  const progress=useRef<Progress | null>(null)
  const flush=useRef<()=>void>(()=>{})
  const {chapter,language}=target
  const part=novel.chapters[chapter]
  const translation=part.translations?.[language]
  const title=translation?.title || part.title
  const file=translation?.src || part.src
  const lang=translation?language:novel.language
  const languages=useMemo(()=>novelLanguages(novel),[novel])
  const last=chapter===novel.chapters.length-1
  const direct=source.kind!=='local'
  const close=()=>setPanel(undefined)
  const loaded=content?.target===target?content:undefined
  const go=useCallback((to:number,code=language)=>{
    if (to<0 || to>=novel.chapters.length) return
    setHidden(false); setPanel(undefined)
    setTarget({chapter:to,language:code,paragraph:0,offset:0})
  },[language,novel])
  const changeLanguage=(code:string)=>{
    setPanel(undefined)
    setTarget({...place.current,language:code})
  }
  useEffect(()=>{ setTarget(initial) },[initial])
  useEffect(()=>{
    const abort=new AbortController()
    setError(''); setContent(undefined); setPercent(0)
    place.current=target
    progress.current=null
    const url=novelLink(book,target,location.href)
    if (location.href!==url) history.replaceState(history.state,'',url)
    book.loadText(file,abort.signal).then(text=>{
      if (abort.signal.aborted) return
      const blocks=blocksOf(text,file,title)
      const length=blocks.reduce((sum,b)=>sum+b.text.replace(/\s/g,'').length,0)
      setContent({blocks,length,target})
    }).catch(e=>{if (!abort.signal.aborted) setError(message(e))})
    return ()=>abort.abort()
  },[target,book,file,title])

  useLayoutEffect(()=>{
    const area=scroll.current, article=prose.current
    if (!loaded || !area || !article) return
    const paragraphs=article.querySelector('.novel-prose')!.children
    let timer=0
    let changed=false
    let lastURL=location.href
    function save() {
      if (timer) window.clearTimeout(timer)
      timer=0
      if (!changed || !progress.current) return
      changed=false
      record(book,progress.current)
      // Do not rewrite a destination selected via browser Back / Forward.
      if (location.href===lastURL) {
        const url=novelLink(book,place.current,location.href)
        if (url!==lastURL) history.replaceState(history.state,'',url)
        lastURL=url
      }
    }
    function update() {
      const max=Math.max(0,area!.scrollHeight-area!.clientHeight)
      const ratio=max ? clamp(area!.scrollTop/max) : 0
      const done=max>0 && area!.scrollTop>=max-2
      const pct=done?100:Math.min(99,Math.floor(ratio*100))
      setPercent(pct)
      place.current=locate(area!,paragraphs,target)
      progress.current={chapter,page:0,src:part.id,chapterTitle:title,updated:Date.now(),finished:last && done,
        paragraph:place.current.paragraph,offset:place.current.offset,percent:pct,edition:{language,images:false}}
      changed=true
      if (!timer) timer=window.setTimeout(save,300)
    }
    restore(area,paragraphs,place.current)
    update()
    save()
    flush.current=save
    area.addEventListener('scroll',update,{passive:true})
    window.addEventListener('pagehide',save)
    const resize=new ResizeObserver(()=>{
      restore(area,paragraphs,place.current)
    })
    resize.observe(area)
    return ()=>{
      area.removeEventListener('scroll',update)
      window.removeEventListener('pagehide',save)
      resize.disconnect()
      save()
      flush.current=()=>{}
    }
  },[book,loaded,chapter,part.id,title,last,target,language,prefs,record])
  useEffect(()=>{
    function key(event:KeyboardEvent) {
      if (panel || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented || event.repeat) return
      switch (event.key.toLowerCase()) {
        case 'arrowleft': go(chapter-1);break
        case 'arrowright': go(chapter+1);break
        case 'c': setPanel('toc');break
        case 'escape': if (hidden) setHidden(false);else leave();break
        default: return
      }
      event.preventDefault()
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[chapter,panel,hidden,go,leave])
  function finish() {
    flush.current()
    if (progress.current) record(book,{...progress.current,finished:true,percent:100,updated:Date.now()})
    leave()
  }
  const first={...target,chapter:0,paragraph:0,offset:0}
  const readingStyle={'--story-size':prefs.size+'px','--story-leading':prefs.spacing,
    '--story-width':prefs.wide?'890px':'720px','--story-font':prefs.font==='serif'?'var(--story-serif)':'var(--sans)'} as CSSProperties
  const back=history.state?.fromStore?'返回书城':history.state?.fromShelf?'返回':'返回书架'
  return <main className={'novel-reader paper-'+prefs.paper+(hidden?' immersive':'')} style={readingStyle}>
    <header className="story-header" inert={hidden}>
      <IconButton label={back} onClick={leave}><ArrowLeft/></IconButton>
      <button className="story-title" aria-label="打开章节目录" onClick={()=>setPanel('toc')}>
        <strong>{novel.title}</strong><span>{title}</span>
      </button>
      <div className="story-actions">
        {languages.length>0 && <IconButton label="切换译文" aria-pressed={!!language} onClick={()=>setPanel('languages')}><Languages/></IconButton>}
        <IconButton label={saved?'取消收藏':'收藏小说'} aria-pressed={saved} onClick={favorite}>
          <Bookmark fill={saved?'currentColor':'none'}/>
        </IconButton>
        {direct && <IconButton label="分享小说" onClick={()=>setPanel('share')}><Share2/></IconButton>}
        <IconButton label="阅读设置" onClick={()=>setPanel('settings')}><SlidersHorizontal/></IconButton>
      </div>
    </header>
    <div className="novel-scroll" tabIndex={0} aria-label="小说正文" ref={scroll}>
      {loaded ? <article className="story-page" lang={lang} ref={prose}>
        <header className="story-heading">
          <div><span/>✦　第 {String(chapter+1).padStart(2,'0')} 章　✦<span/></div>
          <h1 dir="auto">{title}</h1>
          <p>{novel.author && <><bdi>{novel.author}</bdi><i>·</i></>}{loaded.length.toLocaleString('zh-CN')} {lang?.startsWith('en')?'字符':'字'}</p>
          {language && !translation && <small>本章暂无{languageName(language)}译文，先显示原文。</small>}
        </header>
        <div className="prose-tap" onClick={()=>{
          if (!window.getSelection()?.toString()) setHidden(h=>!h)
        }}>
          <Prose blocks={loaded.blocks} markdown={!/\.txt$/i.test(file)}/>
        </div>
        <footer className="story-ending">
          <div className="story-end-mark">{last?novel.status==='ongoing'?'未完待续':novel.status==='completed'?'全文完':'已是最后一章':'✦'}</div>
          {!last?<button className="next-story" onClick={()=>go(chapter+1)}>
            <span>下一章</span><strong>{novel.chapters[chapter+1].translations?.[language]?.title || novel.chapters[chapter+1].title}</strong>
            <ChevronRight size={18}/>
          </button>:<>
            <SupportPanel book={book}/>
            <div className="story-end-actions">
              {book.key==='sample/wind-text' && <a className="secondary" href="?sample=wind"><BookOpen size={16}/>看漫画版</a>}
              <button className="ink-button" onClick={finish}>读完，{back}</button>
            </div>
          </>}
        </footer>
      </article> : error ? <div className="story-feedback" role="alert">
        <h1>本章暂时无法打开</h1><p>{error}</p><small>{file}</small>
        <button className="ink-button" onClick={()=>setTarget({...target})}>重试</button>
        {translation && <button className="secondary" onClick={()=>changeLanguage('')}>读原文</button>}
        <button className="link" onClick={()=>setPanel('toc')}>查看目录</button>
      </div> : <div className="story-feedback" role="status"><Spinner/>正在打开章节…</div>}
    </div>
    <footer className="story-footer" inert={hidden}>
      <div className="story-track" role="progressbar" aria-label="本章阅读进度" aria-valuenow={percent}><span style={{width:percent+'%'}}/></div>
      <button onClick={()=>setPanel('toc')}><List size={19}/>目录</button>
      <div className="story-controls">
        <button aria-label="上一章" disabled={chapter===0} onClick={()=>go(chapter-1)}><ChevronLeft size={19}/><span>上一章</span></button>
        <small>{chapter+1} / {novel.chapters.length}<i>·</i>{percent}%</small>
        <button aria-label="下一章" disabled={last} onClick={()=>go(chapter+1)}><span>下一章</span><ChevronRight size={19}/></button>
      </div>
      <button aria-label="回到章首" onClick={()=>scroll.current?.scrollTo(0,0)}><ArrowUp size={18}/><span>章首</span></button>
    </footer>
    {panel==='toc' && <Modal title="章节目录" variant="novel-contents" close={close}>
      <Contents book={book} chapter={chapter} select={go}/>
    </Modal>}
    {panel==='settings' && <Modal title="阅读设置" variant="novel-options" close={close}>
      <Settings prefs={prefs} change={patch=>{const next={...prefs,...patch}; setPrefs(next);writeSaved('novel',next)}}/>
    </Modal>}
    {panel==='languages' && <Modal title="切换译文" close={close}>
      <div className="chapter-list">{['',...languages].map(code=>
        <button key={code} aria-pressed={language===code} onClick={()=>changeLanguage(code)}>
          <span>{code?languageName(code):'原文'}</span>
          <small>{code?novel.chapters.filter(c=>c.translations?.[code]).length+' 章':'全部章节'}</small>
          {code===language?<Check size={17}/>:<ChevronRight size={17}/>}
        </button>)}</div>
      <p className="hint">译文由作者提供。没有译文的章节将显示原文。</p>
    </Modal>}
    {panel==='share' && <Share novel close={close} url={novelLink(book,place.current,location.href)} first={novelLink(book,first,location.href)}/>}
  </main>
}
