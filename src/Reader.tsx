import { Credits } from './Credits.tsx'
import { OfflineDownload } from './OfflineDownload.tsx'
import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type TouchEvent } from 'react'
import {
  Archive, ArrowLeft, ArrowRight, BookOpen, Bookmark, Check, ChevronDown, ChevronLeft, ChevronRight,
  BookOpenText, Columns2, Download, ExternalLink, GalleryVertical, ImageOff, Languages, Library, List, Maximize, Minimize, Minus,
  MessageCircle, MessageSquarePlus, MessagesSquare, PanelsTopLeft, PanelTopOpen, Plus, RefreshCw, Scan, Settings2, Share2, Square, ZoomIn,
} from 'lucide-react'
import { artEntry, focusOf, guidedEdge, guidedTurn, linkedSteps, sceneRegions, setArtPace, spotlightEntry, switchFocus, type Focus } from './guided.ts'
import { SceneButton, SceneDialog, SceneZones, type SceneSelection, type ShowScene } from './SceneText.tsx'
import { GuidedStage } from './GuidedStage.tsx'
import { adjacent, allowsPostcard, clamp, describe, positionFor, serialize, type Book, type Edition, type Position } from './model.ts'
import { availableLanguages, displayPage, resolveEdition } from './editions.ts'
import { useQuality } from './useQuality.ts'
import { byteLabel, type LiteImages } from './lite.ts'
import { Caption, TranslationChoices } from './Translations.tsx'
import { chapterLabel, download, lengthLabel, type Preferences } from './library.ts'
import { introductionLink, readerLink, sourcePage } from './sources.ts'
import { IconButton, Modal, Share, Spinner } from './ui.tsx'
import { PublishDialog } from './PublishDialog.tsx'
import { SupportPanel } from './SupportPanel.tsx'
import { FilmDestination } from './TrailerPage.tsx'
import { trailerLabel, trailerPitch } from './trailer.ts'
import type { CardProps } from './PostcardDialog.tsx'
import { useNotebook, useComicVisit } from './useNotebook.ts'
import { comicLocation, pageLabel, extraChapter } from './comicLabels.ts'
import { comicSpot, hasRead, spotLabel, type Spot } from './notebook.ts'
import { NoteBar } from './NoteBar.tsx'
import { guideHere } from './guideAccess.ts'
import { Magnifier } from './Magnifier.tsx'
import { ClipBar, ClipDialog } from './ComicClips.tsx'
import type { Clip } from './video.ts'
import { ComicDub } from './DubBar.tsx'
import { usePrivateLibrary } from './usePrivateLibrary.ts'
import { comicChoices,anchorId } from './readerAnchors.ts'
const InteractionDialog=lazy(()=>import('./InteractionDialog.tsx'))
const NotebookTools=lazy(()=>import('./NotebookTools.tsx'))

const readingModes = [
  {id:'page', label:'整页', description:'看完整页面，可缩放或切到条漫', icon:Square},
  {id:'panels', label:'逐格', description:'按顺序放大原页中的画格', icon:PanelsTopLeft},
  {id:'transcript', label:'原图逐句', description:'原有气泡保留，按文字稿看字幕、听读和高亮', icon:MessagesSquare},
  {id:'dialogue', label:'旁读', description:'看原画，点按逐句显示气泡', icon:MessageCircle},
  {id:'linked', label:'逐句跟读', description:'读完当前格的对白，再进入下一格', icon:MessagesSquare},
] as const

const FeedbackDialog=lazy(()=>import('./FeedbackDialog.tsx'))
const PostcardDialog=lazy(()=>import('./PostcardDialog.tsx'))

type ReaderProps = {
  book: Book
  backToStore?: boolean
  pos: Position
  edition: Edition
  prefs: Preferences
  setPrefs: (prefs: Preferences) => void
  move: (pos: Position, edition?: Edition, temporary?:boolean) => void
  leave: () => void
  saved: boolean
  favorite?: () => void
  proof?: boolean | 'inspect'
}
type Panel = 'personal' | 'tools' | 'routes' | 'feedback' | 'chapters' | 'settings' | 'share' | 'finish' | 'publish' | 'languages' | {clip:Clip} | {scene:SceneSelection} | Omit<CardProps,'close'|'back'>

// Anchor the line the reader is looking at to its position within a page.
// Browsers differ in how they adjust scrollTop when a long strip reflows.
const focusLine = 0.42
function stripPosition(view: HTMLElement, item: HTMLElement) {
  const {offsetTop: top, offsetHeight: height, offsetWidth: width} = item
  const offset = view.scrollTop - top
  const fraction = Math.abs(offset) < 1 ? null :
    Math.max(0, Math.min(1,(offset + view.clientHeight * focusLine) / Math.max(1,height)))
  return {item, top, height, width, viewportHeight: view.clientHeight, fraction}
}

const Sheet = memo(function Sheet({book, chapter, page, strip, edition, broken, failedArt, lite, images, original, showScene}: {
  lite:boolean; images?:LiteImages; original:()=>void; showScene:ShowScene
  book: Book; chapter: number; page: number; strip: boolean
  edition: Edition; broken: ReadonlySet<string>; failedArt: (path:string) => void
}) {
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading')
  const [retry, setRetry] = useState(0)
  const [slow, setSlow] = useState(false)
  const [visible, setVisible] = useState(!strip)
  const [ratio, setRatio] = useState(2/3)
  const frame = useRef<HTMLDivElement>(null)
  const originalPage=book.comic.chapters[chapter].pages[page]
  const item = displayPage(originalPage, edition, broken)
  const [displayOnly,setDisplayOnly]=useState(false)
  const cors=!displayOnly && book.source.kind==='github' && allowsPostcard(book.comic,item.translated?item.translation:originalPage)
  useEffect(() => {
    if (!strip || typeof IntersectionObserver === 'undefined') { setVisible(true); return }
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting)
    }, { root: frame.current?.closest('.viewport'), rootMargin: lite?'8% 0px':'110% 0px' })
    observer.observe(frame.current!)
    return () => observer.disconnect()
  }, [strip,lite])
  const src = visible ? (lite ? images?.get(item.src)?.url : book.image(item.src)) || '' : ''
  const url = retry > 0 && !src.startsWith('blob:') ? src + '?retry=' + retry : src
  useEffect(() => {
    if (state !== 'loading' || !visible) return
    const timer = setTimeout(() => setSlow(true), 12_000)
    return () => clearTimeout(timer)
  }, [state, visible, retry])
  const reload = () => { setSlow(false); setState('loading'); setRetry(n => n+1) }
  const regions=!item.translated && originalPage.sceneText
  return <div ref={frame} className={'sheet ' + state+(regions?' has-scene':'')} data-page={page} style={strip ? {aspectRatio: ratio} : {}}>
    {src && state !== 'error' && <img key={String(cors)+retry} crossOrigin={cors?'anonymous':undefined} src={url} alt={item.alt || `第 ${page + 1} 页`}
      lang={item.translated ? edition.language : book.comic.language}
      draggable={false} decoding="async" referrerPolicy="no-referrer" fetchPriority={strip ? 'auto' : 'high'}
      onLoad={e => {
        const img = e.currentTarget
        if (strip||regions) setRatio(img.naturalWidth / img.naturalHeight)
        if (!strip) {
          const next = adjacent(book.comic,{chapter, page},1)
          // External repositories can contain multi-megabyte PNGs. Fetch only the requested page.
          if (next && !lite && book.source.kind==='sample') {
            const ahead = new Image()
            ahead.referrerPolicy = 'no-referrer'
            ahead.fetchPriority = 'low'
            const following = book.comic.chapters[next.chapter].pages[next.page]
            ahead.src = book.image(displayPage(following, edition, broken).src)
          }
        }
        setState('ok')
      }} onError={() => {
        // A host may permit reading without permitting canvas export.
        if (cors) setDisplayOnly(true)
        else if (item.translated) failedArt(item.src)
        else setState('error')
      }}/>}
    {regions && src && state==='ok' && <SceneZones regions={regions} style={{aspectRatio:ratio,'--scene-ratio':ratio} as CSSProperties}
      open={id=>showScene(page,id)}/>}
    {visible && state === 'loading' && <div className="sheet-loading" role="status" aria-label="加载漫画页">
      <Spinner/>{slow && <>
        <span>图片仍在加载，可以继续等待或重试。</span>
        <button onClick={e => {e.stopPropagation();reload()}}><RefreshCw size={16}/>重试</button>
      </>}
    </div>}
    {state === 'error' && <div className="sheet-error" role="alert" onClick={e => e.stopPropagation()}>
      <ImageOff size={34}/>
      <strong>第 {page + 1} 页加载失败</strong>
      <code>{item.src}</code>
      {lite && <button onClick={original}>切换到原图</button>}
      <span>请检查网络、图片路径和格式，或继续阅读下一页。</span>
      <button onClick={reload}><RefreshCw size={16}/>重新加载</button>
      {book.source.kind==='github'&&<a className="link" target="_blank" rel="noreferrer" href={sourcePage(book.source)}>查看原仓库</a>}
    </div>}
  </div>
})

export function Reader({book, pos, edition, prefs, setPrefs, move:advance, leave, saved, favorite, backToStore, proof}: ReaderProps) {
  const notes=useNotebook(book,!proof)
  const at=comicSpot(book,pos,edition)
  const library=usePrivateLibrary(book,!proof)
  const choices=comicChoices(book,at)
  const personal=choices.map(p=>library.items.get(anchorId(p))).find(e=>e?.ink||e?.note)
  const interact=()=>{window.dispatchEvent(new Event('starpage:dub'));setPanel('personal')}
  const [lens,setLens]=useState(false)
  const [paired,setPaired]=useState(false)
  function move(target:Position,ed?:Edition){advance(target,ed,!!notes.held.current)}
  const quality=useQuality(book,prefs,setPrefs,proof?book.comic.chapters[pos.chapter].pages[pos.page]:undefined)
  const {lite,images}=quality
  const fixed=lite?history.state?.liteRef:'original'
  const entry=useMemo(()=>describe(book),[book])
  const original=useCallback(()=>quality.choose(false),[quality.choose])
  const [panel, setPanel] = useState<Panel>()
  const [sceneLanguage,rememberSceneLanguage]=useState('')
  const [immersive, setImmersive] = useState(false)
  const [full, setFull] = useState(!!document.fullscreenElement)
  const [zoom, setZoom] = useState(100)
  const [rtl, setRtl] = useState(book.comic.direction === 'rtl')
  const [pageInput, setPageInput] = useState(String(pos.page + 1))
  const languages = useMemo(() => availableLanguages(book.comic), [book])
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set())
  const failedArt = useCallback((path: string) => setBroken(paths => new Set(paths).add(path)), [])
  const retryArt = (path: string) => setBroken(paths => {
    const rest = new Set(paths)
    rest.delete(path)
    return rest
  })
  const viewport = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const pointer = useRef<{x: number; y: number} | undefined>(undefined)
  const suppress = useRef(0)
  const scrollFrame = useRef(0)
  const readingScroll = useRef(-1)
  const anchor = useRef<ReturnType<typeof stripPosition> | undefined>(undefined)
  const {chapter: c, page: p} = pos
  const ch = book.comic.chapters[c]
  const page = ch.pages[p]
  const named=extraChapter(ch.title)||page.episode!==undefined||!!page.title
  const locationTitle=comicLocation(ch.title,c,page,p)
  const focus=focusOf(page,pos)
  // Remember a chosen mode across pages that cannot offer it, e.g. a linked
  // sheet followed by a single illustration with only a transcript.
  const preferred=useRef(pos.focus)
  const guided=focus!=='page'
  const spotlight=focus==='spotlight'
  const current = displayPage(page, edition, broken)
  const guide=proof?[]:guideHere(book,notes.data,at).filter(v=>v.kind!=='detail'||current.src===page.src)
  const surface=useRef<HTMLElement>(null)
  const regions=guided?sceneRegions(page,pos):page.sceneText
  const showScene=useCallback<ShowScene>((index,id,subset)=>{
    if (id && Date.now()<suppress.current) return
    const item=ch.pages[index]
    if (!item?.sceneText || subset?.length===0) return
    const frame=surface.current?.querySelector<HTMLElement>('.sheet[data-page="'+index+'"],.guided-frame')??null
    setPanel({scene:{page:subset?{...item,sceneText:subset}:item,index,id,surface:frame}})
  },[ch])
  const sheetProps = {book, chapter:c, edition, broken, failedArt,lite,images,original,showScene}
  const asset=images?.get(current.src)
  const artKey=lite?'lite:':'original:'
  const total = ch.pages.length
  const spread=paired&&!guided&&total>1
  const companion=spread&&p+1<total?comicSpot(book,{chapter:c,page:p+1,focus:'page'},edition):undefined
  useComicVisit(surface,notes,at,companion,!proof&&!panel)
  const strip = !spread && !(proof && lite) && (prefs.mode ?? book.comic.mode) === 'scroll'
  const width = !spread && prefs.fit === 'width'
  const percent = total < 2 ? 100 : (p / (total - 1)) * 100
  const prev = adjacent(book.comic, pos, -1)
  const next = adjacent(book.comic, pos, 1)
  const direct = book.source.kind !== 'local'
  const trailer=book.comic.trailer
  const teaching=['sample/ferry','sample/ferry-pages','sample/printed'].includes(book.key)
  const lesson=book.key==='sample/printed'?'?view=guide#printed':'?view=guide#dialogue'
  const intro=trailer && direct ? introductionLink(book.source,location.href) : undefined
  const back=proof?'返回标注':trailer?'返回电影简介':backToStore?'返回书城':'返回书架'
  const close = () => setPanel(undefined)
  function goSpot(s:Spot){
    const to=positionFor(book.comic,s)
    setPaired(false);setLens(false);setImmersive(false)
    preferred.current=to.focus
    cancelAnimationFrame(scrollFrame.current)
    readingScroll.current=-1
    move(to,resolveEdition(book.comic,{language:s.language||'',images:s.images}))
    close()
  }
  const feedback=<button className="link reader-feedback" onClick={()=>setPanel('feedback')}>
    <MessageSquarePlus size={16}/>{book.comic.feedback===false?'阅读器报错':'反馈问题'}
  </button>
  const hasCard=!guided && direct && allowsPostcard(book.comic,current.translated?current.translation:page) && (!lite || !!asset)
  function createCard() {
    if (!hasCard) return
    const image=viewport.current?.querySelector<HTMLImageElement>('.sheet.ok[data-page="'+p+'"] img')??null
    setPanel({image,lite,credit:{
      title:book.comic.title,author:book.comic.author,chapter:c+1,page:p+1,
      location:entry.volumes||named?locationTitle:undefined,
      url:readerLink(book.source,pos,location.href,edition,!!asset,fixed),
    }})
  }
  function changeEdition(next: Edition) {
    cancelAnimationFrame(scrollFrame.current)
    readingScroll.current = -1
    setImmersive(false)
    if (next.language!==edition.language) rememberSceneLanguage('')
    const entry=page.translations?.[next.language]
    const sceneOnly=entry?.sceneText&&!entry.lines&&!entry.text
    const fullPage=guided&&!spotlight&&next.language&&(next.images||(!entry?.lines&&!sceneOnly))
    if (fullPage) preferred.current='page'
    move(fullPage?switchFocus(page,pos,'page'):pos,next)
    close()
  }
  function changeFocus(mode:Focus) {
    setPaired(false);setLens(false)
    preferred.current=mode
    cancelAnimationFrame(scrollFrame.current)
    readingScroll.current=-1
    setImmersive(false)
    setZoom(100)
    move(switchFocus(page,pos,mode))
    close()
  }
  function jump(target: Position) {
    readingScroll.current = -1
    if(preferred.current==='transcript'&&!target.focus&&book.comic.chapters[target.chapter].pages[target.page].transcript){
      target=guidedEdge(book.comic.chapters[target.chapter].pages[target.page],{...target,focus:'transcript'},false)
    }else if (preferred.current==='spotlight'&&!target.focus) {
      const dest=book.comic.chapters[target.chapter].pages[target.page]
      target=spotlightEntry(dest,{...target,pace:pos.pace})
    } else if (pos.pace && !target.pace) {
      // Direct chapter and page jumps have no line anchor yet.
      const dest=book.comic.chapters[target.chapter].pages[target.page]
      target=artEntry(dest,{...target,focus:target.focus??preferred.current??pos.focus})
    }
    move(target)
    close()
    if (target.chapter === c && target.page === p) scrollToPage(p)
  }
  function turn(delta: 1 | -1) {
    if(spread){
      const step=delta===1?2:-2
      if(delta===1&&p+step>=total){
        if(c+1<book.comic.chapters.length)jump({chapter:c+1,page:0,focus:'page'})
        else setPanel('finish')
      }else if(delta===-1&&p===0){
        if(c>0)jump({chapter:c-1,page:Math.max(0,book.comic.chapters[c-1].pages.length-2),focus:'page'})
      }else jump({chapter:c,page:Math.max(0,p+step),focus:'page'})
      return
    }
    const destination = delta === 1 ? next : prev
    const target=guidedTurn(page,pos,delta,destination&&{
      pos:pos.pace||preferred.current==='spotlight'||preferred.current==='transcript'?{...destination,focus:preferred.current}:destination,
      page:book.comic.chapters[destination.chapter].pages[destination.page],
    })
    if (target) jump(target)
    else if (delta === 1) setPanel('finish')
  }
  function toPage(index: number) {
    jump({chapter:c,page:clamp(index,total-1),...(pos.focus==='page'&&{focus:'page'})})
  }
  function scrollToPage(page: number) {
    const view = viewport.current
    if (!view) return
    cancelAnimationFrame(scrollFrame.current)
    const item = strip ? content.current?.children[page] as HTMLElement | undefined : undefined
    view.scrollTop = item ? item.offsetTop : 0
    view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2
    anchor.current = item ? stripPosition(view, item) : undefined
  }
  const restorePosition = useCallback(() => {
    const a = anchor.current
    const view = viewport.current
    if (!a || !view) return
    // Switching artwork replaces the image and its container, but keeps the page index.
    const item = a.item.isConnected ? a.item :
      content.current?.children[Number(a.item.dataset.page)] as HTMLElement | undefined
    if (!item) return
    const {offsetTop: top, offsetHeight: height, offsetWidth: width} = item
    if (item === a.item && width === a.width && height === a.height &&
        top === a.top && view.clientHeight === a.viewportHeight) return
    view.scrollTop = top + (a.fraction === null ? 0 : height * a.fraction - view.clientHeight * focusLine)
    if (width !== a.width) view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2
    anchor.current = stripPosition(view, item)
  }, [])
  useLayoutEffect(() => {
    if (!strip || !content.current || !viewport.current || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(restorePosition)
    observer.observe(content.current)
    observer.observe(viewport.current)
    return () => observer.disconnect()
  }, [strip, c, guided, restorePosition])
  useLayoutEffect(() => {
    if (!strip || readingScroll.current !== p) scrollToPage(p)
    readingScroll.current = -1
    setPageInput(String(p + 1))
  }, [c, p, strip, guided])
  useLayoutEffect(() => {
    if (guided || !viewport.current) return
    if (strip) restorePosition()
    else {
      const view = viewport.current
      view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2
      if (zoom === 100) view.scrollTop = 0
    }
  }, [zoom, width, strip, guided, edition.language, edition.images, broken, lite, images, restorePosition])
  useLayoutEffect(() => () => cancelAnimationFrame(scrollFrame.current), [])
  useEffect(() => {
    const changed = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', changed)
    return () => document.removeEventListener('fullscreenchange', changed)
  }, [])

  function scrolled() {
    if (!strip) return
    cancelAnimationFrame(scrollFrame.current)
    scrollFrame.current = requestAnimationFrame(() => {
      const view = viewport.current
      const pages = content.current
      if (!view || !pages || !pages.childElementCount) return
      restorePosition()
      const center = view.scrollTop + view.clientHeight * focusLine
      let left = 0, right = pages.childElementCount - 1
      while (left < right) {
        const mid = Math.ceil((left + right) / 2)
        if ((pages.children[mid] as HTMLElement).offsetTop <= center) left = mid
        else right = mid - 1
      }
      anchor.current = stripPosition(view, pages.children[left] as HTMLElement)
      if (left !== p && left < total) {
        readingScroll.current = left
        move({chapter: c, page: left,pace:pos.pace,...((ch.pages[left].dialogue||ch.pages[left].panels)&&{focus:'page'})})
      }
    })
  }
  function toggleMode() {
    setPaired(false);setLens(false)
    if (guided) changeFocus('page')
    readingScroll.current = -1
    setZoom(100)
    if (proof&&lite) original()
    setPrefs({...prefs, ...(proof&&lite&&{quality:'original'}), mode: strip ? 'paged' : 'scroll'})
  }
  function zoomBy(n: number) { setZoom(z => Math.min(300, Math.max(75, z + n))) }
  async function toggleFull() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (document.fullscreenEnabled) await document.documentElement.requestFullscreen()
      else setImmersive(i => !i)
    } catch { setImmersive(i => !i) }
  }
  function keyDown(e: KeyboardEvent) {
    if (panel || e.metaKey || e.altKey || e.ctrlKey || e.defaultPrevented) return
    const target = e.target as HTMLElement
    if (target.closest('.voice-dialog,input,select,textarea')) return
    if (target.closest('.caption-body,.guided-list') && ['PageUp','PageDown','ArrowUp','ArrowDown','Home','End',' '].includes(e.key)) return
    if (target.closest('button,a') && (e.key === 'Enter' || e.key === ' ')) return
    const view = viewport.current!
    const canScroll = !guided&&(strip || zoom > 100 || width)
    if (guided && ['+','=','-','0'].includes(e.key)) return
    switch (e.key) {
      case 'ArrowLeft': turn(rtl ? 1 : -1); break
      case 'ArrowRight': turn(rtl ? -1 : 1); break
      case 'ArrowDown': case 'PageDown': case ' ':
        if (canScroll && view.scrollHeight - view.scrollTop - view.clientHeight > 2) {
          view.scrollBy({top: e.key === 'ArrowDown' ? 80 : view.clientHeight * 0.86})
        } else turn(1)
        break
      case 'ArrowUp': case 'PageUp':
        if (canScroll && view.scrollTop > 1) view.scrollBy({top: e.key === 'ArrowUp' ? -80 : -view.clientHeight * 0.86})
        else turn(-1)
        break
      case 'Home': if (guided) move(guidedEdge(page,pos,false));else toPage(0);break
      case 'End':
        if (guided) move(guidedEdge(page,pos,true))
        else toPage(total-1)
        break
      case '+': case '=': zoomBy(25); break
      case '-': zoomBy(-25); break
      case '0': setZoom(100); break
      case 'f': case 'F': void toggleFull(); break
      case 'm': case 'M': toggleMode(); break
      case 'c': case 'C': setPanel('chapters'); break
      case 'b': case 'B': if(!proof)setPanel('tools');break
      case 't': case 'T': setPanel('languages'); break
      case 'Escape':
        if (document.fullscreenElement) return
        if(lens)setLens(false)
        else if(spread)setPaired(false)
        else if (guided) changeFocus('page')
        else if (immersive) setImmersive(false)
        else leave()
        break
      default: return
    }
    e.preventDefault()
  }
  useEffect(() => {
    document.addEventListener('keydown', keyDown)
    return () => document.removeEventListener('keydown', keyDown)
  })

  function tapped(e: MouseEvent) {
    if (Date.now() < suppress.current || (e.target as Element).closest('button,a,input')) return
    const view = viewport.current!
    const x = (e.clientX - view.getBoundingClientRect().left) / view.clientWidth
    if (!strip && zoom <= 100 && (x < 0.31 || x > 0.69)) turn((x < 0.31) === rtl ? 1 : -1)
    else setImmersive(v => !v)
  }
  function swiped(e: TouchEvent) {
    const origin = pointer.current
    pointer.current = undefined
    if (!origin || lens || Date.now()<suppress.current || strip || zoom > 100 || (window.visualViewport?.scale ?? 1) > 1.05) return
    const dx = e.changedTouches[0].clientX - origin.x
    const dy = e.changedTouches[0].clientY - origin.y
    if (Math.abs(dx) > Math.max(50, Math.abs(dy) * 1.6)) {
      suppress.current = Date.now() + 420
      turn((dx > 0) === rtl ? 1 : -1)
    }
  }
  // The same choices stay in reach after switching to the full page.
  const canLink=!!linkedSteps(page)
  const modes=(page.panels || page.dialogue || page.transcript) && readingModes.map(({id,label,description,icon:Icon})=>{
    if(id==='transcript'&&!page.transcript)return null
    if ((id==='panels'&&!page.panels)||(id==='dialogue'&&!page.dialogue)||(id==='linked'&&!canLink)) return null
    return <button key={id} title={description} aria-description={description} aria-pressed={focus===id||(spotlight&&id==='page')}
      onClick={()=>focus===id ? close() : changeFocus(id)}><Icon size={16}/>{label}</button>
  })
  const modeLabel = strip ? '切换翻页模式' : '切换条漫模式'
  return <section ref={surface} aria-label="漫画阅读器" className={'reader ' + (guided?'guided-reader ':immersive ? 'immersive ' : '') + 'paper-' + (prefs.paper || 'ink')}
    style={{'--zoom': zoom / 100, '--progress': percent + '%'} as CSSProperties}>
    <div className="nt-heading"><header className="reader-top">
      <IconButton label={back} onClick={leave}><ArrowLeft/></IconButton>
      {trailer && <span className="reader-film" title={trailerLabel(trailer)}>
        {trailer.ad&&<span>广告</span>}<span>预告</span>{trailer.ai!=='none'&&<span>AI</span>}
      </span>}
      <div className="reader-name">
        <h1 title={book.comic.title}>{proof&&'试读 · '}{book.comic.title}</h1>
        <span aria-hidden="true">/</span>
        <button className="chapter-trigger" onClick={() => setPanel('chapters')} title={locationTitle} aria-label={'打开章节目录，'+locationTitle}>
          <span>{named?locationTitle:chapterLabel(ch.title,c)}</span><ChevronDown size={16}/>
        </button>
      </div>
      {modes&&<div className="reading-modes" role="group" aria-label="漫画阅读方式">{modes}</div>}
      <div className="reader-tools">
        {quality.supported && (lite || quality.available) && <button className="quality-toggle"
          title={lite?'当前为省流版，切换至原图':'当前为原图，切换至省流版'}
          aria-label={lite?'省流中，切换到原画质':'原画质，切换到省流版'} onClick={()=>quality.choose(!lite)}>{lite?'省流':'原画质'}</button>}
        {!guided&&<IconButton label={modeLabel} className="mode-switch" onClick={toggleMode}>
          {strip ? <Columns2/> : <GalleryVertical/>}<span>{strip ? '翻页' : '条漫'}</span>
        </IconButton>}
        {guided && <SceneButton regions={regions} open={()=>showScene(p,undefined,regions)}/>}
        <IconButton label="漫画翻译" className="mode-switch translate-tool" aria-pressed={!!edition.language}
          onClick={() => setPanel('languages')}>
          <Languages/><span>翻译</span>
        </IconButton>
        {favorite&&<IconButton label={saved ? '取消收藏' : '收藏漫画'} className="reader-save" aria-pressed={saved} onClick={favorite}>
          <Bookmark fill={saved ? 'currentColor' : 'none'}/>
        </IconButton>}
        {direct && <IconButton label={trailer?'分享漫画预告':'分享漫画'} className="nt-share-open" onClick={() => setPanel('share')}><Share2/><span className="phone-label">分享</span></IconButton>}
        {!proof&&<IconButton label="阅读工具" className={'nt-open'+(guide.length?' has-guide':'')+(personal?' has-note ink-'+(personal.ink||'honey'):'')} onClick={()=>setPanel('tools')}
          title={guide.length?'阅读工具 · 此处有导读':'阅读工具'} aria-description={guide.length?'此处有导读':undefined}><Library/><span>工具</span></IconButton>}
        <IconButton label="阅读设置" onClick={() => setPanel('settings')}><Settings2/><span className="phone-label">设置</span></IconButton>
        <IconButton label={full ? '退出全屏' : '全屏阅读'} className="full-toggle" onClick={toggleFull}>
          {full ? <Minimize/> : <Maximize/>}
        </IconButton>
      </div>
    </header>
    <NoteBar book={book} notes={notes} go={goSpot} open={()=>setPanel('routes')} commit={()=>advance(pos,edition)}/>
    {page.clips&&<ClipBar page={page} pos={pos} open={clip=>{
      window.dispatchEvent(new Event('starpage:dub'))
      setPanel({clip})
    }}/>}
    {!proof&&<ComicDub book={book} at={at} library={library} blocked={!!panel||immersive} edit={interact} go={goSpot}/>}
    {!guided&&(lens||spread)&&<div className="nt-bar">
      {lens&&<button onClick={()=>setLens(false)}>按住拖动查看 · 关闭放大镜</button>}
      {spread&&<><button disabled={!p} onClick={()=>toPage(p-1)}>前移一页</button>
        <button onClick={()=>setPaired(false)}>退出跨页</button>
        <button disabled={p+1>=total} onClick={()=>toPage(p+1)}>后移一页</button></>}
    </div>}
    </div>

    {guided ? <GuidedStage notes={notes} paused={!!panel} alreadyRead={cue=>hasRead(notes.data,book,{...at,focus:'transcript',cue})} regions={regions} showScene={showScene} key={c+':'+p+':'+focus} book={book} pos={pos} edition={edition}
      solid={prefs.veil==='solid'} rtl={rtl} prevPage={!!prev} nextLabel={!next?trailer?'预告结束':'阅读完成':next.chapter===c?'下一页':extraChapter(book.comic.chapters[next.chapter].title)?'读番外':entry.volumes?'下一卷':'下一话'}
      original={original} images={images} lite={lite} retry={quality.retry} qualityError={quality.error}
      turn={turn} changeFocus={changeFocus} seek={cue=>move({chapter:c,page:p,focus,cue,pace:pos.pace})}
      chapters={()=>setPanel('chapters')} favorite={favorite} saved={saved}/> : <>
    <div className={'stage' + (edition.language && !immersive ? ' has-caption' : '')}>
      <div className="visual-pages">
      <div className={'viewport ' + (strip ? 'strip' : width ? 'fit-width' : 'fit-page')+(lens?' nt-inspect':'')} ref={viewport}
        onClick={tapped} onScroll={scrolled}
        onTouchStart={e => { pointer.current = e.touches.length === 1 ? {x:e.touches[0].clientX, y:e.touches[0].clientY} : undefined }}
        onTouchEnd={swiped} onTouchCancel={() => { pointer.current = undefined }}>
        {quality.error && lite ? <div className="quality-error" role="alert" onClick={e=>e.stopPropagation()}>
          <ImageOff size={32}/><strong>省流版暂时无法打开</strong><p>{quality.error}</p>
          <div><button onClick={quality.retry}>重试</button><button onClick={original}>使用原图阅读</button></div>
        </div>:strip ? <>
          <div className="strips" key={'ch'+c} ref={content}>
            {ch.pages.map((entry,i) => <Sheet key={artKey+i+':'+displayPage(entry,edition,broken).src} {...sheetProps} page={i} strip/>)}
          </div>
          <div className="strip-end">
            {c > 0 && <button onClick={() => jump({chapter: c-1, page:0})}><ChevronLeft size={17}/>{entry.volumes?'上一卷':'上一话'}</button>}
            <button onClick={() => c + 1 < book.comic.chapters.length ? jump({chapter:c+1,page:0}) : setPanel('finish')}>
              {c + 1 < book.comic.chapters.length ? entry.volumes ? c+1>=entry.volumes?'读番外':'下一卷':'下一话' : trailer ? '预告结束' : '阅读完成'}<ChevronRight size={17}/>
            </button>
          </div>
        </> : companion?<div className="nt-spread" dir={rtl?'rtl':'ltr'}>
          {[p,p+1].map(i=><Sheet key={artKey+c+':'+i+':'+displayPage(ch.pages[i],edition,broken).src} {...sheetProps} page={i} strip={false}/>)}
        </div>: <Sheet key={artKey+c+':'+p+':'+current.src} {...sheetProps} page={p} strip={false}/>}
      </div>
      {!proof&&<Magnifier view={viewport} locked={lens} suppress={suppress}/>}
      {!strip && zoom <= 100 && !immersive && <div className="stage-turns">
        <IconButton className="turn-left" label={rtl ? '向左翻到下一页' : '向左翻到上一页'}
          disabled={!rtl && !prev} onClick={() => turn(rtl ? 1 : -1)}><ChevronLeft/></IconButton>
        <IconButton className="turn-right" label={rtl ? '向右翻到上一页' : '向右翻到下一页'}
          disabled={rtl && !prev} onClick={() => turn(rtl ? -1 : 1)}><ChevronRight/></IconButton>
      </div>}
      {immersive && <IconButton className="wake" label="显示工具栏" onClick={() => setImmersive(false)}><PanelTopOpen/>{modes&&<span>工具栏</span>}</IconButton>}
      </div>
      {edition.language && !immersive && <Caption key={c} edition={edition} page={page} index={p}
        original={book.comic.language} failed={current.failed} translated={current.translated}
        openScene={()=>showScene(p)} select={() => setPanel('languages')} change={changeEdition} retry={retryArt}/>}
    </div>

    <footer className="reader-bar">
      <div className="reader-start">
        <button className="toc" aria-label="目录" onClick={() => setPanel('chapters')}><List size={20}/><span>目录</span></button>
        {page.panels&&<button className="spotlight-open" aria-label="整页聚焦" title="保持整页大小，逐格看清画面"
          onClick={()=>changeFocus('spotlight')}><Scan size={17}/><span>聚焦</span></button>}
        <SceneButton regions={page.sceneText} open={()=>showScene(p)}/>
      </div>
      <div className="page-controls">
        <IconButton label={rtl ? '下一页' : '上一页'} disabled={!rtl && !prev} onClick={() => turn(rtl ? 1 : -1)}><ChevronLeft/></IconButton>
        <input aria-label="阅读进度" type="range" dir={rtl ? 'rtl' : 'ltr'} min={1} max={total}
          value={p + 1} disabled={total < 2} onChange={e => toPage(e.currentTarget.valueAsNumber - 1)}/>
        <form className="page-num" onSubmit={e => {e.preventDefault(); toPage(Number(pageInput) - 1)
          ;(e.currentTarget.elements[0] as HTMLInputElement).blur()}}>
          <input type="text" aria-label="跳转页码" value={pageInput} inputMode="numeric" pattern="[0-9]*" maxLength={5}
            onFocus={e => e.target.select()} onBlur={() => setPageInput(String(p+1))}
            onChange={e => setPageInput(e.target.value.replace(/\D/g,''))}/>
          <span>/</span>{total}
        </form>
        <IconButton label={rtl ? '上一页' : '下一页'} disabled={rtl && !prev} onClick={() => turn(rtl ? -1 : 1)}><ChevronRight/></IconButton>
      </div>
      <div className="zoom-controls">
        <IconButton label="缩小" disabled={zoom <= 75} onClick={() => zoomBy(-25)}><Minus/></IconButton>
        <button title="重置缩放" onClick={() => setZoom(100)}>{zoom}%</button>
        <IconButton label="放大" disabled={zoom >= 300} onClick={() => zoomBy(25)}><Plus/></IconButton>
      </div>
      {favorite&&<IconButton className="mobile-save" label={saved ? '取消收藏' : '收藏漫画'} onClick={favorite} aria-pressed={saved}>
        <Bookmark fill={saved ? 'currentColor' : 'none'}/>
      </IconButton>}
    </footer>
    </>}

    {typeof panel==='object'&&'clip' in panel&&<ClipDialog book={book} page={page} clip={panel.clip} language={edition.language} close={close}/>}
    {panel==='personal'&&<Suspense fallback={<Modal title="批注与配音" close={close}><Spinner/></Modal>}>
      <InteractionDialog book={book} notes={notes} library={library} choices={choices} go={goSpot} close={close}/>
    </Suspense>}
    {(panel==='tools'||panel==='routes')&&<Suspense fallback={<Modal title="阅读工具" close={close}><Spinner/></Modal>}>
      <NotebookTools interact={interact} book={book} notes={notes} at={at} go={goSpot} close={close} start={panel==='routes'?'routes':'home'}
        guide={guide} art={guide.some(item=>item.kind==='detail')?(lite?asset?.url:book.image(page.src)):undefined}
        thumbnail={s=>{
          const entry=book.comic.chapters[s.chapter].pages[s.page]
          if(focusOf(entry,s)!=='page')return
          const path=displayPage(entry,{language:s.language||'',images:!!s.images},broken).src
          return lite?images?.get(path)?.url:book.image(path)
        }}
        visual={<>
          {direct&&<button className="nt-item nt-share" onClick={()=>setPanel('share')}><Share2/>
            <span>{trailer?'分享漫画预告':'分享漫画'}<small>{trailer?'打开预告简介':'复制阅读链接'}</small></span></button>}
          <button className="nt-item" aria-pressed={lens} onClick={()=>{
            if(guided)changeFocus('page')
            setPaired(false);setLens(!lens);close()
          }}><ZoomIn/><span>局部放大镜<small>{lens?'点击关闭':'整页按住拖动'}</small></span></button>
          {total>1&&<button className="nt-item" aria-pressed={spread} onClick={()=>{
            if(guided)changeFocus('page')
            setLens(false);setZoom(100);setPaired(!spread)
            if(!spread&&p===total-1)move({chapter:c,page:p-1,focus:'page'})
            close()
          }}><BookOpenText/><span>跨页合看<small>{spread?'恢复单页':'并排看相邻两页'}</small></span></button>}
        </>}/>
    </Suspense>}
    {panel === 'chapters' && <Modal title="章节目录" action={feedback} close={close} variant="reader-panel chapter-dialog">
      {!proof&&<button className="link nt-entry" onClick={()=>setPanel('tools')}><Library size={16}/>阅读工具 · 书签与回看</button>}
      <p>{book.comic.title} · {lengthLabel(entry)} · {entry.pages} 页</p>
      <Credits work={book.comic}/>
      <p className="reader-location">当前 · {locationTitle}</p>
      {ch.pages.some(t=>t.title||t.episode!==undefined)&&<details className="nt-scope">
        <summary>本章页目 · {ch.pages.length} 页</summary>
        <div className="chapter-list">{ch.pages.map((t,i)=><button key={i} aria-current={i===p?'page':undefined}
          onClick={()=>{toPage(i);close()}}><span>{pageLabel(t,i)}</span><small>{i+1} / {ch.pages.length}</small></button>)}</div>
      </details>}
      {teaching && <a className="link companion" href={lesson}><BookOpen size={16}/>了解这部样例的做法</a>}
      {book.key==='sample/wind' && <a className="link companion" href="?sample=wind-text"><BookOpen size={16}/>读《风的来信》小说版</a>}
      <div className="chapter-list">
        {book.comic.chapters.map((item,i) => <button key={i} className={i === c ? 'selected' : ''} aria-current={i === c ? 'true' : undefined}
          ref={el => { if (el && i === c) requestAnimationFrame(() => el.scrollIntoView({block:'nearest'})) }}
          onClick={() => jump({chapter:i,page:0,...(pos.focus==='page'&&{focus:'page'})})}>
          <span>{chapterLabel(item.title,i)}</span><small>{item.pages.length} 页</small>{i === c ? <Check size={16}/> : <ChevronRight size={16}/>}
        </button>)}
      </div>
      <SupportPanel book={book}/>
    </Modal>}
    {panel === 'settings' && <Modal title="阅读设置" action={feedback} close={close} variant="reader-panel">
      {!proof&&<button className="link nt-entry" onClick={()=>setPanel('tools')}><Library size={16}/>阅读工具 · 书签、听读与搜索</button>}
      <div className="settings">
        {quality.supported && <>
          <div><span>图片质量</span><div className="segments">
            <button aria-pressed={!lite} className={!lite?'active':''} onClick={original}>原画质</button>
            <button aria-pressed={lite} className={lite?'active':''} onClick={()=>quality.choose(true)}>省流版</button>
          </div></div>
          <p className="quality-note">{proof?(lite?quality.error||(asset?
            '本机省流预览 · '+(guided?'本页原页图':'当前页图')+' '+byteLabel(asset.bytes)+'，原文件 '+byteLabel(asset.original)+'。条漫使用原图。':'正在本机压缩当前页…'):
            '省流预览按导出设置在本机压缩当前页，使用翻页模式。原稿不变。'):guided && lite && images?'已启用省流版。只按需加载当前画面，未开启的图层不会下载。':lite ? asset ? '本页 '+byteLabel(asset.bytes)+'，原图 '+byteLabel(asset.original)+'。翻页时不预载下一页。' :
            quality.error || '正在读取省流版…' : quality.available ?
              '选择省流版可减少下载量。你的选择会保存在此浏览器中。' : '可尝试加载作者在同一仓库发布的省流版。'}</p>
        </>}
        {modes&&<div className="mode-setting"><span>漫画画面</span>
          <div className="reading-modes" role="group" aria-label="漫画画面">{modes}</div>
        </div>}
        {page.panels&&<>
          <div><span>整页聚焦</span><div className="segments veil-options" role="group" aria-label="整页聚焦">
            <button aria-label="关闭整页聚焦" className={!spotlight?'active':''} aria-pressed={!spotlight}
              onClick={()=>spotlight&&changeFocus('page')}>关闭</button>
            {(['soft','solid'] as const).map(veil=>{
              const active=spotlight&&(prefs.veil??'soft')===veil
              return <button key={veil} className={active?'active':''} aria-pressed={active} onClick={()=>{
                setPrefs({...prefs,veil})
                changeFocus('spotlight')
              }}>{veil==='soft'?'柔雾':'遮住'}</button>
            })}
          </div></div>
          <p className="pace-hint">只看清当前格。点当前格继续，点其他格跳转。{edition.language?'仅显示本格对应的译文，退出聚焦可看整页翻译。':''}</p>
        </>}
        {page.dialogue&&<>
          <div><span>阅读节奏</span><div className="segments pace-options" role="group" aria-label="阅读节奏">
            <button className={!pos.pace?'active':''} aria-pressed={!pos.pace}
              onClick={()=>move(setArtPace(page,pos,false))}>快速跟读</button>
            <button className={pos.pace?'active':''} aria-pressed={!!pos.pace}
              onClick={()=>move(setArtPace(page,pos,true))}>先看原画</button>
          </div></div>
          <p className="pace-hint">
            {(focus==='page'||focus==='panels'||spotlight)&&(canLink?'在上方选「逐句跟读」或「旁读」即可使用。':'在上方选「旁读」即可使用。')}
            {pos.pace?(canLink?'每格':'每页')+'先看原画，再点出对白。末句后点一下收起气泡，再点继续。':
              '快速跟读会直接进入下一句。想在对白前后停留，选「先看原画」。'}
          </p>
        </>}
        {!guided&&<><div><span>阅读模式</span><div className="segments">
          <button className={!strip ? 'active':''} aria-pressed={!strip} onClick={() => strip && toggleMode()}>翻页</button>
          <button className={strip ? 'active':''} aria-pressed={strip} onClick={() => !strip && toggleMode()}>条漫</button>
        </div></div>
        {!strip && <>
          <div><span>翻页方向</span><div className="segments">
            <button className={!rtl ? 'active':''} aria-pressed={!rtl} onClick={() => setRtl(false)}>从左到右</button>
            <button className={rtl ? 'active':''} aria-pressed={rtl} onClick={() => setRtl(true)}>从右到左</button>
          </div></div>
          <div><span>页面大小</span><div className="segments">
            <button className={!width ? 'active':''} aria-pressed={!width} onClick={() => {setPrefs({...prefs,fit:'page'});setZoom(100)}}>适应整页</button>
            <button className={width ? 'active':''} aria-pressed={width} onClick={() => {setPrefs({...prefs,fit:'width'});setZoom(100)}}>适应宽度</button>
          </div></div>
        </>}
        <div><span>缩放</span><div className="zoom-controls">
          <IconButton label="缩小页面" disabled={zoom <= 75} onClick={() => zoomBy(-25)}><Minus/></IconButton>
          <button onClick={() => setZoom(100)}>{zoom}%</button>
          <IconButton label="放大页面" disabled={zoom >= 300} onClick={() => zoomBy(25)}><Plus/></IconButton>
        </div></div>
        </>}
        <div><span>阅读背景</span><div className="paper-options">
          {(['ink','sepia','white'] as const).map((paper,i) => <IconButton key={paper} label={['深灰','暖纸','白色'][i]}
            className={paper} aria-pressed={prefs.paper === paper} onClick={() => setPrefs({...prefs,paper})}>
            {prefs.paper === paper && <Check size={16}/>}</IconButton>)}
        </div></div>
      </div>
      {spotlight?<p className="hint">左右滑动或用方向键逐格阅读。想放大当前格可点「逐格」，点「整页」退出聚焦。</p>:guided?<p className="hint">点画面继续，用方向键前进或后退。再次点当前台词可收起气泡，切换到整页可使用缩放与条漫。</p>:<p className="hint">点画面中间可收起或显示工具栏。翻页时可点两侧、左右滑动，或使用方向键。</p>}
      <p className="hint keys">C 目录　{!proof&&'B 工具　'}T 翻译　M 模式　F 全屏　Esc 返回</p>
      {!proof && book.source.kind === 'local' && <p className="hint">「导出清单」包含全部章节、翻译、旁读和导读资料。只分享部分成稿，请选「导出发布包」。</p>}
      {!proof&&<OfflineDownload book={book} available={quality.available} images={images}/>}
      <div className="settings-bottom">
        {book.source.kind === 'github' && <a href={sourcePage(book.source)} target="_blank" rel="noreferrer">
          <ExternalLink size={16}/>查看仓库</a>}
        {book.source.kind === 'local' && proof!=='inspect' && <button onClick={() => setPanel('publish')}><Archive size={16}/>导出发布包</button>}
        {!proof&&<button onClick={() => download(serialize(book.comic))}><Download size={16}/>导出清单</button>}
      </div>
      {book.inferred && <p className="hint">已按文件名自动分话。可将导出的 comic.json 放回作品目录，调整阅读顺序。</p>}
    </Modal>}
    {panel === 'feedback' && <Suspense fallback={<Modal title="读者反馈" close={close}><Spinner/></Modal>}>
      <FeedbackDialog book={book} pos={pos} edition={edition} lite={!!asset} images={images} proof={!!proof} close={close}/>
    </Suspense>}
    {panel === 'publish' && <PublishDialog book={book} close={close}/>}
    {panel === 'languages' && <TranslationChoices languages={languages} original={book.comic.language}
      edition={edition} change={changeEdition} close={close}/>}
    {typeof panel==='object' && 'scene' in panel && <SceneDialog selection={panel.scene} language={sceneLanguage||edition.language} remember={rememberSceneLanguage}
      original={book.comic.language} close={close}/>}
    {typeof panel==='object' && !('scene' in panel) && !('clip' in panel) && <Suspense fallback={<Modal title="漫画明信片" close={close}><Spinner/></Modal>}>
      <PostcardDialog {...panel} close={close} back={()=>setPanel('share')}/>
    </Suspense>}
    {panel === 'share' && <Share close={close} locationLabel={'《'+book.comic.title+'》 '+spotLabel(book,at)} pitch={trailerPitch(book.comic)} postcard={hasCard?createCard:undefined}
      url={intro ?? readerLink(book.source,pos,location.href,edition,!!asset,fixed)}
      first={intro ?? readerLink(book.source,{chapter:0,page:0},location.href,edition,!!asset,fixed)}/>}
    {panel === 'finish' && <Modal title={trailer?'漫画预告结束':'已读至最后一页'} close={close} variant="reader-panel">
      {trailer ? <>
        <p>《{book.comic.title}》 · {trailerLabel(trailer)}</p>
        <FilmDestination trailer={trailer}/>
        {direct && <button className="link film-send" onClick={()=>setPanel('share')}><Share2 size={16}/>分享漫画预告</button>}
      </> : <p>《{book.comic.title}》{lengthLabel(entry)}，共 {entry.pages} 页。</p>}
      {feedback}
      <SupportPanel book={book}/>
      {teaching && <a className="link companion" href={lesson}><BookOpen size={16}/>{book.key==='sample/printed'?'查看原图教学包':'查看旁读指南和教学包'}</a>}
      <div className="modal-actions">
        <button className="secondary" onClick={() => jump({chapter:0,page:0})}><BookOpen size={17}/>再读一次</button>
        <button className="primary" onClick={leave}>{back}<ArrowRight size={17}/></button>
      </div>
    </Modal>}
  </section>
}
