import { Credits } from './Credits.tsx'
import { OfflineDownload } from './OfflineDownload.tsx'
import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowUp, BookOpen, Bookmark, Check, ChevronLeft, ChevronRight, ExternalLink, Languages, Library, List, Search, Share2, SlidersHorizontal } from 'lucide-react'
import { message, type Progress } from './model.ts'
import { blocksOf, novelLanguages, type Block, type NovelBook, type Place } from './novel.ts'
import { novelLink, sourcePage } from './sources.ts'
import { languageName } from './editions.ts'
import { readSaved, writeSaved } from './library.ts'
import { SupportPanel } from './SupportPanel.tsx'
import { IconButton, Modal, Share, Spinner } from './ui.tsx'
import { appearance, type Prefs } from './novelAppearance.ts'
import { useLocalPaper } from './localPaper.ts'
import { Meteors, PaperPhoto, Settings, useReducedMotion } from './NovelSettings.tsx'
import './novel.css'
import { useNotebook } from './useNotebook.ts'
import { asPlace,novelSpot,type Spot } from './notebook.ts'
import { NoteBar } from './NoteBar.tsx'
import { guideHere } from './guideAccess.ts'
import { NovelDub } from './DubBar.tsx'
import { usePrivateLibrary } from './usePrivateLibrary.ts'
import { highlights,inline,useProseSelection,type Marks } from './Passages.tsx'
import { proseChoices,prosePiece,type Piece } from './readerAnchors.ts'
const InteractionDialog=lazy(()=>import('./InteractionDialog.tsx'))
const NotebookTools=lazy(()=>import('./NotebookTools.tsx'))

type Panel='personal'|'toc'|'settings'|'share'|'languages'|'tools'|'routes'
type Props={
  book:NovelBook
  initial:Place
  dark:boolean
  saved:boolean
  favorite:()=>void
  record:(book:NovelBook,progress:Progress)=>void
  leave:()=>void
}
function Contents({book,chapter,select}:{book:NovelBook;chapter:number;select:(index:number)=>void}) {
  const [query,setQuery]=useState('')
  const {novel}=book
  const active=useRef<HTMLButtonElement>(null)
  useEffect(()=>{active.current?.scrollIntoView({block:'nearest'})},[])
  const text=query.trim().toLocaleLowerCase()
  const chapters=novel.chapters.map((ch,i)=>({ch,i})).filter(({ch,i})=>!text || String(i+1)===text || ch.title.toLocaleLowerCase().includes(text))
  return <>
    <Credits work={novel}/>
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

type MarginNote={title:string;text:string}
function InlineNotes({items}:{items:MarginNote[]}) {
  const [show,expand]=useState(false)
  return <span className="nt-inline" onClick={e=>e.stopPropagation()}>
    <button type="button" aria-expanded={show} onClick={()=>expand(!show)}>{show?'收起旁注':'旁注'}</button>
    {show&&items.map((item,i)=><span key={i} role="note" dir="auto"><b>{item.title}</b>{item.text}</span>)}
  </span>
}
const Prose=memo(function Prose({blocks,markdown,notes,marks}:{marks:Marks;blocks:Block[];markdown:boolean;notes:Map<number,MarginNote[]>}) {
  return <div className="novel-prose">
    {blocks.map(({kind,text},i)=>{
      if (kind==='break') return <div role="separator" className="story-break" key={i}>✦　✦　✦</div>
      const Element=kind==='heading'?'h2':kind==='quote'?'blockquote':'p'
      const items=notes.get(i)
      return <Element dir="auto" key={i} data-prose={i}>{inline(text,markdown,marks.get(i))}{items&&<InlineNotes items={items}/>}</Element>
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
  return {...place,cut:lo===place.paragraph?place.cut:undefined,paragraph:lo,offset:clamp((y-el.offsetTop)/Math.max(1,el.offsetHeight))}
}
function restore(scroll:HTMLElement,paragraphs:HTMLCollection,place:Place) {
  const el=paragraphs[clamp(place.paragraph,0,paragraphs.length-1)] as HTMLElement
  scroll.scrollTop=place.paragraph===0 && !place.offset?0:el.offsetTop+place.offset*el.offsetHeight-12
}

export default function NovelReader({book,initial,dark,leave,saved,favorite,record}:Props) {
  const {novel,source}=book
  const notes=useNotebook(book)
  const library=usePrivateLibrary(book)
  const [playing,show]=useState<Piece>()
  const [selection,pick]=useState<{paragraph:number;cut?:string}>({paragraph:0})
  const {held,visit}=notes
  const [prefs,setPrefs]=useState(()=>appearance(dark,readSaved('novel')))
  const [unsaved,setUnsaved]=useState(false)
  const latest=useRef(prefs)
  const reduce=useReducedMotion()
  function change(patch:Partial<Prefs>) {
    const next={...latest.current,...patch}
    latest.current=next
    setPrefs(next)
    setUnsaved(!writeSaved('novel',next))
  }
  const [target,setTarget]=useState(initial)
  const [panel,setPanel]=useState<Panel>()
  const photo=useLocalPaper(prefs.photo || panel==='settings',active=>change({photo:active}))
  const custom=prefs.photo && photo.url
  const [hidden,setHidden]=useState(false)
  const [content,setContent]=useState<Content>()
  const [error,setError]=useState('')
  const [percent,setPercent]=useState(0)
  const scroll=useRef<HTMLDivElement>(null)
  const prose=useRef<HTMLDivElement>(null)
  const place=useRef(initial)
  const [visible,range]=useState<[number,number]>([0,-1])
  const progress=useRef<Progress | null>(null)
  const flush=useRef<()=>void>(()=>{})
  const {chapter,language}=target
  const part=novel.chapters[chapter]
  const translation=part.translations?.[language]
  const marginNotes=useMemo(()=>{
    const map=new Map<number,MarginNote[]>()
    if(!translation)for(const item of novel.reading??[]){
      if(item.kind!=='note'||item.at.ch!==chapter+1||!item.at.p)continue
      const row=item.at.p-1
      const list=map.get(row)??[]
      list.push(item)
      map.set(row,list)
    }
    return map
  },[chapter,translation,novel])
  const title=translation?.title || part.title
  const file=translation?.src || part.src
  const lang=translation?language:novel.language
  const languages=useMemo(()=>novelLanguages(novel),[novel])
  const last=chapter===novel.chapters.length-1
  const direct=source.kind!=='local'
  const close=()=>setPanel(undefined)
  const loaded=content?.target===target?content:undefined
  const chapterText=useMemo(()=>loaded?{blocks:loaded.blocks,chapter,language,markdown:!/\.txt$/i.test(file)}:undefined,[chapter,language,loaded,file])
  const where=useProseSelection(prose,chapterText,!!panel)
  const stale=!!(target.cut&&chapterText&&!prosePiece(book,chapterText,target.paragraph,target.cut))
  const marks=useMemo(()=>highlights(chapterText,library.items,target,playing),[chapterText,library.items,target,playing])
  const choices=useMemo(()=>panel==='personal'&&chapterText?proseChoices(book,chapterText,selection.paragraph,selection.cut):[],[book,chapterText,selection,panel])
  function interact(where?:{paragraph:number;cut?:string}){
    if(!chapterText)return
    const pos=where||playing?.at||place.current
    const p=pos.paragraph??0
    const other=chapterText.blocks.findIndex((b,i)=>i>p&&!!b.text)
    pick(chapterText.blocks[p]?.text?{paragraph:p,cut:pos.cut}:{paragraph:Math.max(0,other)})
    flush.current()
    window.dispatchEvent(new Event('starpage:dub'))
    window.getSelection()?.removeAllRanges()
    setHidden(false);setPanel('personal')
  }
  useLayoutEffect(()=>{
    if(playing)prose.current?.querySelector('mark[data-current="voice"]')?.scrollIntoView({block:'nearest'})
  },[playing])
  const guide=loaded&&novel.reading?guideHere(book,notes.data,{...novelSpot(book,target),paragraph:visible[0]},visible[1]):[]
  function goSpot(s:Spot) {
    progress.current=null
    setHidden(false);close()
    setTarget(asPlace(s))
  }
  const go=useCallback((to:number,code=language)=>{
    if (to<0 || to>=novel.chapters.length) return
    setHidden(false); setPanel(undefined)
    setTarget({chapter:to,language:code,paragraph:0,offset:0})
  },[language,novel])
  const changeLanguage=(code:string)=>{
    setPanel(undefined)
    setTarget({...place.current,language:code,cut:undefined})
  }
  useEffect(()=>{ setTarget(initial) },[initial])
  useEffect(()=>{
    const abort=new AbortController()
    setError(''); setContent(undefined); setPercent(0)
    show(undefined);pick({paragraph:target.paragraph,cut:target.cut})
    place.current=target
    range([0,-1])
    progress.current=null
    const url=novelLink(book,target,location.href)
    if (!held.current&&location.href!==url) history.replaceState(history.state,'',url)
    book.loadText(file,abort.signal).then(text=>{
      if (abort.signal.aborted) return
      const blocks=blocksOf(text,file,title)
      const length=blocks.reduce((sum,b)=>sum+b.text.replace(/\s/g,'').length,0)
      setContent({blocks,length,target})
    }).catch(e=>{if (!abort.signal.aborted) setError(message(e))})
    return ()=>abort.abort()
  },[target,book,file,title,held])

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
      if (!changed || !progress.current || held.current) return
      changed=false
      record(book,progress.current)
      // Do not rewrite a destination selected via browser Back / Forward.
      if (location.href===lastURL) {
        const hit=target.cut&&article?.querySelector('mark[data-current="link"]')?.getBoundingClientRect()
        const view=area!.getBoundingClientRect()
        const retain=hit&&hit.bottom>=view.top&&hit.top<=view.bottom
        const url=novelLink(book,retain?target:place.current,location.href)
        if (url!==lastURL) history.replaceState(history.state,'',url)
        lastURL=url
      }
    }
    let dwell=0
    function viewText(){
      window.clearTimeout(dwell)
      if(document.hidden)return
      dwell=window.setTimeout(()=>{
        if(document.hidden||!area)return
        let first=place.current.paragraph
        const el=paragraphs[first] as HTMLElement
        if(el.offsetTop+el.offsetHeight<=area.scrollTop)first++
        let last=first-1
        const bottom=area.scrollTop+area.clientHeight
        while(last+1<paragraphs.length&&(paragraphs[last+1] as HTMLElement).offsetTop<bottom-10)last++
        range(prev=>prev[0]===first&&prev[1]===last?prev:[first,last])
        if(!held.current&&last>=first)visit(novelSpot(book,{...place.current,cut:place.current.paragraph===first?place.current.cut:undefined,paragraph:first}),[first,last])
      },400)
    }
    function update() {
      const max=Math.max(0,area!.scrollHeight-area!.clientHeight)
      const ratio=max ? clamp(area!.scrollTop/max) : 0
      const done=max>0 && area!.scrollTop>=max-2
      const pct=done?100:Math.min(99,Math.floor(ratio*100))
      setPercent(pct)
      place.current=locate(area!,paragraphs,target)
      viewText()
      progress.current={chapter,page:0,src:part.id,chapterTitle:title,updated:Date.now(),finished:last && done,
        paragraph:place.current.paragraph,offset:place.current.offset,percent:pct,edition:{language,images:false}}
      changed=true
      if (!timer) timer=window.setTimeout(save,300)
    }
    restore(area,paragraphs,place.current)
    if(target.cut)article.querySelector('mark[data-current="link"]')?.scrollIntoView({block:'nearest'})
    update()
    save()
    flush.current=save
    area.addEventListener('scroll',update,{passive:true})
    document.addEventListener('visibilitychange',viewText)
    window.addEventListener('pagehide',save)
    const resize=new ResizeObserver(()=>{
      restore(area,paragraphs,place.current)
    })
    resize.observe(area)
    return ()=>{
      window.clearTimeout(dwell)
      document.removeEventListener('visibilitychange',viewText)
      area.removeEventListener('scroll',update)
      window.removeEventListener('pagehide',save)
      resize.disconnect()
      save()
      flush.current=()=>{}
    }
  },[book,loaded,chapter,part.id,title,last,target,language,prefs.font,prefs.margin,prefs.paragraph,prefs.size,prefs.spacing,prefs.tracking,prefs.wide,record,held,visit])
  useEffect(()=>{
    function key(event:KeyboardEvent) {
      if (panel || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented || event.repeat) return
      switch (event.key.toLowerCase()) {
        case 'arrowleft': go(chapter-1);break
        case 'arrowright': go(chapter+1);break
        case 'c': setPanel('toc');break
        case 'b': setPanel('tools');break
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
    if (progress.current&&!held.current) record(book,{...progress.current,finished:true,percent:100,updated:Date.now()})
    leave()
  }
  const first={...target,cut:undefined,chapter:0,paragraph:0,offset:0}
  const readingStyle={'--story-size':prefs.size+'px','--story-leading':prefs.spacing,
    '--story-tracking':prefs.tracking+'px','--story-gap':prefs.paragraph/100,
    '--story-adjust':prefs.margin-1,'--story-width':(prefs.wide?890:720)+'px','--story-font':prefs.font==='serif'?'var(--story-serif)':'var(--sans)'} as CSSProperties
  const back=history.state?.fromStore?'返回书城':history.state?.fromShelf?'返回':'返回书架'
  return <main className={'novel-reader paper-'+prefs.paper+(hidden?' immersive':'')+(custom?' custom-paper':'')} style={readingStyle}>
    {custom && <PaperPhoto prefs={prefs} url={custom}/>}
    {prefs.meteors && !reduce && !panel && <Meteors/>}
    <div className="nt-heading" inert={hidden}><header className="story-header" inert={hidden}>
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
        <IconButton label="阅读工具" className={'nt-open'+(guide.length?' has-guide':'')} onClick={()=>{flush.current();setPanel('tools')}}
          title={guide.length?'阅读工具 · 此处有导读':'阅读工具'} aria-description={guide.length?'此处有导读':undefined}><Library/><span>工具</span></IconButton>
        <IconButton label="阅读设置" onClick={()=>setPanel('settings')}><SlidersHorizontal/></IconButton>
      </div>
    </header>
    <NoteBar book={book} notes={notes} go={goSpot} open={()=>setPanel('routes')} commit={()=>goSpot(novelSpot(book,place.current))}/>
    {chapterText&&<NovelDub book={book} content={chapterText} here={Math.max(0,visible[0])}
      selected={selection.cut&&selection.paragraph<=visible[1]?selection:target.paragraph<=visible[1]?target:undefined} library={library} blocked={!!panel||hidden} show={show} edit={()=>interact()}/>}
    {stale&&<div className="dub-error" role="status">选句与当前版本不符，仅定位到段落附近。</div>}
    </div>
    {where&&!panel&&<button className="selection-action ink-button" onPointerDown={e=>e.preventDefault()} onClick={()=>interact(where)}>批注选文 · 试配与分享</button>}
    <div className="novel-scroll" tabIndex={0} aria-label="小说正文" ref={scroll}>
      {loaded ? <article className="story-page" lang={lang} ref={prose}>
        <header className="story-heading">
          <div><span/>✦　第 {String(chapter+1).padStart(2,'0')} 章　✦<span/></div>
          <h1 dir="auto">{title}</h1>
          <p>{novel.author && <><bdi>{novel.author}</bdi><i>·</i></>}{loaded.length.toLocaleString('zh-CN')} {lang?.startsWith('en')?'字符':'字'}</p>
          {language && !translation && <small>本章暂无{languageName(language)}译文，先显示原文。</small>}
        </header>
        <div className="prose-tap" onClick={e=>{
          if(window.getSelection()?.toString())return
          const hit=(e.target as HTMLElement).closest<HTMLElement>('mark[data-cut]')
          if(hit)interact({paragraph:Number(hit.closest<HTMLElement>('[data-prose]')?.dataset.prose),cut:hit.dataset.cut||undefined})
          else setHidden(h=>!h)
        }}>
          <Prose marks={marks} blocks={loaded.blocks} notes={marginNotes} markdown={!/\.txt$/i.test(file)}/>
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
        {book.source.kind==='github'&&<a className="link" target="_blank" rel="noreferrer" href={sourcePage(book.source)}>查看原仓库</a>}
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
    {panel==='personal'&&<Suspense fallback={<Modal title="批注与配音" close={close}><Spinner/></Modal>}>
      <InteractionDialog book={book} notes={notes} library={library} choices={choices} initial={selection.cut&&choices[1]?.at.cut===selection.cut?1:0} go={goSpot} close={close}/>
    </Suspense>}
    {(panel==='tools'||panel==='routes')&&<Suspense fallback={<Modal title="阅读工具" close={close}><Spinner/></Modal>}>
      <NotebookTools interact={chapterText?()=>interact():undefined} book={book} notes={notes} at={novelSpot(book,place.current)} go={goSpot} close={close} start={panel==='routes'?'routes':'home'} guide={guide}/>
    </Suspense>}
    {panel==='toc' && <Modal title="章节目录" variant="novel-contents" close={close}>
      <button className="link nt-entry" onClick={()=>{flush.current();setPanel('tools')}}><Library size={16}/>阅读工具 · 书签与回看</button>
      <Contents book={book} chapter={chapter} select={go}/>
    </Modal>}
    {panel==='settings' && <Modal title="阅读设置" variant="novel-options" close={close}>
      <button className="link nt-entry" onClick={()=>{flush.current();setPanel('tools')}}><Library size={16}/>阅读工具 · 书签、听读与搜索</button>
      <OfflineDownload book={book}/>
      <Settings prefs={prefs} dark={dark} reduce={reduce} photo={photo} change={change} unsaved={unsaved}/>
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
