import { Credits } from './Credits.tsx'
import { useState } from 'react'
import {
  ArrowUpRight, BookOpen, Bookmark, Clapperboard, ExternalLink, Film, Languages, PenLine,
  Share2, Ticket, Trash2, View,
} from 'lucide-react'
import { describe, resumePosition, type Book, type Position, type Progress } from './model.ts'
import { availableLanguages } from './editions.ts'
import { destinationName, releaseText, trailerKinds, artLabels, type Trailer } from './trailer.ts'
import { sourcePage } from './sources.ts'
import { IconButton } from './ui.tsx'
import type { View as SiteView } from './Shelf.tsx'
import { SupportPanel } from './SupportPanel.tsx'

export function FilmDestination({trailer}: {trailer:Trailer}) {
  const {link,ad}=trailer
  if (!link) return null
  return <a className="film-destination" href={link} target="_blank"
    rel={'noopener noreferrer nofollow'+(ad?' sponsored':'')} referrerPolicy="no-referrer">
    <span>前往{destinationName(link)}<small>作者提供的站外链接，可能包含剧透</small></span><ArrowUpRight size={18}/>
  </a>
}

type Props = {
  book:Book
  mark?:Progress
  read:(pos:Position, lang?:string)=>void
  go:(view:SiteView)=>void
  saved:boolean
  favorite:()=>void
  share:()=>void
  remove:()=>void
}
export function TrailerPage({book,mark,read,go,saved,favorite,share,remove}:Props) {
  const {comic, source}=book
  const trailer=comic.trailer!
  const [bad,setBad]=useState(false)
  const languages=availableLanguages(comic)
  const demo=source.kind==='sample'
  const local=source.kind==='local'
  const pos=resumePosition(comic,mark)
  const continuing=pos.chapter>0 || pos.page>0
  const first={chapter:0,page:0}
  return <main className="shell film">
    <section className={'film-feature'+(demo?' film-demo':'')} aria-labelledby="film-title">
      <div className="film-scene">
        {bad ? <span><Film/>封面暂不可用</span> :
          <img src={book.image(comic.cover)} fetchPriority="high" alt={comic.title+' 预告封面'}
            referrerPolicy="no-referrer" onError={()=>setBad(true)}/>}
      </div>
      <div className="film-intro">
        <div className="film-kicker">
          <Clapperboard size={17}/>漫画预告
          {trailer.ad && <strong>广告</strong>}
          <span>{trailerKinds[trailer.kind]}</span><span>{artLabels[trailer.ai]}</span>
        </div>
        <h1 id="film-title">{comic.title}</h1>
        <div className="film-meta">
          {comic.tags.map((tag,i)=><span key={i}>{tag}</span>)}
          {trailer.runtimeMinutes && <span>正片 {trailer.runtimeMinutes} 分钟</span>}
        </div>
        <div className="film-release"><Ticket size={16}/>{releaseText(trailer)}</div>
        <p>{trailer.hook}</p>
        <div className="film-actions">
          <button className="primary" onClick={()=>read(pos)}><BookOpen size={18}/>
            {continuing?'继续预告':mark?.finished?'重看预告':'阅读预告'}<span>{describe(book).pages} 页</span>
          </button>
          <IconButton label={saved?'取消收藏':'收藏预告'} aria-pressed={saved} onClick={favorite}>
            <Bookmark fill={saved?'currentColor':'none'}/>
          </IconButton>
          {!local && <IconButton label="分享漫画预告" onClick={share}><Share2/></IconButton>}
        </div>
        {(!!languages.length || continuing) && <div className="film-languages">
          {continuing && <button onClick={()=>read(first)}>从头读</button>}
          {!!languages.length && <Languages size={16} aria-label="翻译"/>}
          {languages.map(l=><button key={l.code} lang={l.code} dir="auto" onClick={()=>read(first,l.code)}>{l.name}</button>)}
        </div>}
      </div>
    </section>
    <div className="film-notes">
      <section>
        <h2><Film size={20}/>故事从这里开始</h2>
        <p>{comic.description}</p>
        <div className="film-credit">
          <span>漫画预告 · {comic.author}</span>
          {source.kind==='github' && <a href={sourcePage(source)} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={14}/><bdi>{source.repo}</bdi></a>}
          {local && <span>仅本机试读</span>}
          {!demo && <button onClick={remove}><Trash2 size={14}/>移出书架</button>}
        </div>
        <p className="film-notice">{trailer.kind==='fictional'?'这是虚构电影的概念预告，暂无正片。':'上映状态、影片信息与授权情况由发布者声明。各地区的档期和观看渠道请以片方信息为准。'}</p>
        <Credits work={comic}/>
        <FilmDestination trailer={trailer}/>
        <SupportPanel book={book}/>
      </section>
      <section>
        <h2><Ticket size={21}/>适合你吗？</h2>
        <dl>
          <div><dt>氛围</dt><dd>{trailer.tone}</dd></div>
          <div><dt>适合</dt><dd>{trailer.audience}</dd></div>
          {trailer.contentNote && <div><dt>提醒</dt><dd>{trailer.contentNote}</dd></div>}
        </dl>
      </section>
    </div>
    <section className="film-create">
      <View size={23}/>
      <div><h2>已经画好漫画预告？</h2><p>整理成稿和影片资料，向观众分享简介与漫画。</p></div>
      <button className="ink-button" onClick={()=>go('studio')}><PenLine size={16}/>发布漫画预告</button>
    </section>
  </main>
}
