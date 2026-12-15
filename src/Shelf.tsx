import { useRef, useState, type TouchEvent } from 'react'
import { ArrowRight, BookOpen, Bookmark, ChevronLeft, ChevronRight, CirclePlus, Clapperboard, Ellipsis,
  History, LayoutGrid, LibraryBig, List, Moon, PenLine, Search, Sun, Trash2, X } from 'lucide-react'
import { chaptersLabel, coverUrl, samples, trailerDemo, timeLabel, type Preferences, type ShelfData } from './library.ts'
import { describe, type Book, type Entry, type Progress, type Source } from './model.ts'
import { PROJECT_URL } from './sources.ts'
import { Cover, GitHub, IconButton } from './ui.tsx'

export type View = 'shelf' | 'history' | 'guide' | 'check' | 'trailer' | 'studio'
type HeaderProps = {view: View; go: (v: View) => void; dark: boolean; setDark: () => void; add: () => void }
const sections = [
  {id: 'shelf', label: '书架', Icon: LibraryBig},
  {id: 'trailer', label: '漫画预告', Icon: Clapperboard},
  {id: 'history', label: '阅读历史', Icon: History},
  {id: 'guide', label: '创作指南', Icon: PenLine},
] as const
export function Header({view, go, dark, setDark, add}: HeaderProps) {
  const section = view==='check'?'guide':view==='studio'?'trailer':view
  return <header className="masthead">
    <div className="shell mast-inner">
      <button className="brand" onClick={() => go('shelf')} aria-label="爱漫邮局 AimanPost 首页">
        <img height="44" width="44" src="./mark.svg" alt=""/>
        <span>爱漫邮局<small lang="en">AimanPost</small></span>
      </button>
      <nav aria-label="主导航">
        {sections.map(({id,label,Icon}) => <button key={id} className={section === id ? 'current' : ''}
          aria-current={view === id ? 'page' : undefined} onClick={() => go(id)}>
          <Icon size={18}/>{label}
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
    <span>爱漫邮局 <span className="footer-dot">·</span> AimanPost</span>
    <button onClick={() => go('guide')}>创作指南</button>
    <button onClick={() => go('check')} aria-label="打开发布前检查">发布前检查</button>
    <a href={PROJECT_URL} target="_blank" rel="noreferrer"><GitHub size={16}/>GitHub</a>
  </footer>
}

type Common = { data: ShelfData; read: (s: Source) => void; favorite: (key: string) => void }
function Hero({ data, read, favorite }: Common) {
  const [slide, setSlide] = useState(0)
  const book = samples[slide]
  const c = book.comic
  const mark = data.marks[book.key]
  const saved = data.favorites.includes(book.key)
  const touch = useRef({x: 0, y: 0})
  const move = (delta: number) => setSlide(i => (i + samples.length + delta) % samples.length)
  function swipe(e: TouchEvent) {
    const x = e.changedTouches[0].clientX - touch.current.x
    const y = e.changedTouches[0].clientY - touch.current.y
    if (Math.abs(x) > Math.max(48, Math.abs(y) * 2)) move(x < 0 ? 1 : -1)
  }
  return <section className={'hero hero-' + slide} aria-label="精选漫画" aria-roledescription="轮播"
    onTouchStart={e => { touch.current = {x: e.touches[0].clientX, y: e.touches[0].clientY} }}
    onTouchEnd={swipe}>
    <img className="hero-art" src={book.image('banner.webp')} fetchPriority="high" alt="" key={book.key}
      srcSet={book.image('banner-1440.webp') + ' 1440w, ' + book.image('banner.webp') + ' 2172w'}
      sizes="(max-width: 515px) 640px, (max-width: 850px) 840px, (max-width: 1366px) 80vw, 1095px"/>
    <div className="hero-scrim"/>
    <div className="hero-copy" aria-live="polite">
      <span className="recommend">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor">
          <path d="M10 1C11 9 12 10 19 11C12 12 11 13 10 21C9 13 8 12 1 11C8 10 9 9 10 1ZM19 13C19.6 17 20 18 24 18.5C20 19 19.6 20 19 24C18.4 20 18 19 14 18.5C18 18 18.4 17 19 13Z"/>
        </svg>
        精选漫画
      </span>
      <h1>{c.title}</h1>
      <div className="hero-meta">
        {c.tags.map(tag => <span key={tag}>{tag}</span>)}<span>{chaptersLabel(c.chapters.length)}</span>
      </div>
      <p>{c.description}</p>
      <div className="hero-actions">
        <button className="primary" onClick={() => read(book.source)}><BookOpen size={20}/>
          {mark?.finished ? '重新阅读' : mark ? '继续阅读' : '开始阅读'}
        </button>
        <IconButton label={saved ? '取消收藏' : '收藏漫画'} aria-pressed={saved} className="save-feature" onClick={() => favorite(book.key)}>
          <Bookmark size={20} fill={saved ? 'currentColor' : 'none'}/>
        </IconButton>
      </div>
    </div>
    <div className="hero-dots">
      {samples.map((b, i) => <button key={b.key} aria-label={'查看推荐「' + b.comic.title + '」'}
        aria-pressed={slide === i} onClick={() => setSlide(i)}/>)}
    </div>
    <div className="hero-nav">
      <IconButton label="上一部推荐" onClick={() => move(-1)}><ChevronLeft/></IconButton>
      <IconButton label="下一部推荐" onClick={() => move(1)}><ChevronRight/></IconButton>
    </div>
  </section>
}

type ShelfProps = Common & {
  isHistory: boolean
  cache: Map<string, Book>
  details: (entry: Entry) => void
  add: () => void
  layout: Preferences['layout']
  setLayout: (layout: Preferences['layout']) => void
  clear: () => void
  go: (v: View) => void
}
function progressText(mark: Progress) {
  return mark.finished ? '已读完' : `第 ${mark.chapter + 1} 话 · 第 ${mark.page + 1} 页`
}
export function Shelf(props: ShelfProps) {
  const {cache, data, isHistory, layout, read, favorite, details, add, clear, setLayout, go} = props
  const Heading = isHistory ? 'h2' : 'h3'
  const [savedOnly, setSavedOnly] = useState(false)
  const [query, setQuery] = useState('')
  const search = query.toLocaleLowerCase().trim()
  const withDemo = data.marks[trailerDemo.key] || data.favorites.includes(trailerDemo.key) ||
    (search && (trailerDemo.comic.title.includes(search) || '漫画预告'.includes(search)))
  const all = [...data.entries, ...samples.map(describe), ...(withDemo ? [describe(trailerDemo)] : [])]
  const full = isHistory ? all.filter(e => data.marks[e.key]).sort((a,b) =>
    data.marks[b.key].updated - data.marks[a.key].updated) : all
  const list = full.filter(entry =>
    (!savedOnly || data.favorites.includes(entry.key)) &&
    (!search || [entry.title, entry.author, ...entry.tags, entry.preview ? '漫画预告' : '',
      entry.source.kind === 'github' ? entry.source.repo : ''].join(' ').toLocaleLowerCase().includes(search)))
  return <main className="shell shelf">
    {!isHistory && <Hero data={data} read={read} favorite={favorite}/>}
    <section className="collection" aria-labelledby="shelf-title">
      <div className="shelf-toolbar">
        <div className="section-title">
          {isHistory ? <h1 id="shelf-title">阅读历史</h1> : <h2 id="shelf-title">我的书架</h2>}
          <span className="book-count">{list.length}</span>
        </div>
        <div className="shelf-controls">
          <label className="search">
            <Search size={17}/><input type="search" aria-label="搜索漫画或作者" value={query}
              placeholder="搜索漫画或作者" onChange={e => setQuery(e.target.value)}/>
            {query && <IconButton label="清除搜索" onClick={() => setQuery('')}><X size={15}/></IconButton>}
          </label>
          {isHistory ?
            <button className="subtle" disabled={!full.length} onClick={clear}><Trash2 size={17}/>清空历史</button> :
            <button className={'subtle only-saved' + (savedOnly ? ' selected' : '')} aria-pressed={savedOnly}
              onClick={() => setSavedOnly(!savedOnly)}><Bookmark size={17} fill={savedOnly ? 'currentColor' : 'none'}/>收藏</button>
          }
          <span className="divider"/>
          <div className="view-toggle">
            <IconButton label="网格视图" aria-pressed={layout === 'grid'} onClick={() => setLayout('grid')}><LayoutGrid/></IconButton>
            <IconButton label="列表视图" aria-pressed={layout === 'list'} onClick={() => setLayout('list')}><List/></IconButton>
          </div>
        </div>
      </div>
      {isHistory && full.length > 0 && <p className="history-hint">阅读记录仅保存在此浏览器中。</p>}
      {list.length > 0 ?
        <div className={'book-list ' + layout}>
          {list.map((entry, i) => {
            const mark = data.marks[entry.key]
            const saved = data.favorites.includes(entry.key)
            const url = coverUrl(entry, cache)
            const origin = entry.source.kind === 'local' ? '本地' : entry.source.kind === 'github' ? entry.source.repo : entry.tags.join(' · ')
            return <article className="book" key={entry.key}>
              <button className="cover-link" onClick={() => read(entry.source)}
                aria-label={'阅读「'+entry.title+'」' + (mark ? ' ' + progressText(mark) : '')}>
                <Cover url={url} title={entry.title} key={url} eager={i < 5}/>
                {entry.preview && <span className="film-ribbon">{entry.ad?'广告 · ':''}预告</span>}
                {saved && <span className="ribbon"><Bookmark size={14} fill="currentColor"/></span>}
                {mark && <span className="progress-tag">{progressText(mark)}</span>}
              </button>
              <div className="book-info">
                <div className="book-row">
                  <Heading><button title={entry.title} onClick={() => read(entry.source)}>{entry.title}</button></Heading>
                  <IconButton className="details-link" label={entry.title + ' 详情'} onClick={() => details(entry)}><Ellipsis/></IconButton>
                </div>
                <p><span>{origin}</span><span>{entry.preview?'漫画预告':chaptersLabel(entry.count)}</span></p>
                {isHistory && mark && <time dateTime={new Date(mark.updated).toISOString()}>{timeLabel(mark.updated)}</time>}
                {layout === 'list' && mark && <small>{progressText(mark)}</small>}
              </div>
              {layout === 'list' && <button className="read-link link" onClick={() => read(entry.source)}>
                {mark ? mark.finished ? '重新阅读' : '继续阅读' : '开始阅读'}<ArrowRight size={16}/>
              </button>}
            </article>
          })}
        </div> :
        <div className="empty">
          {query ? <Search/> : savedOnly ? <Bookmark/> : <History/>}
          <Heading>{query ? '没有找到相关漫画' : savedOnly ? '还没有收藏的漫画' : '还没有阅读记录'}</Heading>
          <p>{query ? '试试其他书名、作者或标签。' : savedOnly ? '点按作品上的书签，就能在这里找到它。' : '从书架选一本漫画，读过的作品会出现在这里。'}</p>
          <button className="secondary" onClick={() => {
            if (query) setQuery('')
            else if (savedOnly) setSavedOnly(false)
            else go('shelf')
          }}>{query ? '清除搜索' : '返回书架'}</button>
        </div>}
      {!isHistory && !savedOnly && !query && <div className="add-line">
        <button onClick={add}><CirclePlus size={18}/>从 GitHub 仓库或本地文件夹添加漫画</button>
      </div>}
    </section>
  </main>
}
