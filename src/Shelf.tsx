import { comicLocation } from './comicLabels.ts'
import { useRef, useState, type TouchEvent } from 'react'
import { ArrowRight, BookOpen, Bookmark, ChevronLeft, ChevronRight, CirclePlus, Clapperboard, Ellipsis,
  Compass, HandHelping, History, LayoutGrid, LibraryBig, List, Moon, PenLine, Search, Sun, Trash2, X } from 'lucide-react'
import { catalog, coverUrl, lengthLabel, listedByKey, prefersLite, samples, timeLabel, type Preferences, type ShelfData } from './library.ts'
import { browse, defaults, formats, genreTags, matches, matchesFormat, personalBooks, rankings, storePath,
  type Filters, type Format, type Ranking } from './catalog.ts'
import { releaseLabels, releaseText, type FilmStatus } from './trailer.ts'
import { languageName } from './editions.ts'
import { videoTime, type LibraryWork as Work } from './video.ts'
import { ReaderSubscriptions } from './ReaderSubscriptions.tsx'
import { type Entry, type Progress, type Source } from './model.ts'
import { manualForm } from './autoListing.ts'
import { PROJECT_URL } from './sources.ts'
import { Cover, GitHub, IconButton } from './ui.tsx'

export type View = 'store' | 'shelf' | 'history' | 'guide' | 'check' | 'trailer' | 'studio' | 'commissions' | 'updates' | 'coordinates'
type HeaderProps = {view: View; go: (v: View) => void; dark: boolean; setDark: () => void; add: () => void }
const sections = [
  {id: 'store', label: '书城', Icon: Compass},
  {id: 'shelf', label: '书架', Icon: LibraryBig},
  {id: 'trailer', label: '漫画预告', Icon: Clapperboard},
  {id: 'history', label: '阅读历史', Icon: History},
  {id: 'commissions', label: '委托大厅', Icon: HandHelping},
  {id: 'guide', label: '发布指南', Icon: PenLine},
] as const
export function Header({view, go, dark, setDark, add}: HeaderProps) {
  const section = view==='check'||view==='updates'||view==='coordinates'?'guide':view==='studio'?'trailer':view
  return <header className="masthead">
    <div className="shell mast-inner">
      <button className="brand" onClick={() => go('store')} aria-label="星页邮局 Starpage Post 首页">
        <img height="44" width="44" src="./mark.svg" alt=""/>
        <span>星页邮局<small lang="en">Starpage Post</small></span>
      </button>
      <nav aria-label="主导航">
        {sections.map(({id,label,Icon}) => <button key={id} className={section === id ? 'current' : ''}
          aria-label={label} aria-current={view === id ? 'page' : undefined} onClick={() => go(id)}>
          <Icon size={18}/>{id==='commissions'?<span>委托<span className="hall-suffix">大厅</span></span>:label}
        </button>)}
      </nav>
      <div className="header-actions">
        <IconButton label={dark ? '切换浅色模式' : '切换深色模式'} onClick={setDark}>
          {dark ? <Sun/> : <Moon/>}
        </IconButton>
        <span className="divider"/>
        <button className="open-repo" onClick={add}><GitHub/>打开仓库</button>
      </div>
    </div>
  </header>
}

export function Footer({go}: {go: (v: View) => void}) {
  return <footer className="shell site-footer">
    <span>星页邮局 <span className="footer-dot">·</span> 每个星夜，寄你一页。</span>
    <button onClick={() => go('guide')}>发布指南</button>
    <button onClick={() => go('check')} aria-label="打开发布前检查">发布前检查</button>
    <a href={PROJECT_URL} target="_blank" rel="noreferrer"><GitHub size={16}/>GitHub</a>
  </footer>
}

type Common = {
  data: ShelfData
  cache: Map<string,Work>
  read: (s: Source) => void
  favorite: (key: string) => void
  quality: Preferences['quality']
  setQuality: (q: 'lite'|'original') => void
}
const highlights=catalog.filter(item=>item.featured)
const mediaTabs={all:'全部作品',comic:'漫画',novel:'小说',video:'视频',preview:'预告'} as const
const releases={ '':'全部', ...releaseLabels }
const languages=[...new Set(catalog.flatMap(b=>b.translations))]
const personalTabs={all:'全部',reading:'在读',finished:'已读完',saved:'收藏'}
const readText=(mark?:Progress,book?:Entry)=>book?.video?(mark?.finished?'重新观看':mark?'继续观看':'开始观看'):mark?.finished?(book?.status==='ongoing'?'查看更新':'重新阅读'):mark?'继续阅读':'开始阅读'

function Hero({ data, read, favorite, quality, setQuality, cache, format }: Common & {format:Format}) {
  const matching=highlights.filter(b=>matchesFormat(b,format==='single'||format==='series'?'comic':format))
  const featured=matching.length?matching:highlights
  const [slide, setSlide] = useState(0)
  const book=featured[slide]
  const demo=samples.findIndex(b=>b.key===book.key)
  const sample=book.source.kind==='sample' ? cache.get(book.key) : undefined
  const url=sample?.image('banner.webp') || (book.coverPreview ? './'+book.coverPreview : coverUrl(book,new Map()))
  const srcSet=sample ? sample.image('banner-1440.webp')+' 1440w, '+url+' 2172w' : undefined
  const work=cache.get(book.key)
  const hasLite=work && 'comic' in work ? work.comic.lite??!!book.lite : !!book.lite
  const lite=hasLite && prefersLite(quality)
  const mark = data.marks[book.key]
  const saved = data.favorites.includes(book.key)
  const touch = useRef({x: 0, y: 0})
  const move = (delta: number) => setSlide(i => (i + featured.length + delta) % featured.length)
  function swipe(e: TouchEvent) {
    const x = e.changedTouches[0].clientX - touch.current.x
    const y = e.changedTouches[0].clientY - touch.current.y
    if (Math.abs(x) > Math.max(48, Math.abs(y) * 2)) move(x < 0 ? 1 : -1)
  }
  const feature=book.video?'精选视频':book.novel?'精选小说':'精选漫画'
  return <section className="featured" aria-label={feature} aria-roledescription="轮播"
    onTouchStart={e => { touch.current = {x: e.touches[0].clientX, y: e.touches[0].clientY} }}
    onTouchEnd={swipe}>
    <div className={'hero hero-' + (book.novel?'novel':sample ? demo : 'cover')}>
      <picture>
        {book.coverSmall && !book.novel && <source media={prefersLite(quality)?'all':'(max-width: 640px)'} srcSet={'./'+book.coverSmall}/>}
        <img className="hero-art" src={url} fetchPriority="high" alt="" key={book.key} referrerPolicy="no-referrer"
          srcSet={srcSet} sizes={srcSet?'(max-width: 515px) 640px, (max-width: 850px) 840px, (max-width: 1366px) 80vw, 1095px':undefined}/>
      </picture>
      <div className="hero-scrim"/>
      <div className="hero-copy" aria-live="polite">
        <span className="recommend">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor">
            <path d="M10 1C11 9 12 10 19 11C12 12 11 13 10 21C9 13 8 12 1 11C8 10 9 9 10 1ZM19 13C19.6 17 20 18 24 18.5C20 19 19.6 20 19 24C18.4 20 18 19 14 18.5C18 18 18.4 17 19 13Z"/>
          </svg>
          {feature}
        </span>
        <h1 title={book.title}>{book.title}</h1>
        <div className="hero-meta">
          {book.tags.slice(0,3).map(tag => <span key={tag}>{tag}</span>)}<span>{book.edition || lengthLabel(book)}</span>
        </div>
        <p>{book.intro}</p>
        <div className="hero-actions">
          <button className="primary" onClick={() => read(book.source)}><BookOpen size={20}/>
            {readText(mark,book)}
          </button>
          <IconButton label={saved ? '取消收藏' : book.video?'收藏视频':book.novel?'收藏小说':'收藏漫画'} aria-pressed={saved} className="save-feature" onClick={() => favorite(book.key)}>
            <Bookmark size={20} fill={saved ? 'currentColor' : 'none'}/>
          </IconButton>
          {hasLite && <button className="lite-choice" aria-pressed={lite} onClick={()=>setQuality(lite?'original':'lite')}
            title="开启后下载压缩图，并关闭翻页预加载"><span/>省流阅读</button>}
        </div>
      </div>
    </div>
    {featured.length>1 && <div className="hero-nav" role="group" aria-label="切换推荐">
      <IconButton label="上一部推荐" onClick={() => move(-1)}><ChevronLeft/></IconButton>
      <div className="hero-dots">
        {featured.map((b, i) => <button key={b.key} aria-label={'查看推荐「' + b.title + '」'}
          aria-pressed={slide === i} onClick={() => setSlide(i)}/>)}
      </div>
      <IconButton label="下一部推荐" onClick={() => move(1)}><ChevronRight/></IconButton>
    </div>}
  </section>
}

type ShelfProps = Common & {
  active:boolean
  openChapter:(entry:Entry,chapter:number,page?:number)=>void
  view: View
  storeFilters: Filters
  setStoreFilters: (next: Filters) => void
  details: (entry: Entry) => void
  add: () => void
  layout: Preferences['layout']
  setLayout: (layout: Preferences['layout']) => void
  clear: () => void
  go: (v: View) => void
}

function progressText(entry:Entry,mark: Progress) {
  if (entry.video) return mark.finished?'已看完':'第 '+(mark.chapter+1)+' 集 · '+videoTime(mark.seconds??0)
  if (mark.finished) return entry.novel && entry.status==='ongoing'?'已追平':'已读完'
  if (entry.novel) return '第 '+(mark.chapter+1)+' 章'+(mark.percent?' · '+mark.percent+'%':'')
  return comicLocation(mark.chapterTitle,mark.chapter,{title:mark.pageTitle,episode:mark.episode},mark.page,'shelf')
}
function StoreFilters({filters,change,reset,personal}:{
  filters:Filters;change:(values:Partial<Filters>)=>void;reset:()=>void;personal:boolean
}) {
  const previews=filters.format==='preview'
  const active=!!(filters.query || filters.tag || filters.language || filters.release || !(filters.format in mediaTabs) || filters.sort!=='featured')
  const tags=genreTags(catalog.filter(b=>matchesFormat(b,filters.format)))
  return <>
    <div className="filter-bar">
      {previews ? <div className="tag-bar release-filters" role="group" aria-label="按上映状态筛选">
        {(Object.keys(releases) as (FilmStatus|'')[]).map(status=>
          <button key={status} aria-pressed={filters.release===status} onClick={()=>change({release:status})}>{releases[status]}</button>)}
      </div> : <div className="tag-bar" role="group" aria-label="按题材筛选">
        {['',...tags].map(tag=><button key={tag} aria-pressed={filters.tag===tag}
          onClick={()=>change({tag:tag===filters.tag?'':tag})}>{tag||'全部'}</button>)}
      </div>}
      <div className="facets">
        {previews ? <select aria-label="影片题材" value={filters.tag} onChange={e=>change({tag:e.target.value})}>
          <option value="">全部题材</option>
          {tags.map(t=><option key={t}>{t}</option>)}
          {filters.tag && !tags.includes(filters.tag) && <option>{filters.tag}</option>}
        </select> : <select aria-label="作品形式" value={filters.format} onChange={e=>change({format:e.target.value as Format})}>
          {Object.entries(formats).map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select>}
        <select aria-label="翻译语言" value={filters.language} onChange={e=>change({language:e.target.value})}>
          <option value="">全部译文</option><option value="any">有翻译</option>
          {languages.map(code=><option key={code} value={code}>{languageName(code)}</option>)}
          {filters.language && filters.language!=='any' && !languages.includes(filters.language) &&
            <option value={filters.language}>{filters.language}</option>}
        </select>
        <select aria-label="书城排序" value={filters.sort} onChange={e=>change({sort:e.target.value as Ranking})}>
          {Object.entries(rankings).map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select>
      </div>
    </div>
    {active && <div className="filter-note">
      <span>{filters.sort==='relevant' ? (personal?'按你在本机收藏和读过的作品推荐，优先展示同题材的新书。':
        '还没有匹配的偏好，先看看编辑推荐。收藏或阅读后再来试试。') :
        [filters.release && releaseLabels[filters.release],filters.tag,filters.query.trim() && '“'+filters.query.trim()+'”'].filter(Boolean).join(' · ')}</span>
      <button onClick={reset}><X size={14}/>重置筛选</button>
    </div>}
  </>
}
type Row = {book:Entry;reason?:string}
function BookCard({row,props,eager}:{row:Row;props:ShelfProps;eager:boolean}) {
  const {data,cache,details,read,view,favorite,layout}=props
  const {book:entry,reason}=row
  const store=view==='store'
  const inChannel=store && props.storeFilters.format==='preview'
  const Heading=store?'h3':'h2'
  const mark=data.marks[entry.key]
  const progress=mark && progressText(entry,mark)
  const saved=data.favorites.includes(entry.key)
  const info=listedByKey.get(entry.key)
  const url=coverUrl(entry,cache,true)
  const title=entry.title+(entry.key==='sample/wind-text'?' · 小说版':'')
  const origin=store?entry.tags.slice(0,2).join(' · '):entry.source.kind==='local'?'本地':
    entry.source.kind==='github'?entry.source.repo:entry.tags.join(' · ')
  const kind=entry.video?'视频':entry.preview?'预告':entry.novel?'小说':'漫画'
  const length=entry.preview?entry.pages+' 页':lengthLabel(entry)
  const release=entry.preview?releaseText(entry.film):''
  return <article className="book">
    <button className={inChannel?'cover-link wide-cover':'cover-link'} onClick={()=>read(entry.source)}
      aria-label={(entry.video?'观看「':'阅读「')+title+'」 '+(entry.ad?'广告 · ':'')+kind+(release?' '+release:'')+(progress?' '+progress:'')}>
      <Cover url={url} title={entry.title} key={inChannel?'wide:'+url:url} eager={eager}/>
    </button>
    <div className="book-info">
      <Heading><button title={title} onClick={()=>read(entry.source)}>{title}</button></Heading>
      <div className="book-row">
        <p className="book-meta">
          {entry.ad && <strong className="ad-notice">广告</strong>}
          <span className="book-kind">{kind}</span>
          <span>{length}</span>
        </p>
        <div className="book-actions">
          <IconButton className="card-save" label={(saved?'取消收藏':'收藏')+'「'+title+'」'}
            aria-pressed={saved} onClick={()=>favorite(entry.key)}><Bookmark size={17} fill={saved?'currentColor':'none'}/></IconButton>
          <IconButton className="details-link" label={title+' 详情'} onClick={()=>details(entry)}><Ellipsis size={18}/></IconButton>
        </div>
      </div>
      {release && <p className="book-release">{release}</p>}
      {entry.author && <p className="book-origin book-byline"><bdi>{entry.author}</bdi></p>}
      {origin && <p className="book-origin">{origin}</p>}
      {progress && <small className="progress-tag">{progress}</small>}
      {store && info && <div className="book-intro">{info.intro}</div>}
      {reason && <small className="reason">{reason}</small>}
      {inChannel && layout==='grid' && <button className="ink-button open-preview" onClick={()=>read(entry.source)}>
        查看电影简介<ArrowRight size={16}/>
      </button>}
      {view==='history' && mark && <time dateTime={new Date(mark.updated).toISOString()}>{timeLabel(mark.updated)}</time>}
    </div>
    {layout==='list' && <button className="read-link link" onClick={()=>read(entry.source)}>{entry.preview?'查看电影简介':readText(mark,entry)}<ArrowRight size={16}/></button>}
  </article>
}

export function Shelf(props: ShelfProps) {
  const {data,view,layout,add,clear,setLayout,go}=props
  const store=view==='store'
  const isHistory=view==='history'
  const [tab,setTab]=useState<keyof typeof personalTabs>('all')
  const [localFilters,setLocalFilters]=useState(defaults)
  const filters=store?props.storeFilters:localFilters
  const activeMedia=filters.format==='single'||filters.format==='series'?'comic':filters.format
  const previews=store && activeMedia==='preview'
  const cinema=store&&activeMedia==='video'
  const lessons=cinema&&!catalog.some(b=>b.video)&&!filters.query&&!filters.tag&&!filters.language
  const query=filters.query
  function change(patch:Partial<Filters>) {
    const next={...filters,...patch}
    if (!store) { setLocalFilters(next); return }
    if (next.format!=='preview') next.release=''
    if (patch.format && next.tag && !catalog.some(b=>matchesFormat(b,next.format) && b.tags.includes(next.tag))) next.tag=''
    props.setStoreFilters(next)
    const url=storePath(location.pathname,next)
    if (previews!==(next.format==='preview')||cinema!==(next.format==='video')) {
      window.history.pushState(null,'',url)
      window.scrollTo(0,0)
    } else window.history.replaceState(null,'',url)
  }
  const reset=()=>change(previews?{...defaults,format:'preview'}:defaults)
  const personalList=store?[]:personalBooks(catalog,data).filter(b=>!isHistory||data.marks[b.key])
  const {selection,personal}=browse(store?catalog:[],filters,data)
  const list:Row[]=store?selection.map(({book,reason})=>({book,reason:filters.sort==='recent'?
    book.added+' 上架':['short','long'].includes(filters.sort)?(book.video?book.count+' 集':book.novel?book.count+' 章':book.pages+' 页'):reason})):
    personalList.filter(book=>{
      const mark=data.marks[book.key]
      return matches(book,query) && (tab==='all' || (tab==='saved' && data.favorites.includes(book.key)) ||
        (tab==='reading' && mark && !mark.finished) || (tab==='finished' && mark?.finished))
    }).map(book=>({book}))
  return <main className={'shell shelf '+(previews?'bookstore preview-channel':store?'bookstore':'personal')}>
    {previews ? <div className="preview-intro">
      <div>
        <h1><Clapperboard size={25}/>漫画预告</h1>
        <p>读几页开场，看看这部电影合不合你的口味。</p>
      </div>
      <button className="secondary" onClick={()=>go('studio')}><PenLine size={16}/>发布漫画预告</button>
    </div> : cinema ? <section className="cinema-channel">
      <div><span>星页放映室</span><h1>动画与短剧</h1>
        <p>按集观看，随时续播。视频只在按下播放后加载。</p>
        <div><button className="ink-button" onClick={()=>props.read({kind:'sample',id:'beacon'})}>试看《灯塔来信》</button>
        <a className="link" href="?view=guide&task=publish#video">发布视频<ArrowRight size={16}/></a></div>
      </div>
      <img src="./samples/beacon/poster.webp" alt=""/>
    </section> : store && <Hero {...props} key={filters.format} format={filters.format}/>}
    <section className="collection" aria-labelledby="shelf-title">
      <div className="shelf-toolbar">
        <div className="section-title">
          {store?<><h2 className="visually-hidden" id="shelf-title">书城作品</h2>
            <div role="group" aria-label="书城分区" className="media-tabs">
              {(Object.keys(mediaTabs) as (keyof typeof mediaTabs)[]).map(format=>
                <span className="media-tab" key={format}>
                  <button aria-label={mediaTabs[format]} aria-pressed={format===activeMedia} onClick={()=>change({format,tag:''})}>{format==='all'?<>全部<span className="media-long">作品</span></>:mediaTabs[format]}</button>
                  {format===activeMedia&&!lessons && <span className="book-count" role="status">{list.length}<span className="visually-hidden"> 部作品</span></span>}
                </span>)}
            </div></>:<h1 id="shelf-title">{isHistory?'阅读历史':'我的书架'}</h1>}
          {!store && <span className="book-count" aria-live="polite">{list.length}</span>}
        </div>
        <div className="shelf-controls">
          <label className="search">
            <Search size={17}/><input type="search" aria-label="搜索书名或作者" value={query} maxLength={120}
              placeholder={store?'搜索书名、署名、AI 或简介':'搜索书名或署名'} onChange={e=>change({query:e.target.value})}/>
            {query && <IconButton label="清除搜索" onClick={()=>change({query:''})}><X size={15}/></IconButton>}
          </label>
          {isHistory && <button className="subtle" disabled={!personalList.length} onClick={clear}><Trash2 size={17}/>清空历史</button>}
          <span className="divider"/>
          <div className="view-toggle">
            <IconButton label="网格视图" aria-pressed={layout==='grid'} onClick={()=>setLayout('grid')}><LayoutGrid/></IconButton>
            <IconButton label="列表视图" aria-pressed={layout==='list'} onClick={()=>setLayout('list')}><List/></IconButton>
          </div>
        </div>
      </div>
      {lessons?null:store?<StoreFilters filters={filters} change={change} reset={reset} personal={personal}/>:
        isHistory?<p className="history-hint">阅读记录仅保存在此浏览器中。</p>:
        <div className="personal-bar">
          <div className="tag-bar" aria-label="书架筛选" role="group">
            {(Object.keys(personalTabs) as (keyof typeof personalTabs)[]).map(id=>
              <button key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}>{personalTabs[id]}</button>)}
          </div>
          <p>收藏、读过和导入的作品只在本机显示。</p>
        </div>}
      {!store&&!isHistory&&props.active&&<ReaderSubscriptions books={personalList} open={props.openChapter}/>}
      {list.length ? <div className={'book-list '+layout}>
        {list.map((row,i)=><BookCard key={row.book.key} row={row} props={props} eager={i<5}/>)}
      </div>:lessons?<section className={'cinema-demos '+layout} aria-label="官方教学样例">
        <h2>两种观看方式</h2>
        <a href="?sample=beacon&ch=2&id=dawn">
          <img src="./samples/beacon/poster.webp" alt=""/>
          <div><small>独立视频 · 竖屏</small><h3>灯塔来信</h3><p>第 2 集　晨光回信</p></div><ChevronRight size={18}/>
        </a>
        <a href="?sample=tide&ch=1&page=1&focus=panels&cue=dawn">
          <img src="./samples/tide/sheet.webp" loading="lazy" alt=""/>
          <div><small>漫画片段 · 逐格</small><h3>纸船的回信</h3><p>第 2 格　灯光越过海面</p></div><ChevronRight size={18}/>
        </a>
        <p>以上是官方教学样例。作者上架的视频会显示在这个分区。</p>
      </section>:<div className="empty">
        {query || store?<Search/>:tab==='saved'?<Bookmark/>:isHistory?<History/>:<LibraryBig/>}
        <h2>{previews?'没有符合条件的预告':query || store?'没有找到相关作品':isHistory?'还没有阅读记录':tab==='saved'?'还没有收藏的作品':
          tab==='all'?'书架还是空的':'这里暂时没有作品'}</h2>
        <p>{previews?'试试其他上映状态或题材。':query || store?'试试其他书名、作者或题材。':'逛逛书城，点一下书签，喜欢的作品就会留在书架上。'}</p>
        <button className="secondary" onClick={()=>store || query?reset():go('store')}>
          {previews?'查看全部预告':store?'查看全部作品':query?'清除搜索':'去书城逛逛'}</button>
      </div>}
      {store && <div className="list-work"><span>有作品想与读者分享？</span>
        <a className="link" href={cinema?"?view=guide&task=publish#video":"?view=guide&task=publish#ai"}>让 AI 发布并上架<ArrowRight size={16}/></a>
        <a className="link" href="?view=guide#listing">提交作品清单</a>
        <a className="link" href={manualForm} target="_blank" rel="noreferrer">纠错或撤回</a>
      </div>}
      {view==='shelf' && <div className="add-line">
        <button onClick={add}><CirclePlus size={18}/>从 GitHub 仓库或本地添加作品</button>
      </div>}
    </section>
  </main>
}
