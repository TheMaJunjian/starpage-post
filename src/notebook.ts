import { comicLocation } from './comicLabels.ts'
import { readingSteps } from './transcript.ts'
import { focusOf, linkedSteps, panelFocus, switchFocus } from './guided.ts'
import { isObject, positionFor, type Book, type Edition, type Page, type Position } from './model.ts'
import { novelLanguages, type Place, type Work } from './novel.ts'
import { availableLanguages } from './editions.ts'

// No excerpts, chapter names, image URLs or image bytes are persisted here.
import { parseCut } from './audioFiles.ts'
export type Spot = Position & { cut?:string; paragraph?:number; offset?:number; language?:string; images?:boolean; fingerprint?:number }
export type Route = { name:string; stops:Spot[] }
export type Stamp = {spot:Spot; times:number}
export type VoicePrefs = { enabled:boolean; names:'auto'|'always'|'never'; online:boolean; picks:Record<string,number> }
export type Notebook = { pins:Spot[]; recent:Stamp[]; seen:Record<string,[number,number][]>; printed?:Record<string,string[]>; routes:Route[]; voices?:Record<string,VoicePrefs> }
export const emptyNotes=():Notebook=>({pins:[],recent:[],seen:{},routes:[]})
export const routeLimit=24
export const keyFor=(key:string)=>'notebook:'+key

// A cheap change detector, never used as proof of a publication version.
export function fingerprint(value:string) {
  let n=2166136261
  for(let i=0;i<value.length;i++) n=Math.imul(n^value.charCodeAt(i),16777619)
  return n>>>0
}
function identity(book:Work,c:number,p:number) {
  return 'novel' in book?book.novel.chapters[c]?.id:book.comic.chapters[c]?.pages[p]?.src
}
export function novelSpot(book:Work,place:Place):Spot {
  return {...(place.cut&&{cut:place.cut}),chapter:place.chapter,page:0,paragraph:place.paragraph,offset:place.offset,
    language:place.language,fingerprint:fingerprint(identity(book,place.chapter,0)??'')}
}
export function comicSpot(book:Book,pos:Position,edition:Edition):Spot {
  const {chapter,page,cue,line,pace,phase}=pos
  const current=book.comic.chapters[chapter].pages[page]
  const focus=pos.focus==='page'&&!current.dialogue?undefined:pos.focus
  return {chapter,page,focus,cue,line,pace,phase,...edition,fingerprint:fingerprint(identity(book,chapter,page)!)}
}
export function asPlace(s:Spot):Place {
  return {...(s.cut&&{cut:s.cut}),chapter:s.chapter,paragraph:s.paragraph??0,offset:s.offset??0,language:s.language||''}
}
const validInt=(n:unknown,max=20000):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=max
const token=(s:unknown)=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(s)?s:undefined
const cueToken=(s:unknown)=>typeof s==='string'&&s.startsWith('~')&&token(s.slice(1))?s:token(s)
const languages=new WeakMap<Work,Set<string>>()
function supportsLanguage(book:Work,language:string) {
  let choices=languages.get(book)
  if(!choices){
    choices=new Set('novel'in book?novelLanguages(book.novel):availableLanguages(book.comic).map(t=>t.code))
    languages.set(book,choices)
  }
  return choices.has(language)
}
export function readSpot(book:Work,v:unknown):Spot|undefined {
  if(!isObject(v)||!validInt(v.chapter)||!validInt(v.page)) return
  const {chapter,page}=v
  const id=identity(book,chapter,page)
  if(!id||v.fingerprint!==undefined&&fingerprint(id)!==v.fingerprint)return
  const language=token(v.language)||''
  if(v.language!=null&&(v.language!==language||language&&!supportsLanguage(book,language)))return
  if('novel' in book){
    if(page!==0||!validInt(v.paragraph,19999)) return
    if(v.cut!==undefined&&!parseCut(v.cut))return
    return novelSpot(book,{chapter,language,paragraph:v.paragraph,...(typeof v.cut==='string'&&{cut:v.cut}),
      offset:typeof v.offset==='number'&&v.offset>=0&&v.offset<=1?v.offset:0})
  }
  if(v.focus!=null&&(typeof v.focus!=='string'||!['page','panels','spotlight','dialogue','linked','transcript'].includes(v.focus)))return
  const desired:Position={chapter,page,focus:v.focus as Position['focus'],cue:cueToken(v.cue),line:token(v.line),
    pace:v.pace==='art'?'art':undefined,phase:v.phase==='before'||v.phase==='after'?v.phase:undefined}
  const pos=positionFor(book.comic,desired)
  if(v.cue&&v.cue!==pos.cue||v.line&&v.line!==pos.line) return
  return comicSpot(book,pos,{language,images:!!language&&v.images===true})
}
export function spotId(s:Spot) {
  return [s.chapter,s.page,s.paragraph,s.cue,s.focus,s.line,s.phase,s.language||'',s.images?1:0].join('/')+(s.cut?'/'+s.cut:'')
}
export function spotLabel(book:Work,s:Spot) {
  if('novel' in book)return '第 '+(s.chapter+1)+' 章 · 第 '+((s.paragraph||0)+1)+' 段'+(s.cut?' · 选句':'')
  const p=book.comic.chapters[s.chapter].pages[s.page]
  const link=switchFocus(p,s,'page')
  const panel=p.panels?.findIndex(x=>x.id===link.cue)??-1
  const line=(p.transcript??p.dialogue?.lines)?.findIndex(x=>x.id===link.line)??-1
  return comicLocation(book.comic.chapters[s.chapter].title,s.chapter,p,s.page,true)+(panel>=0?' · '+(panel+1)+' 格':'')+
    (line>=0?' · '+(line+1)+' 句':'')+(s.phase?' · 原画':'')
}

function rangeKey(book:Work,s:Spot) {
  const id=identity(book,s.chapter,s.page)||''
  const file='novel'in book?book.novel.chapters[s.chapter]?.translations?.[s.language||'']?.src||'':''
  return s.chapter+'.'+s.page+'.'+fingerprint(id+'|'+file)
}
function visitedCode(page:Page,s:Spot) {
  const f=focusOf(page,s)
  if(f==='page')return 0
  if(!s.cue||s.phase)return -1
  if(panelFocus(f))return 1+(page.panels?.findIndex(p=>p.id===s.cue)??-2)
  const index=(page.transcript??page.dialogue?.lines)?.findIndex(l=>l.id===s.cue)??-1
  if(index>=0)return index+1000
  const silent=f==='transcript'?readingSteps(page).find(l=>l.id===s.cue)?.panelId:linkedSteps(page)?.find(l=>l.id===s.cue)?.panelId
  return 1+(page.panels?.findIndex(p=>p.id===silent)??-2)
}
function markRange(list:[number,number][],first:number,last:number) {
  if(first<0||last<first)return
  let i=0
  while(i<list.length&&list[i][1]<first-1)i++
  let j=i
  while(j<list.length&&list[j][0]<=last+1){
    first=Math.min(first,list[j][0]);last=Math.max(last,list[j][1]);j++
  }
  list.splice(i,j-i,[first,last])
}
export function noteVisit(data:Notebook,book:Work,spot:Spot,visible?:[number,number]) {
  const id=spotId(spot)
  const key=rangeKey(book,spot)
  const ranges=data.seen[key]??=[]
  if('novel'in book)markRange(ranges,visible?.[0]??spot.paragraph!,visible?.[1]??spot.paragraph!)
  else {
    const page=book.comic.chapters[spot.chapter].pages[spot.page]
    const code=visitedCode(page,spot)
    if (page.transcript&&code>0) {
      // Unlike a numeric line offset, an author's stable ID survives insertions.
      // A jump to one line is never evidence of reading its entire panel.
      const ids=(data.printed??={})[key]??=[]
      const id=code>=1000?'l:'+spot.cue:'p:'+page.panels![code-1].id
      if (!ids.includes(id)) ids.push(id)
    } else markRange(ranges,code,code)
  }
  if(data.recent[0]&&spotId(data.recent[0].spot)===id){data.recent[0].spot=spot;return}
  const found=data.recent.findIndex(it=>spotId(it.spot)===id)
  const old=found>=0?data.recent.splice(found,1)[0].times:0
  data.recent.unshift({spot,times:old+1})
  data.recent.length=Math.min(60,data.recent.length)
}
export function hasRead(data:Notebook,book:Work,s:Spot) {
  const key=rangeKey(book,s)
  const list=data.seen[key]
  if(!list)return false
  const contains=(code:number)=>code>=0&&list.some(([a,b])=>a<=code&&b>=code)
  if('novel'in book)return contains(s.paragraph??0)
  if(contains(0))return true
  const page=book.comic.chapters[s.chapter]?.pages[s.page]
  if(!page)return false
  // Explicitly visiting every panel covers the page, including unassigned
  // text. No cursor, "finished" flag, preloaded page or final cue is evidence.
  const count=page.panels?.length
  if(count&&list.some(([a,b])=>a<=1&&b>=count))return true
  const code=visitedCode(page,s)
  const seen=page.transcript?data.printed?.[key]:undefined
  const panelSeen=(i:number)=>contains(i+1)||!!seen?.includes('p:'+page.panels![i].id)
  if(seen&&count&&page.panels!.every((_,i)=>panelSeen(i)))return true
  if(code<1000)return code>0&&panelSeen(code-1)
  if(page.transcript?seen?.includes('l:'+s.cue):contains(code))return true
  const line=(page.transcript??page.dialogue?.lines)?.[code-1000]
  const panel=line?.panelId??(line&&page.transcript?readingSteps(page).find(l=>l.id===line.id)?.panelId:undefined)
  const index=panel?page.panels?.findIndex(p=>p.id===panel)??-1:-1
  return index>=0&&panelSeen(index)
}
export function readNotes(book:Work,value:unknown):Notebook {
  const d=emptyNotes()
  if(!isObject(value))return d
  // Only opt-in changes, indexed by language and opaque speaker/voice IDs.
  // Do not persist role names, sample lines or the browser's voice inventory.
  if('comic'in book&&isObject(value.voices))for(const [lang,v] of Object.entries(value.voices).slice(0,64)){
    if(!/^[a-z]{2,3}(-[a-z0-9]{1,8})*$/.test(lang)||!isObject(v))continue
    const picks:Record<string,number>={}
    if(isObject(v.picks))for(const [id,voice] of Object.entries(v.picks).slice(0,512)){
      if(/^(n|s\d{1,10})$/.test(id)&&typeof voice==='number'&&Number.isSafeInteger(voice)&&voice>=0)picks[id]=voice
    }
    ;(d.voices??={})[lang]={enabled:v.enabled!==false,online:v.online===true,names:v.names==='always'||v.names==='never'?v.names:'auto',picks}
  }
  if(isObject(value.seen))for(const [key,ranges] of Object.entries(value.seen)){
    if(!/^\d+\.\d+\.\d+$/.test(key)||!Array.isArray(ranges))continue
    d.seen[key]=ranges.filter(r=>Array.isArray(r)&&validInt(r[0])&&validInt(r[1])&&r[0]<=r[1])
  }
  if('comic'in book&&isObject(value.printed))for(const [key,ids] of Object.entries(value.printed)){
    if(!Object.hasOwn(d.seen,key)||!Array.isArray(ids))continue
    const [c,p]=key.split('.').map(Number)
    const page=book.comic.chapters[c]?.pages[p]
    if(!page?.transcript)continue
    const allowed=new Set([...page.transcript.map(l=>'l:'+l.id),...page.panels?.map(b=>'p:'+b.id)??[]])
    const kept=ids.filter(id=>allowed.has(id)).slice(0,640)
    if(kept.length)(d.printed??={})[key]=kept
  }
  if(Array.isArray(value.pins)) for(const raw of value.pins.slice(0,500)){
    const s=readSpot(book,raw)
    if(s)d.pins.push(s)
  }
  if(Array.isArray(value.recent))for(const raw of value.recent.slice(0,60)){
    const spot=readSpot(book,raw?.spot)
    if(spot)d.recent.push({spot,times:validInt(raw.times)?raw.times:1})
  }
  if(Array.isArray(value.routes))for(const raw of value.routes.slice(0,30)){
    if(typeof raw?.name!=='string'||!Array.isArray(raw.stops))continue
    const stops:Spot[]=[]
    for(const item of raw.stops.slice(0,routeLimit)){
      const s=readSpot(book,item)
      if(s)stops.push(s)
    }
    d.routes.push({name:raw.name.slice(0,40),stops})
  }
  return d
}

// Routes are inert, same-work locators only. Never include captions, private
// bookmarks or fetchable URLs. Fragments aren't sent in HTTP requests.
export function encodeRoute(route:Route) {
  return '#route='+encodeURIComponent(JSON.stringify([route.name.slice(0,40),route.stops.map(s=>
    [s.chapter,s.page,s.paragraph,s.focus,s.cue,s.line,s.pace,s.phase,s.language,s.images?1:0,s.fingerprint,...(s.cut?[s.cut]:[])])]))
}
export function decodeRoute(book:Work,hash:string):Route|undefined {
  if(book.source.kind==='local'||!hash.startsWith('#route=')||hash.length>16000)return
  try {
    const raw=JSON.parse(decodeURIComponent(hash.slice(7)))
    if(!Array.isArray(raw)||typeof raw[0]!=='string'||!Array.isArray(raw[1])||!raw[1].length||raw[1].length>routeLimit)return
    const stops:Spot[]=[]
    for(const it of raw[1]){
      if(!Array.isArray(it)||it.length!==11&&(it.length!==12||!('novel'in book)||!parseCut(it[11])))return
      const [chapter,page,paragraph,focus,cue,line,pace,phase,language,images,stamp,cut]=it
      if(!validInt(stamp,0xffffffff))return
      const spot=readSpot(book,{chapter,page,paragraph,focus,cue,line,pace,phase,language,cut,images:!!images,fingerprint:stamp})
      if(!spot)return
      stops.push(spot)
    }
    return {name:raw[0].slice(0,40),stops}
  }catch{return}
}
