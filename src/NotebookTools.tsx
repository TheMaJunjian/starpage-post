import { useState } from 'react'
import {
  ArrowLeft, ArrowUp, NotebookPen, BookOpen, Bookmark, BookmarkCheck, BookmarkPlus, Check,
  GitFork, History, Map as MapIcon, Plus, Search, Trash2, Users, Volume2, Sparkles, type LucideIcon
} from 'lucide-react'
import { encodeRoute, routeLimit, spotId, spotLabel, type Route, type Spot } from './notebook.ts'
import { RecentPages } from './Readback.tsx'
import { CopyButton, Modal } from './ui.tsx'
import { FindWords, ReadAloud } from './ReadingWords.tsx'
import { Follow } from './ReaderSubscriptions.tsx'
import { ReadingCompanion } from './ReadingCompanion.tsx'
import { anchorSpot, knownCharacters, unlockedRoutes } from './guideAccess.ts'
import { guideNames, type GuideItem } from './readingGuide.ts'
import type { Navigation } from './NoteBar.tsx'
import { novelLink, readerLink } from './sources.ts'
import { asPlace } from './notebook.ts'
import type { ReactNode } from 'react'

const names={home:'阅读工具',pins:'我的书签',recap:'前情回看',search:'书内搜索',people:'人物发言',listen:'听读与口述',routes:'选读路线',guide:'此处导读',characters:'已读人物',branches:'我的选择'}
type Section=keyof typeof names
type Props=Navigation & {interact?:()=>void;visual?:ReactNode;thumbnail?:(s:Spot)=>string|undefined;start?:Section;guide?:GuideItem[];art?:string}

function Recap({book,go,notes,at,thumbnail}:Props){
  const [confirm,warn]=useState(false)
  return <>
    <p className="nt-description">显示最近停留过的 12 处，临时翻查不计入。点一处回看，再点「回到夹页」继续。</p>
    <RecentPages book={book} recent={notes.data.recent} at={at} thumbnail={thumbnail} pick={s=>{
      if(!notes.hold)notes.clip(at)
      go(s)
    }}/>
    {notes.data.recent.length>0&&<button className="link nt-clear" onClick={()=>{
      if(!confirm){warn(true);return}
      notes.save(d=>{d.recent=[];d.seen={};delete d.printed})
      notes.setRoute(undefined);warn(false)
    }}>{confirm?'确认清除本书足迹和已读范围':'清除本书足迹'}</button>}
  </>
}
function AuthorTrails({book,notes,at,go}:Omit<Navigation,'close'>) {
  const [selected,set]=useState('')
  const routes=unlockedRoutes(book,notes.data)
  if(!routes.length)return null
  const r=routes.find(t=>t.id===selected)
  const stops=r?.stops.map(s=>anchorSpot(book,s.at,at))??[]
  return <section className="nt-official">
    <h3>作者选读</h3>
    <p className="nt-description">只显示已读过全部节点并达到揭晓位置的路线。</p>
    <div className="nt-names">
      {routes.map(t=><button key={t.id} className="secondary" aria-pressed={r===t} onClick={()=>set(t.id)}>{t.title}</button>)}
    </div>
    {r&&<>
      <h3>{r.title} · {stops.length} 站</h3>
      {r.description&&<p className="nt-description">{r.description}</p>}
      {stops.map((s,i)=><div key={i} className="nt-pin">
        <button className="nt-jump" onClick={()=>{
          notes.setRoute({route:{name:r.title,stops},index:i});go(s)
        }}>{i+1} · {r.stops[i].title} {spotLabel(book,s)}</button>
      </div>)}
    </>}
    <h3>我的路线</h3>
  </section>
}
function Trails({book,notes,at,go}:Navigation){
  const {data,save,invite}=notes
  const [index,setIndex]=useState(invite?-1:Math.max(0,data.routes.length-1))
  const [title,setTitle]=useState('')
  const [remove,setRemove]=useState(false)
  const route=index<0?invite:data.routes[index]
  const own=index>=0&&route
  const included=route?.stops.some(s=>spotId(at)===spotId(s))
  const first=route?.stops[0]
  const url=first&&book.source.kind!=='local'&&route?
    ('novel'in book?novelLink(book,asPlace(first),location.href):readerLink(book.source,first,location.href,{language:first.language||'',images:!!first.images}))+encodeRoute(route):''
  function select(i:number){setRemove(false);setIndex(i)}
  function add(r:Route){
    save(d=>d.routes.push(r))
    select(data.routes.length-1)
    setTitle('')
  }
  function start(i:number){
    if(route){notes.setRoute({route:{name:route.name,stops:[...route.stops]},index:i});go(route.stops[i])}
  }
  return <>
    <AuthorTrails book={book} notes={notes} at={at} go={go}/>
    <p className="nt-description">把这本书里的精彩位置串起来。每条最多 {routeLimit} 站，按自己的顺序阅读。</p>
    {(invite||data.routes.length>0)&&<div className="nt-names">
      {invite&&<button className="secondary" aria-pressed={index<0} onClick={()=>select(-1)}>收到的路线</button>}
      {data.routes.map(({name},i)=><button key={i} className="secondary" aria-pressed={index===i} onClick={()=>select(i)}>{name}</button>)}
    </div>}
    {route&&<>
      <h3>{route.name} · {route.stops.length} 站</h3>
      {route.stops.map((s,i)=><div key={i} className="nt-pin">
        <button onClick={()=>start(i)}><small>{i+1}</small>{spotLabel(book,s)}</button>
        {own&&<>
          <button disabled={!i} aria-label={'上移第 '+(i+1)+' 站'} onClick={()=>save(()=>{const [v]=route.stops.splice(i,1);route.stops.splice(i-1,0,v)})}><ArrowUp size={16}/></button>
          <button aria-label={'移除第 '+(i+1)+' 站'} onClick={()=>save(()=>route.stops.splice(i,1))}><Trash2 size={16}/></button>
        </>}
      </div>)}
      <div className="nt-buttons">
        {own?<button className="secondary" disabled={included||route.stops.length>=routeLimit} onClick={()=>save(()=>route.stops.push(at))}>
          {included?<Check size={16}/>:<Plus size={16}/>}{included?'已在路线中':'加入当前位置'}</button>:
          <button className="secondary" disabled={data.routes.length>=30} onClick={()=>add({name:route.name,stops:[...route.stops]})}>保存到本机</button>}
        {first&&<button className="primary" onClick={()=>start(0)}>开始选读</button>}
      </div>
      {!!url&&<><div className="nt-query"><input aria-label="选读路线链接" readOnly value={url} onFocus={e=>e.target.select()}/>
        <CopyButton text={url} label="复制路线" className="secondary"/></div>
        <p className="nt-description">只分享公开作品的位置、顺序和路线名。后续改动不会更新旧链接。</p></>}
      {own&&<button className="link nt-clear" onClick={()=>{
        if(!remove){setRemove(true);return}
        save(d=>d.routes.splice(index,1));select(invite?-1:0)
      }}>{remove?'确认删除这条路线':'删除路线'}</button>}
    </>}
    {data.routes.length<30&&<form className="nt-query" onSubmit={e=>{e.preventDefault();if(title.trim())add({name:title.trim(),stops:[at]})}}>
      <input aria-label="新路线名称" value={title} onChange={e=>setTitle(e.target.value)} placeholder="新路线名称" maxLength={40}/>
      <button className="secondary" disabled={!title.trim()}><Plus size={16}/>从这里新建</button>
    </form>}
  </>
}

export default function NotebookTools(props:Props){
  const {book,notes,at,go,close,visual,guide=[],art}=props
  const {data,hold}=notes
  const characters=knownCharacters(book,data)
  const [section,set]=useState<Section>(props.start??'home')
  const pinned=data.pins.some(s=>spotId(s)===spotId(at))
  const item=(id:Section,Icon:LucideIcon,hint:string)=><button className="nt-item" onClick={()=>set(id)}>
    <Icon/><span>{names[id]}<small>{hint}</small></span></button>
  const hasSpeakers=!('novel'in book)&&book.comic.chapters.some(ch=>ch.pages.some(p=>(p.transcript??p.dialogue?.lines)?.some(l=>l.speaker)))
  return <Modal key={section} title={names[section]} close={close} variant="nt-dialog"
    action={section!=='home'?<button className="link nt-back" onClick={()=>set('home')}><ArrowLeft size={16}/>工具</button>:undefined}>
    {section==='home'&&<>
      <div className="nt-where"><small>{'novel'in book?book.novel.title:book.comic.title}</small>
        <strong>{spotLabel(book,at)}</strong>
        <div className="nt-buttons">
          <button disabled={!pinned&&data.pins.length>=500} className="secondary" onClick={()=>notes.togglePin(at)}>
            {pinned?<BookmarkCheck size={17}/>:<BookmarkPlus size={17}/>}{pinned?'移除书签':data.pins.length>=500?'书签已满':'添加书签'}</button>
          <button className="secondary" onClick={()=>{if(hold){notes.clip();go(hold)}else{notes.clip(at);close()}}}>
            <BookOpen size={17}/>{hold?'回到夹页':'临时夹页'}</button>
        </div>
      </div>
      <div className="nt-grid">
        {guide.length>0&&item('guide',Sparkles,[...new Set(guide.map(it=>guideNames[it.kind]))].slice(0,2).join(' · '))}
        {!!notes.branches.length&&item('branches',GitFork,'回到任一选择点')}
        {props.interact&&<button className="nt-item" onClick={props.interact}><NotebookPen/>
          <span>批注与配音<small>私人标记、试配与分享</small></span></button>}
        {item('pins',Bookmark,data.pins.length+' 处标记')}
        {item('recap',History,'最近读过的内容')}
        {item('search',Search,'novel'in book?'查找段落':'台词与画内字')}
        {item('listen',Volume2,hasSpeakers?'分角色朗读与复读':'点句朗读与复读')}
        {hasSpeakers&&item('people',Users,'查看角色上次发言')}
        {characters.length>0&&item('characters',Users,'按已读位置解锁')}
        {item('routes',MapIcon,notes.invite?'有一条收到的路线':'编排与分享')}
        <Follow book={book}/>
        {visual}
      </div>
      <p className="nt-description">{book.source.kind==='local'?'本地试读的记录只在本次打开期间有效。':'书签、订阅与阅读足迹保存在此浏览器。'}临时夹页后，翻查不会改变续读位置。</p>
    </>}
    {section==='pins'&&<>
      <p className="nt-description">书签按添加时间排列。需要暂时翻查时，先夹住当前页。</p>
      {!data.pins.length&&<p className="nt-empty">还没有书签。回到工具，点「添加书签」记下当前位置。</p>}
      {data.pins.map(s=><div className="nt-pin" key={spotId(s)}>
        <button onClick={()=>go(s)}><Bookmark size={17}/>{spotLabel(book,s)} {s.language}</button>
        <button aria-label={'删除书签 '+spotLabel(book,s)} onClick={()=>notes.togglePin(s)}><Trash2 size={16}/></button>
      </div>)}
    </>}
    {section==='recap'&&<Recap {...props}/>}
    {section==='guide'&&<ReadingCompanion {...props} items={guide} art={art}/>}
    {section==='branches'&&<>
      <p className="nt-description">本次打开期间最近的 32 个选择。点选后回到当时的位置，后面的选择会撤销。</p>
      {notes.branches.map(({from,title,to},i)=><button key={i} className="nt-hit" onClick={()=>{
        notes.setBranches(previous=>previous.slice(0,i))
        notes.setRoute(undefined)
        go(from)
      }}><span><small>{spotLabel(book,from)} → {spotLabel(book,to)}</small>{i+1}　{title}</span></button>)}
    </>}
    {section==='characters'&&characters.map((item,i)=>{
      const spot=anchorSpot(book,item.at,at)
      return <section key={i} className="nt-companion"><small>{spotLabel(book,spot)}</small>
        <h3>{item.title}</h3><p>{item.text}</p>
        <button className="secondary" onClick={()=>{if(!hold)notes.clip(at);go(spot)}}>回看原文</button>
      </section>
    })}
    {section==='routes'&&<Trails {...props}/>}
    {(section==='search'||section==='people')&&<FindWords book={book} notes={data} go={go} at={at} people={section==='people'}/>}
    {section==='listen'&&<ReadAloud book={book} go={go} at={at} notes={notes}/>}
    {notes.unavailable&&<p role="alert">本机存储空间不足或不可用，改动只在本次阅读中有效。</p>}
  </Modal>
}
