import { Credits } from './Credits.tsx'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BookOpen, Bookmark, Check, ChevronRight, ExternalLink, Languages, Share2, Trash2 } from 'lucide-react'
import { atEnd, type Focus } from './guided.ts'
import { describe, message, positionFor, resumePosition, sourceKey, type Book, type Edition, type Entry, type Position, type Progress, type RepoSource, type Source } from './model.ts'
import { initialScreening, type LibraryWork, type Screening, type VideoBook } from './video.ts'
import { initialPlace, novelLanguages, type NovelBook, type Place, type Work } from './novel.ts'
import { languageName, availableLanguages, resolveEdition } from './editions.ts'
import { chapterLabel, coverUrl, lengthLabel, listedByKey, loadPreferences, loadShelf, libraryByKey, libraryEntry, saveShelf, writeSaved } from './library.ts'
import { introductionLink, loadRepo, videoLink, novelLink, PickDirectory, readerLink, sourceFromQuery, sourcePage } from './sources.ts'
import { defaults, filtersFrom } from './catalog.ts'
import { trailerPitch } from './trailer.ts'
import { Footer, Header, Shelf, type View } from './Shelf.tsx'
import { SupportPanel } from './SupportPanel.tsx'
import { ImportDialog } from './ImportDialog.tsx'
import { TrailerPage } from './TrailerPage.tsx'
import { Cover, IconButton, Modal, Share, Spinner } from './ui.tsx'
import { clearVisits, forgetNotes } from './useNotebook.ts'
import { changeFollow } from './ReaderSubscriptions.tsx'
import './notebook.css'

type ImportState = {source?: RepoSource; choices?: string[]; error?: string; local?: boolean}
type Reading = {book: Book; pos: Position; edition: Edition}
type OpenOptions = {target?:Position; fromUrl?:boolean; info?:boolean}
type Dialog = {type: 'import'; state?: ImportState} | {type: 'info'; book: Work} | {type: 'clear'} |
  {type: 'share'; url: string; novel?: boolean; pitch?: string} | {type: 'remove'; entry: Entry} |
  {type: 'unavailable'; entry: Entry; error: string; options:OpenOptions; retryUrl?:string}

const Reader=lazy(()=>import('./Reader.tsx').then(m=>({default:m.Reader})))
const BeforeReading=lazy(()=>import('./Readback.tsx'))
const VideoReader=lazy(()=>import('./VideoReader.tsx'))
const NovelReader = lazy(()=>import('./NovelReader.tsx'))
const CoordinateTool=lazy(()=>import('./CoordinateTool.tsx'))
const Guide = lazy(()=>import('./Guide.tsx'))
const CheckPage = lazy(()=>import('./CheckPage.tsx'))
const CommissionHall = lazy(()=>import('./CommissionHall.tsx'))
const UpdatePage = lazy(()=>import('./UpdatePage.tsx'))
const TrailerStudio = lazy(()=>import('./TrailerStudio.tsx'))
const start = {chapter: 0, page: 0}
const homeLink = (view: View) => window.location.pathname + (view === 'store' ? '' : view === 'trailer' ? '?format=preview' : '?view=' + view)
function viewName(params: URLSearchParams): View {
  const view = params.get('view')
  return view === 'commissions' || view === 'history' || view === 'guide' || view === 'coordinates' || view === 'check' || view === 'updates' || view === 'studio' || view === 'shelf' ? view : 'store'
}

export function App() {
  const [prefs, setPrefs] = useState(loadPreferences)
  const [data, setData] = useState(loadShelf)
  const [view, setView] = useState<View>(() => viewName(new URLSearchParams(location.search)))
  const [reading, setReading] = useState<Reading>()
  const [watching,setWatching]=useState<{book:VideoBook;initial:Screening}>()
  const [story,setStory]=useState<{book:NovelBook;initial:Place}>()
  const [storeFilters,setStoreFilters]=useState(()=>filtersFrom(new URLSearchParams(location.search)))
  const previewChannel=view==='store' && storeFilters.format==='preview'
  const [storeKey,setStoreKey]=useState(0)
  const [preview, setPreview] = useState<Book>()
  const [dialog, setDialog] = useState<Dialog>()
  const [loading, setLoading] = useState(false)
  const [homeReady, setHomeReady] = useState(() => {
    const q = new URLSearchParams(location.search)
    return !q.has('sample') && !q.has('local') && !q.has('repo')
  })
  const [toast, setToast] = useState('')
  const cache = useRef(new Map(libraryByKey))
  const request = useRef<AbortController | null>(null)
  const shelfTop = useRef(0)
  const unsaved=useRef(false)
  const setUnsaved=useCallback((value:boolean)=>{unsaved.current=value},[])
  function mayLeaveDesk() {
    return !unsaved.current||window.confirm('离开会清除尚未保存的标注。确定离开吗？')
  }
  const latest = useRef(data)
  latest.current = data

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = prefs.dark ? 'dark' : 'light'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', prefs.dark ? '#1c1d1f' : '#faf9f6')
  }, [prefs.dark])
  useEffect(() => {
    const book = reading?.book ?? preview
    const title = (watching?.book || story?.book || book)?.source.kind === 'local' ? '本地试读' :
      watching ? watching.book.video.title+' · 视频' :
      story ? story.book.novel.title+' · 小说' :
      book ? book.comic.title + (book.comic.trailer ? ' · 漫画预告' : '') :
      previewChannel ? '漫画预告' : view === 'commissions' ? '委托大厅' : view === 'studio' ? '发布漫画预告' : view === 'coordinates' ? '画格与气泡标注' : view === 'guide' ? '发布指南' : view === 'updates' ? '上架作品更新' : view === 'check' ? '发布前检查' : view === 'history' ? '阅读历史' : view === 'shelf' ? '我的书架' : ''
    document.title = title ? title + ' · 星页邮局' : '星页邮局 Starpage Post · 漫画、小说、视频与预告'
  }, [reading?.book, preview, story?.book, watching?.book, view, previewChannel])
  useEffect(() => {
    if (!saveShelf(data)) setToast('浏览器存储不可用，进度仅在本次阅读中保留。')
  }, [data])
  useEffect(() => { writeSaved('preferences', prefs) }, [prefs])
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(''), 3000)
    return () => clearTimeout(id)
  }, [toast])

  function dismiss() { setDialog(undefined) }
  function add() { setDialog({type: 'import'}) }
  function addLocal() { setDialog({type: 'import', state:{local:true}}) }
  function cancel() { request.current?.abort(); setLoading(false) }
  function go(next: View) {
    if (next!=='coordinates'&&!mayLeaveDesk()) return
    cancel()
    const target=next==='trailer'?'store':next
    dismiss(); setHomeReady(true); setWatching(undefined); setStory(undefined); setReading(undefined); setPreview(undefined); setView(target)
    if (target==='commissions') setStoreKey(n=>n+1)
    if (target==='store') {
      setStoreKey(n=>n+1)
      setStoreFilters(next==='trailer'?{...defaults,format:'preview'}:defaults)
    }
    if (location.pathname + location.search !== homeLink(next)) history.pushState(null, '', homeLink(next))
    shelfTop.current = 0
    window.scrollTo(0, 0)
  }
  function favorite(key: string) {
    const demo=cache.current.get(key)
    setData(d => ({ ...d,
      entries:demo?.source.kind==='sample'&&!listedByKey.has(key)&&!d.entries.some(e=>e.key===key)
        ?[libraryEntry(demo),...d.entries]:d.entries,
      favorites:d.favorites.includes(key)?d.favorites.filter(k=>k!==key):[key,...d.favorites] }))
  }
  function remove(b: Entry) {
    forgetNotes(b.key)
    changeFollow(b.key)
    cache.current.get(b.key)?.release?.()
    if (b.source.kind!=='sample') cache.current.delete(b.key)
    setData(d => {
      const marks = { ...d.marks }
      delete marks[b.key]
      return { entries: d.entries.filter(e => e.key !== b.key), marks, favorites: d.favorites.filter(k => k !== b.key) }
    })
    dismiss()
    if (preview?.key === b.key || watching?.book.key===b.key) go('shelf')
    setToast('已从书架移除')
  }
  function remember(book: LibraryWork) {
    cache.current.set(book.key, book)
    if (book.source.kind !== 'sample') {
      setData(d => ({...d, entries: [libraryEntry(book), ...d.entries.filter(e => e.key !== book.key)]}))
    }
  }
  const record = useCallback((book: Book, pos: Position, edition: Edition) => {
    const {chapter, page} = pos
    const ch = book.comic.chapters[chapter]
    const finished = chapter === book.comic.chapters.length - 1 && page === ch.pages.length - 1 && atEnd(ch.pages[page],pos)
    setData(d => ({...d,
      entries:book.source.kind==='sample' && !d.entries.some(e=>e.key===book.key)?[describe(book),...d.entries]:d.entries,
      marks: {...d.marks, [book.key]: { ...pos, edition, updated: Date.now(), finished,
      src: ch.pages[page].src, chapterTitle: ch.title, pageTitle: ch.pages[page].title, episode: ch.pages[page].episode }}}))
  }, [])
  const recordProgress=useCallback((book:NovelBook|VideoBook,progress:Progress)=>{
    setData(d=>({...d,
      entries:book.source.kind==='sample'&&!d.entries.some(e=>e.key===book.key)?[libraryEntry(book),...d.entries]:d.entries,
      marks:{...d.marks,[book.key]:progress}}))
  },[])
  // Opening an introduction must not mark a page as read or share a late reveal.
  function showPreview(book:Book, fromUrl=false) {
    const url = readerLink(book.source, undefined, location.href)
    if (fromUrl) history.replaceState(history.state, '', url)
    else if (url !== location.href) {
      shelfTop.current=window.scrollY
      history.pushState(null, '', url)
    }
    remember(book); dismiss(); setWatching(undefined); setStory(undefined); setReading(undefined); setHomeReady(true); setPreview(book)
    window.scrollTo(0,0)
  }
  function enter(book: LibraryWork, target?: Position, fromUrl = false, language?: string) {
    // Preserve an incoming route until the mounted reader has validated it.
    const invite=fromUrl && location.hash.startsWith('#route=') && location.hash.length<=16000 ? location.hash : ''
    if ('video' in book) {
      const params=new URLSearchParams(fromUrl?location.search:'')
      if(target&&!fromUrl)params.set('ch',String(target.chapter+1))
      const initial=initialScreening(book.video,params,latest.current.marks[book.key])
      remember(book); dismiss(); setReading(undefined); setPreview(undefined); setStory(undefined)
      const url=videoLink(book,initial.chapter,initial.seconds,location.href)
      if(fromUrl)history.replaceState(history.state,'',url)
      else {
        shelfTop.current=window.scrollY
        history.pushState({fromShelf:true,fromStore:view==='store'&&listedByKey.has(book.key)},'',url)
      }
      setWatching({book,initial})
      window.scrollTo(0,0)
      return
    }
    setWatching(undefined)
    if ('novel' in book) {
      const params=new URLSearchParams(fromUrl?location.search:'')
      if (target && !fromUrl) params.set('ch',String(target.chapter+1))
      if (language) params.set('lang',language)
      const initial=initialPlace(book.novel,params,latest.current.marks[book.key])
      remember(book); dismiss(); setReading(undefined); setPreview(undefined)
      const url=novelLink(book,initial,location.href)
      if (!fromUrl) {
        shelfTop.current=window.scrollY
        history.pushState({fromShelf:true,fromStore:view==='store' && listedByKey.has(book.key)},'',url)
      } else history.replaceState(history.state,'',url+invite)
      setStory({book,initial})
      window.scrollTo(0,0)
      return
    }
    setStory(undefined)
    if (book.comic.trailer && !target) { showPreview(book,fromUrl); return }
    const mark = latest.current.marks[book.key]
    const pos = target ? positionFor(book.comic, target) : resumePosition(book.comic, mark)
    const query = new URLSearchParams(location.search)
    const explicit = fromUrl && (target || query.has('lang'))
    const edition = resolveEdition(book.comic, language ? {language} : explicit ? {
      language: query.get('lang') || '', images: query.has('images') ? query.get('images') === '1' : undefined,
    } : mark?.edition)
    remember(book); dismiss()
    const url = readerLink(book.source, pos, location.href, edition)
    if (!fromUrl) {
      shelfTop.current = window.scrollY
      history.pushState({fromShelf: true, fromStore:view==='store' && !preview && listedByKey.has(book.key)}, '', url)
    } else {
      const lite=query.get('quality')
      const ref=query.get('liteRef')
      const pinned=book.source.kind==='github'&&/^[a-f0-9]{40}$/.test(book.source.ref)
      const liteRef=pinned&&lite==='lite'&&ref&&/^[a-f0-9]{40}$/.test(ref)?ref:undefined
      const fixed=liteRef||(pinned&&lite==='original'?'original':undefined)
      const link=fixed?readerLink(book.source,pos,location.href,edition,lite==='lite',fixed):url
      history.replaceState(lite==='lite'||lite==='original'?{...history.state,lite:lite==='lite',liteRef}:history.state,'',link+invite)
    }
    setReading({book, pos, edition})
    record(book, pos, edition)
  }
  function move(pos: Position, changed?: Edition, temporary=false) {
    if (!reading) return
    const {book} = reading
    const edition = changed ?? reading.edition
    setReading({book, pos, edition})
    if(temporary)return
    record(book, pos, edition)
    const fixed=history.state?.lite===false?'original':history.state?.liteRef
    history.replaceState(history.state, '', readerLink(book.source,pos,location.href,edition,!!(fixed&&history.state?.lite),fixed))
  }
  function leave() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    if (history.state?.fromShelf) history.back()
    else if (reading?.book.comic.trailer) showPreview(reading.book,true)
    else {
      history.replaceState(null, '', homeLink('shelf'))
      setHomeReady(true)
      setView('shelf')
      setWatching(undefined); setStory(undefined)
      setReading(undefined)
      window.scrollTo(0,0)
    }
  }

  async function open(source: Source, options: OpenOptions = {}) {
    cancel()
    const job = new AbortController()
    request.current = job
    try {
      let book = cache.current.get(sourceKey(source))
      if (source.kind === 'github' && (!book || (!options.info && !options.fromUrl))) {
        setLoading(true)
        book = await loadRepo(source, job.signal, listedByKey.has(sourceKey(source)))
      }
      if (job.signal.aborted) return
      if (!book) throw new Error(source.kind === 'local' ? '本地文件只在本次打开时有效，请重新选择文件夹。' : '这部示例作品不存在。')
      if (options.info && !('video' in book) && ('novel' in book || !book.comic.trailer)) {
        cache.current.set(book.key, book)
        setDialog({type: 'info', book})
      } else enter(book, options.target, options.fromUrl)
    } catch (e) {
      if (job.signal.aborted) return
      setHomeReady(true)
      const key=sourceKey(source)
      const listing=listedByKey.get(key)
      const entry=listing??latest.current.entries.find(item=>item.key===key)
      const retryUrl=options.fromUrl?location.href:undefined
      if (options.fromUrl) {
        const home=listing?'store':'shelf'
        history.replaceState(null,'',homeLink(home)); setView(home)
      }
      if (entry && (source.kind==='github' || options.info)) {
        setDialog({type:'unavailable', entry, error:message(e), options, retryUrl})
        return
      }
      setDialog({type:'import', state: {
        source: source.kind === 'github' ? source : undefined,
        local: source.kind === 'local',
        ...(e instanceof PickDirectory ? {choices: e.paths} : {error: message(e)}),
      }})
    } finally {
      if (!job.signal.aborted) setLoading(false)
    }
  }

  useEffect(() => {
    const before = history.scrollRestoration
    history.scrollRestoration = 'manual'
    const display = () => {
      if (new URLSearchParams(location.search).get('view')!=='coordinates'&&!mayLeaveDesk()) {
        history.pushState(null,'',homeLink('coordinates'))
        return
      }
      cancel(); dismiss(); setWatching(undefined); setStory(undefined); setPreview(undefined)
      const q = new URLSearchParams(location.search)
      try {
        const source = sourceFromQuery(q)
        if (source) {
          const target = q.has('ch') || q.has('page') || q.has('focus') || q.has('cue') || q.has('pace') ?
            {chapter: Number(q.get('ch') || '1') - 1, page: Number(q.get('page') || '1') - 1,
              focus:(q.get('focus') || undefined) as Focus|undefined, cue:q.get('cue') || undefined, line:q.get('line') || undefined,
              pace:q.get('pace')==='art'?'art' as const:undefined, phase:(q.get('phase')||undefined) as Position['phase']} : undefined
          void open(source, {target, fromUrl: true})
        } else {
          if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
          setHomeReady(true)
          setReading(undefined)
          setView(viewName(q))
          setStoreFilters(filtersFrom(q))
          if (viewName(q)!=='guide' || !['#support','#catalog','#listing','#dialogue','#ai','#video'].includes(location.hash)) {
            requestAnimationFrame(() => window.scrollTo(0, shelfTop.current))
          }
        }
      } catch (e) {
        history.replaceState(null, '', homeLink('shelf'))
        setHomeReady(true)
        setReading(undefined); setView('shelf')
        setDialog({type:'import', state: {error: message(e)}})
      }
    }
    display()
    window.addEventListener('popstate', display)
    return () => {
      request.current?.abort()
      history.scrollRestoration = before
      window.removeEventListener('popstate', display)
    }
  }, [])

  const details = dialog?.type === 'info' ? dialog.book : null
  const info=details && ('novel' in details ? details.novel : details.comic)
  const isNovel=details && 'novel' in details
  const entry=details && libraryEntry(details)
  const languages = details ? 'novel' in details ? novelLanguages(details.novel).map(code=>({code,name:languageName(code)})) : availableLanguages(details.comic) : []
  const saved = details ? data.favorites.includes(details.key) : false
  const mark = details ? data.marks[details.key] : undefined
  const showHome = !reading && !story && !watching
  return <>
    {homeReady && <div hidden={!showHome}>
      <Header view={preview || previewChannel ? 'trailer' : view} go={go} dark={prefs.dark} setDark={() => setPrefs({...prefs, dark: !prefs.dark})} add={add}/>
      {preview ? <TrailerPage key={preview.key} book={preview} mark={data.marks[preview.key]}
        read={(pos,lang)=>enter(preview,pos,false,lang)} go={go}
        saved={data.favorites.includes(preview.key)} favorite={()=>favorite(preview.key)}
        remove={()=>setDialog({type:'remove',entry:describe(preview)})}
        share={()=>setDialog({type:'share',url:introductionLink(preview.source,location.href),pitch:trailerPitch(preview.comic)})}/> :
        view === 'commissions' ? <Suspense fallback={<div className="shell" role="status"><Spinner/> 正在打开委托大厅…</div>}>
          <CommissionHall key={location.search}/>
        </Suspense> : view === 'updates' ? <Suspense fallback={<div className="shell" role="status"><Spinner/> 正在打开作品更新…</div>}>
          <UpdatePage/>
        </Suspense> : view === 'studio' ? <Suspense fallback={<div className="shell" role="status"><Spinner/> 正在加载预告指南…</div>}>
          <TrailerStudio add={addLocal} read={open}/>
        </Suspense> : view === 'check' ? <Suspense fallback={<div className="shell" role="status"><Spinner/> 正在加载检查工具…</div>}>
        <CheckPage guide={()=>go('guide')} open={book=>enter(book)}/>
      </Suspense> : view === 'coordinates' ? <Suspense fallback={<div className="shell" role="status"><Spinner/> 正在打开本地标注工具…</div>}>
        <CoordinateTool onDirty={setUnsaved}/>
      </Suspense> : view === 'guide' ? <Suspense fallback={<div className="shell" role="status"><Spinner/> 正在打开发布指南…</div>}>
        <Guide add={addLocal} read={open} preview={b=>enter(b)} check={()=>go('check')}/>
      </Suspense> :
        <Shelf key={view+storeKey} data={data} cache={cache.current} view={view} layout={prefs.layout}
          active={showHome} openChapter={(entry,chapter,page=0)=>void open(entry.source,{target:{chapter,page}})}
          storeFilters={storeFilters} setStoreFilters={setStoreFilters}
          quality={prefs.quality} setQuality={quality=>setPrefs({...prefs,quality})}
          setLayout={layout => setPrefs({...prefs, layout})} go={go} read={open} add={add}
          clear={() => setDialog({type: 'clear'})} favorite={favorite}
          details={(entry: Entry) => void open(entry.source, {info: true})} />}
      <Footer go={go}/>
    </div>}
    {reading && <Suspense fallback={<div className="shell" role="status"><Spinner/> 正在展开漫画…</div>}>
      <Reader key={reading.book.key} {...reading} backToStore={history.state?.fromStore} prefs={prefs} setPrefs={setPrefs} leave={leave}
        move={move} saved={data.favorites.includes(reading.book.key)} favorite={() => favorite(reading.book.key)}/>
    </Suspense>}
    {watching && <Suspense fallback={<div className="shell" role="status"><Spinner/> 正在打开放映室…</div>}>
      <VideoReader key={watching.book.key} {...watching} leave={leave} record={recordProgress}
        saved={data.favorites.includes(watching.book.key)} favorite={()=>favorite(watching.book.key)}
        remove={()=>setDialog({type:'remove',entry:libraryEntry(watching.book)})}/>
    </Suspense>}
    {story && <Suspense fallback={<div className="shell" role="status"><Spinner/> 正在展开书页…</div>}>
      <NovelReader key={story.book.key} {...story} dark={prefs.dark} leave={leave} record={recordProgress}
        saved={data.favorites.includes(story.book.key)} favorite={()=>favorite(story.book.key)}/>
    </Suspense>}
    {dialog?.type === 'import' && <ImportDialog initial={dialog.state} close={dismiss} opened={b => {
      if (('video' in b || 'novel' in b || !b.comic.trailer) && view==='store' && !listedByKey.has(b.key)) go('shelf')
      enter(b)
    }} guide={() => go('guide')}/>}
    {loading && <Modal title="正在读取作品" close={() => {
      cancel(); setHomeReady(true)
      if (location.search.includes('repo=')) {history.replaceState(null, '', homeLink('shelf'));setView('shelf')}
    }} variant="pending"><p><Spinner/>连接 GitHub 仓库…</p></Modal>}
    {dialog?.type === 'clear' && <Modal title="清空阅读历史？" close={dismiss}>
      <p>所有作品的阅读进度、前情回看与已读范围都会重置。书架、收藏、书签、路线和订阅会保留。</p>
      <div className="modal-actions">
        <button className="secondary" onClick={dismiss}>取消</button>
        <button className="primary" onClick={() => {clearVisits();setData({...data, marks:{}}); dismiss()}}>确认清空</button>
      </div>
    </Modal>}
    {dialog?.type === 'share' && <Share close={dismiss} url={dialog.url} first={dialog.url} pitch={dialog.pitch} novel={dialog.novel}/>}
    {dialog?.type === 'unavailable' && <Modal title="暂时无法打开作品" close={dismiss}>
      <p>《{dialog.entry.title}》暂时无法读取。书目和你的阅读记录都还在。</p>
      <p>{dialog.error}</p>
      <div className="modal-actions">
        {dialog.options.info && (data.entries.some(e=>e.key===dialog.entry.key)||data.favorites.includes(dialog.entry.key)) &&
          <button className="secondary" onClick={() => setDialog({type:'remove', entry:dialog.entry})}>移出书架</button>}
        {dialog.entry.source.kind==='github'&&<a className="secondary" href={sourcePage(dialog.entry.source)}
          target="_blank" rel="noreferrer"><ExternalLink size={16}/>查看原仓库</a>}
        <button className="primary" onClick={() => {
          dismiss()
          if (dialog.retryUrl) history.replaceState(null,'',dialog.retryUrl)
          void open(dialog.entry.source,dialog.options)
        }}>重试</button>
      </div>
    </Modal>}
    {dialog?.type === 'remove' && <Modal title="从书架移除？" close={dismiss}>
      <p>将清除《{dialog.entry.title}》在本机的书架记录、收藏、进度、书签、路线、订阅、私人批注和个人配音。请先导出想保留的批注与配音包。原文件不会改变。</p>
      <div className="modal-actions">
        <button className="secondary" onClick={dismiss}>取消</button>
        <button className="primary" onClick={() => remove(dialog.entry)}>移除作品</button>
      </div>
    </Modal>}
    {details && info && entry && <Modal key={details.key} title="作品详情" close={dismiss} variant="info-dialog">
      <div className="info-main">
        <div className="info-cover"><Cover url={coverUrl(entry,cache.current,true)} title={info.title}/></div>
        <div>
          <h3>{info.title}</h3>
          <p>{[info.author, lengthLabel(entry), isNovel ? '小说' : entry.pages + ' 页'].filter(Boolean).join(' · ')}</p>
          <div className="info-tags">{info.tags.map((tag,i) => <span key={i}>{tag}</span>)}</div>
          <div className="info-actions">
            <button className="primary" onClick={() => enter(details)}>
              <BookOpen size={17}/>{mark?.finished ? entry.status==='ongoing'?'查看更新':'重新阅读' : mark ? '继续阅读' : '开始阅读'}
            </button>
            <IconButton label={saved ? '取消收藏' : isNovel?'收藏小说':'收藏漫画'} aria-pressed={saved} onClick={() => favorite(details.key)}>
              <Bookmark fill={saved ? 'currentColor' : 'none'}/>
            </IconButton>
            {details.source.kind !== 'local' && <IconButton label={isNovel?'分享小说':'分享漫画'} onClick={() => setDialog({type: 'share', novel:!!isNovel,
              url:'novel' in details?novelLink(details,{chapter:0,paragraph:0,offset:0,language:''},location.href):readerLink(details.source, start, location.href)})}><Share2/></IconButton>}
          </div>
        </div>
      </div>
      <Credits work={info}/>
      {info.description && <p className="description">{info.description}</p>}
      {mark&&details.source.kind!=='local'&&<Suspense fallback={null}>
        <BeforeReading book={details} prefs={prefs}/>
      </Suspense>}
      {languages.length > 0 && <div className="info-languages">
        <span><Languages size={16}/>翻译</span>
        {languages.map(l => <button key={l.code} lang={l.code} dir="auto"
          onClick={() => enter(details, undefined, false, l.code)}>{l.name}</button>)}
      </div>}
      {(entry.key==='sample/wind' || entry.key==='sample/wind-text') &&
        <button className="link companion" onClick={()=>open({kind:'sample',id:isNovel?'wind':'wind-text'})}>
          <BookOpen size={16}/>{isNovel?'看漫画版':'读小说版'}<ChevronRight size={15}/></button>}
      <SupportPanel book={details}/>
      <h4>章节目录</h4>
      <div className="chapter-list">
        {info.chapters.map((ch,i) => <button key={i} onClick={() => enter(details,{chapter:i,page:0})}>
          <span>{isNovel?ch.title:chapterLabel(ch.title,i)}</span><small>{'pages' in ch?ch.pages.length+' 页':'第 '+(i+1)+' 章'}</small>
          {mark?.chapter === i ? <Check className="accent" size={16}/> : <ChevronRight size={16}/>}
        </button>)}
      </div>
      <div className="info-bottom">
        {details.source.kind === 'github' && <a href={sourcePage(details.source)} target="_blank" rel="noreferrer"><ExternalLink size={15}/>原仓库</a>}
        {details.source.kind === 'sample' && <span>星页邮局原创示例 · AI 辅助创作</span>}
        {(saved || mark || data.entries.some(e=>e.key===details.key)) &&
          <button onClick={() => setDialog({type:'remove', entry:entry})}><Trash2 size={15}/>移出书架</button>}
      </div>
    </Modal>}
    {toast && <div role="status" className="toast">{toast}</div>}
  </>
}
