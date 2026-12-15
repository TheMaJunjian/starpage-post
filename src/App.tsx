import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BookOpen, Bookmark, Check, ChevronRight, ExternalLink, Languages, Share2, Trash2 } from 'lucide-react'
import { describe, message, positionFor, resumePosition, sourceKey, type Book, type Edition, type Entry, type Position, type RepoSource, type Source } from './model.ts'
import { availableLanguages, resolveEdition } from './editions.ts'
import { chapterLabel, coverUrl, lengthLabel, listedByKey, loadPreferences, loadShelf, sampleByKey, saveShelf, trailerDemo, writeSaved } from './library.ts'
import { introductionLink, loadRepo, PickDirectory, readerLink, sourceFromQuery, sourcePage } from './sources.ts'
import { trailerPitch } from './trailer.ts'
import { Footer, Header, Shelf, type View } from './Shelf.tsx'
import { SupportPanel } from './SupportPanel.tsx'
import { ImportDialog } from './ImportDialog.tsx'
import { Guide } from './Guide.tsx'
import { Reader } from './Reader.tsx'
import { TrailerPage } from './TrailerPage.tsx'
import { Cover, IconButton, Modal, Share, Spinner } from './ui.tsx'

type ImportState = {source?: RepoSource; choices?: string[]; error?: string; local?: boolean}
type Reading = {book: Book; pos: Position; edition: Edition}
type Dialog = {type: 'import'; state?: ImportState} | {type: 'info'; book: Book} | {type: 'clear'} |
  {type: 'share'; url: string; pitch?: string} | {type: 'remove'; entry: Entry} | {type: 'unavailable'; entry: Entry; error: string}

const CheckPage = lazy(()=>import('./CheckPage.tsx'))
const TrailerStudio = lazy(()=>import('./TrailerStudio.tsx'))
const start = {chapter: 0, page: 0}
const homeLink = (view: View) => window.location.pathname + (view === 'store' ? '' : '?view=' + view)
function viewName(params: URLSearchParams): View {
  const view = params.get('view')
  return view === 'history' || view === 'guide' || view === 'check' || view === 'studio' || view === 'shelf' ? view : 'store'
}

export function App() {
  const [prefs, setPrefs] = useState(loadPreferences)
  const [data, setData] = useState(loadShelf)
  const [view, setView] = useState<View>(() => viewName(new URLSearchParams(location.search)))
  const [reading, setReading] = useState<Reading>()
  const [storeKey,setStoreKey]=useState(0)
  const [preview, setPreview] = useState<Book>()
  const [dialog, setDialog] = useState<Dialog>()
  const [loading, setLoading] = useState(false)
  const [homeReady, setHomeReady] = useState(() => {
    const q = new URLSearchParams(location.search)
    return !q.has('sample') && !q.has('local') && !q.has('repo')
  })
  const [toast, setToast] = useState('')
  const cache = useRef(new Map(sampleByKey))
  const request = useRef<AbortController | null>(null)
  const shelfTop = useRef(0)
  const latest = useRef(data)
  latest.current = data

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = prefs.dark ? 'dark' : 'light'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', prefs.dark ? '#1c1d1f' : '#faf9f6')
  }, [prefs.dark])
  useEffect(() => {
    const book = reading?.book ?? preview
    const title = book?.source.kind === 'local' ? '本地试读' :
      book ? book.comic.title + (book.comic.trailer ? ' · 漫画预告' : '') :
      view === 'studio' ? '制作漫画预告' : view === 'guide' ? '创作指南' : view === 'check' ? '发布前检查' : view === 'history' ? '阅读历史' : view === 'shelf' ? '我的书架' : ''
    document.title = title ? title + ' · 爱漫邮局' : '爱漫邮局 AimanPost · AI 漫画发布与阅读'
  }, [reading?.book, preview, view])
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
    cancel()
    if (next === 'trailer') { showPreview(trailerDemo); return }
    dismiss(); setHomeReady(true); setReading(undefined); setPreview(undefined); setView(next)
    if (next==='store') setStoreKey(n=>n+1)
    if (location.pathname + location.search !== homeLink(next)) history.pushState(null, '', homeLink(next))
    shelfTop.current = 0
    window.scrollTo(0, 0)
  }
  function favorite(key: string) {
    setData(d => ({ ...d, favorites: d.favorites.includes(key) ?
      d.favorites.filter(k => k !== key) : [key, ...d.favorites] }))
  }
  function remove(b: Entry) {
    cache.current.get(b.key)?.release?.()
    if (b.source.kind!=='sample') cache.current.delete(b.key)
    setData(d => {
      const marks = { ...d.marks }
      delete marks[b.key]
      return { entries: d.entries.filter(e => e.key !== b.key), marks, favorites: d.favorites.filter(k => k !== b.key) }
    })
    dismiss()
    if (preview?.key === b.key) go('shelf')
    setToast('已从书架移除')
  }
  function remember(book: Book) {
    cache.current.set(book.key, book)
    if (book.source.kind !== 'sample') {
      setData(d => ({...d, entries: [describe(book), ...d.entries.filter(e => e.key !== book.key)]}))
    }
  }
  const record = useCallback((book: Book, pos: Position, edition: Edition) => {
    const {chapter, page} = pos
    const ch = book.comic.chapters[chapter]
    const finished = chapter === book.comic.chapters.length - 1 && page === ch.pages.length - 1
    setData(d => ({...d,
      entries:book.source.kind==='sample' && !d.entries.some(e=>e.key===book.key)?[describe(book),...d.entries]:d.entries,
      marks: {...d.marks, [book.key]: { ...pos, edition, updated: Date.now(), finished,
      src: ch.pages[page].src, chapterTitle: ch.title }}}))
  }, [])
  // Opening an introduction must not mark a page as read or share a late reveal.
  function showPreview(book:Book, fromUrl=false) {
    const url = readerLink(book.source, undefined, location.href)
    if (fromUrl) history.replaceState(history.state, '', url)
    else if (url !== location.href) history.pushState(null, '', url)
    remember(book); dismiss(); setReading(undefined); setHomeReady(true); setPreview(book)
    window.scrollTo(0,0)
  }
  function enter(book: Book, target?: Position, fromUrl = false, language?: string) {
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
    } else history.replaceState(query.get('quality')==='lite'?{...history.state,lite:true}:history.state, '', url)
    setReading({book, pos, edition})
    record(book, pos, edition)
  }
  function move(pos: Position, changed?: Edition) {
    if (!reading) return
    const {book} = reading
    const edition = changed ?? reading.edition
    setReading({book, pos, edition})
    record(book, pos, edition)
    history.replaceState(history.state, '', readerLink(book.source, pos, location.href, edition))
  }
  function leave() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    if (history.state?.fromShelf) history.back()
    else if (reading?.book.comic.trailer) showPreview(reading.book,true)
    else {
      history.replaceState(null, '', homeLink('shelf'))
      setHomeReady(true)
      setView('shelf')
      setReading(undefined)
      window.scrollTo(0,0)
    }
  }

  async function open(source: Source, options: { target?: Position; fromUrl?: boolean; info?: boolean } = {}) {
    cancel()
    const job = new AbortController()
    request.current = job
    try {
      let book = cache.current.get(sourceKey(source))
      if (source.kind === 'github' && (!book || (!options.info && !options.fromUrl))) {
        setLoading(true)
        book = await loadRepo(source, job.signal)
      }
      if (job.signal.aborted) return
      if (!book) throw new Error(source.kind === 'local' ? '本地文件只在本次打开时有效，请重新选择文件夹。' : '这部示例漫画不存在。')
      if (options.info && !book.comic.trailer) {
        cache.current.set(book.key, book)
        setDialog({type: 'info', book})
      } else enter(book, options.target, options.fromUrl)
    } catch (e) {
      if (job.signal.aborted) return
      setHomeReady(true)
      if (options.fromUrl) { history.replaceState(null, '', homeLink('shelf')); setView('shelf') }
      const key=sourceKey(source)
      const entry = latest.current.entries.find(item => item.key===key) ||
        (latest.current.favorites.includes(key) ? listedByKey.get(key):undefined)
      if (options.info && entry) {
        setDialog({type:'unavailable', entry, error: message(e)})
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
      cancel(); dismiss(); setPreview(undefined)
      const q = new URLSearchParams(location.search)
      try {
        const source = sourceFromQuery(q)
        if (source) {
          const target = q.has('ch') || q.has('page') ?
            {chapter: Number(q.get('ch') || '1') - 1, page: Number(q.get('page') || '1') - 1} : undefined
          void open(source, {target, fromUrl: true})
        } else {
          if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
          setHomeReady(true)
          setReading(undefined)
          setView(viewName(q))
          if (viewName(q)!=='guide' || !['#support','#catalog'].includes(location.hash)) {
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
  const languages = details ? availableLanguages(details.comic) : []
  const saved = details ? data.favorites.includes(details.key) : false
  const mark = details ? data.marks[details.key] : undefined
  const showHome = !reading
  return <>
    {homeReady && <div hidden={!showHome}>
      <Header view={preview ? 'trailer' : view} go={go} dark={prefs.dark} setDark={() => setPrefs({...prefs, dark: !prefs.dark})} add={add}/>
      {preview ? <TrailerPage key={preview.key} book={preview} mark={data.marks[preview.key]}
        read={(pos,lang)=>enter(preview,pos,false,lang)} go={go}
        saved={data.favorites.includes(preview.key)} favorite={()=>favorite(preview.key)}
        remove={()=>setDialog({type:'remove',entry:describe(preview)})}
        share={()=>setDialog({type:'share',url:introductionLink(preview.source,location.href),pitch:trailerPitch(preview.comic)})}/> :
        view === 'studio' ? <Suspense fallback={<div className="shell" role="status"><Spinner/> 正在加载预告指南…</div>}>
          <TrailerStudio go={go} add={addLocal} read={open}/>
        </Suspense> : view === 'check' ? <Suspense fallback={<div className="shell" role="status"><Spinner/> 正在加载检查工具…</div>}>
        <CheckPage guide={()=>go('guide')} open={book=>enter(book)}/>
      </Suspense> : view === 'guide' ? <Guide add={addLocal} read={open} check={()=>go('check')}/> :
        <Shelf key={view+storeKey} data={data} cache={cache.current} view={view} layout={prefs.layout}
          quality={prefs.quality} setQuality={quality=>setPrefs({...prefs,quality})}
          setLayout={layout => setPrefs({...prefs, layout})} go={go} read={open} add={add}
          clear={() => setDialog({type: 'clear'})} favorite={favorite}
          details={(entry: Entry) => void open(entry.source, {info: true})} />}
      <Footer go={go}/>
    </div>}
    {reading && <Reader key={reading.book.key} {...reading} backToStore={history.state?.fromStore} prefs={prefs} setPrefs={setPrefs} leave={leave}
      move={move} saved={data.favorites.includes(reading.book.key)} favorite={() => favorite(reading.book.key)}/>}
    {dialog?.type === 'import' && <ImportDialog initial={dialog.state} close={dismiss} opened={b => {
      if (!b.comic.trailer && view==='store' && !listedByKey.has(b.key)) go('shelf')
      enter(b)
    }} guide={() => go('guide')}/>}
    {loading && <Modal title="正在读取漫画" close={() => {
      cancel(); setHomeReady(true)
      if (location.search.includes('repo=')) {history.replaceState(null, '', homeLink('shelf'));setView('shelf')}
    }} variant="pending"><p><Spinner/>连接 GitHub 仓库…</p></Modal>}
    {dialog?.type === 'clear' && <Modal title="清空阅读历史？" close={dismiss}>
      <p>所有漫画的阅读进度都会重置，书架和收藏会保留。</p>
      <div className="modal-actions">
        <button className="secondary" onClick={dismiss}>取消</button>
        <button className="primary" onClick={() => {setData({...data, marks:{}}); dismiss()}}>确认清空</button>
      </div>
    </Modal>}
    {dialog?.type === 'share' && <Share close={dismiss} url={dialog.url} first={dialog.url} pitch={dialog.pitch}/>}
    {dialog?.type === 'unavailable' && <Modal title="暂时无法打开作品" close={dismiss}>
      <p>{dialog.error}</p>
      <div className="modal-actions">
        <button className="secondary" onClick={() => setDialog({type:'remove', entry:dialog.entry})}>移出书架</button>
        <button className="primary" onClick={() => { dismiss(); void open(dialog.entry.source, {info:true}) }}>重试</button>
      </div>
    </Modal>}
    {dialog?.type === 'remove' && <Modal title="从书架移除？" close={dismiss}>
      <p>将清除《{dialog.entry.title}》在本机的书架记录、收藏和进度。原文件不会改变。</p>
      <div className="modal-actions">
        <button className="secondary" onClick={dismiss}>取消</button>
        <button className="primary" onClick={() => remove(dialog.entry)}>移除作品</button>
      </div>
    </Modal>}
    {details && <Modal key={details.key} title="作品详情" close={dismiss} variant="info-dialog">
      <div className="info-main">
        <div className="info-cover"><Cover url={coverUrl(describe(details),cache.current,true)} title={details.comic.title}/></div>
        <div>
          <h3>{details.comic.title}</h3>
          <p>{[details.comic.author, lengthLabel(describe(details)), describe(details).pages + ' 页'].filter(Boolean).join(' · ')}</p>
          <div className="info-tags">{details.comic.tags.map((tag,i) => <span key={i}>{tag}</span>)}</div>
          <div className="info-actions">
            <button className="primary" onClick={() => enter(details)}>
              <BookOpen size={17}/>{mark?.finished ? '重新阅读' : mark ? '继续阅读' : '开始阅读'}
            </button>
            <IconButton label={saved ? '取消收藏' : '收藏漫画'} aria-pressed={saved} onClick={() => favorite(details.key)}>
              <Bookmark fill={saved ? 'currentColor' : 'none'}/>
            </IconButton>
            {details.source.kind !== 'local' && <IconButton label="分享漫画" onClick={() => setDialog({type: 'share',
              url: readerLink(details.source, start, location.href)})}><Share2/></IconButton>}
          </div>
        </div>
      </div>
      {details.comic.description && <p className="description">{details.comic.description}</p>}
      {languages.length > 0 && <div className="info-languages">
        <span><Languages size={16}/>翻译</span>
        {languages.map(l => <button key={l.code} lang={l.code} dir="auto"
          onClick={() => enter(details, undefined, false, l.code)}>{l.name}</button>)}
      </div>}
      <SupportPanel book={details}/>
      <h4>章节目录</h4>
      <div className="chapter-list">
        {details.comic.chapters.map((ch,i) => <button key={i} onClick={() => enter(details,{chapter:i,page:0})}>
          <span>{chapterLabel(ch.title,i)}</span><small>{ch.pages.length} 页</small>
          {mark?.chapter === i ? <Check className="accent" size={16}/> : <ChevronRight size={16}/>}
        </button>)}
      </div>
      <div className="info-bottom">
        {details.source.kind === 'github' && <a href={sourcePage(details.source)} target="_blank" rel="noreferrer"><ExternalLink size={15}/>原仓库</a>}
        {details.source.kind === 'sample' && <span>爱漫邮局原创示例 · AI 辅助绘制</span>}
        {(saved || mark || data.entries.some(e=>e.key===details.key)) &&
          <button onClick={() => setDialog({type:'remove', entry:describe(details)})}><Trash2 size={15}/>移出书架</button>}
      </div>
    </Modal>}
    {toast && <div role="status" className="toast">{toast}</div>}
  </>
}
