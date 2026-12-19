import { creditText } from './attribution.ts'
import { describe, sourceKey, type Comic, type Entry, type Marks, type Source } from './model.ts'
import { describeNovel, novelLanguages, type Novel } from './novel.ts'
import { availableLanguages } from './editions.ts'
import { filmStatus, releaseLabels, releaseText, type FilmStatus } from './trailer.ts'
import { LITE_BRANCH, type LiteSource } from './lite.ts'

import { describeVideo, subtitleLanguages, type Series } from './video.ts'

export type Listing = Entry & {
  added: string
  intro: string
  language?: string
  translations: string[]
  featured?: boolean
  community?: {issue:number}
  coverPreview?: string
  coverSmall?: string
  lite?: LiteSource
  edition?: string
}
export type Ranking = 'featured' | 'relevant' | 'recent' | 'short' | 'long' | 'title'
export type Format = 'all' | 'novel' | 'comic' | 'single' | 'series' | 'preview' | 'video'
export type Filters = { query:string; tag:string; format:Format; release:FilmStatus|''; language:string; sort:Ranking }
export type ReadingData = { entries: Entry[]; favorites: string[]; marks: Marks }

export const rankings = {
  featured:'编辑推荐', relevant:'猜你喜欢', recent:'最近上架', short:'短篇优先', long:'长篇优先', title:'按书名',
} as const
export const formats = {all:'全部形式',novel:'小说',comic:'全部漫画',single:'短篇漫画',series:'多话漫画',preview:'漫画预告',video:'动画短剧'} as const
export const defaults:Filters = {query:'',tag:'',format:'all',release:'',language:'',sort:'featured'}
export const metadata = (source:Source,comic:Comic) => ({
  ...describe({source,comic,key:sourceKey(source)}),
  intro:comic.description.split(/\r?\n/)[0].slice(0,220),
  ...(comic.language && {language:comic.language}),
  ...(comic.lite && source.kind==='github' && {lite:{ref:LITE_BRANCH,path:source.path}}),
  translations:availableLanguages(comic).filter(l=>l.textCount||l.imageCount).map(item=>item.code),
})

export const videoMetadata=(source:Source,video:Series)=>({
  ...describeVideo({video,source,key:sourceKey(source)}),
  intro:video.description.split(/\r?\n/)[0].slice(0,220),
  ...(video.language && {language:video.language}),
  translations:subtitleLanguages(video.chapters),
})

export const novelMetadata=(source:Source,novel:Novel)=>({
  ...describeNovel(novel,source,sourceKey(source)),
  intro:novel.description.split(/\r?\n/)[0].slice(0,220),
  ...(novel.language && {language:novel.language}),
  translations:novelLanguages(novel),
})

export function filtersFrom(params: URLSearchParams): Filters {
  const format=params.get('format') || ''
  const sort=params.get('sort') || ''
  const release=params.get('release') || ''
  return {
    query:(params.get('q') || '').slice(0,120), tag:(params.get('tag') || '').slice(0,30),
    language:(params.get('translation') || '').slice(0,35),
    release:format==='preview' && Object.hasOwn(releaseLabels,release) ? release as FilmStatus : '',
    format:Object.hasOwn(formats,format) ? format as Format : 'all',
    sort:Object.hasOwn(rankings,sort) ? sort as Ranking : 'featured',
  }
}
export function storePath(pathname:string,filters:Filters) {
  const p=new URLSearchParams()
  if (filters.query.trim()) p.set('q',filters.query.trim())
  if (filters.tag) p.set('tag',filters.tag)
  if (filters.format!=='all') p.set('format',filters.format)
  if (filters.format==='preview' && filters.release) p.set('release',filters.release)
  if (filters.language) p.set('translation',filters.language)
  if (filters.sort!=='featured') p.set('sort',filters.sort)
  return pathname+(p.size?'?'+p:'')
}

const normalize=(value:string)=>value.normalize('NFKC').toLocaleLowerCase().trim()
export function matches(entry:Entry,query:string,intro='') {
  const terms=normalize(query).split(/\s+/).filter(Boolean)
  if (!terms.length) return true
  const text=normalize([entry.title,entry.author,creditText(entry),...entry.tags,intro,
    entry.source.kind==='github'?entry.source.repo:'',entry.video?'动画 短剧 视频 '+(entry.status==='completed'?'完结':entry.status==='ongoing'?'连载':''):entry.novel?'小说 网文 '+(entry.status==='completed'?'完结':entry.status==='ongoing'?'连载':''):entry.preview?'电影预告 漫画预告 '+releaseText(entry.film):entry.count>1?'多话漫画':'短篇漫画'].join(' '))
  return terms.every(term=>text.includes(term))
}
export const formatOf=(entry:Entry):Format=>entry.video?'video':entry.novel?'novel':entry.preview?'preview':entry.count>1?'series':'single'
export function matchesFormat(entry:Entry, format:Format) {
  return format==='all' || (format==='comic' ? !entry.video && !entry.novel && !entry.preview : formatOf(entry)===format)
}
const genre=(tag:string)=>!['连载','完结','连载中','已完结','短篇','长篇','漫画预告'].includes(tag)
export function genreTags(books: Listing[]) {
  return [...new Set(books.flatMap(b=>b.tags).filter(genre))]
}

// Recommendations only use titles opted into the public catalog. Private imports are never a signal.
export function browse(books:Listing[], filters:Filters, data:ReadingData) {
  const saved=new Set(data.favorites)
  const hasRead=(b:Entry)=>!!data.marks[b.key]
  const signals=filters.sort==='relevant' ? books.filter(b=>saved.has(b.key) || hasRead(b)) : []
  const affinity=new Map<string,number>()
  for (const b of signals) for (const tag of new Set(b.tags.filter(genre))) {
    affinity.set(tag,(affinity.get(tag) || 0)+(saved.has(b.key)?3:1))
  }
  const selection=books.filter(b=>
    (!filters.tag || b.tags.includes(filters.tag)) &&
    matchesFormat(b,filters.format) &&
    (filters.format!=='preview' || !filters.release || filmStatus(b.film)===filters.release) &&
    (!filters.language || (filters.language==='any' ? !!b.translations.length : b.translations.includes(filters.language))) &&
    matches(b,filters.query,b.intro)
  ).map(book=>{
    const tags=[...new Set(book.tags.filter(tag=>affinity.has(tag)))]
      .sort((a,b)=>affinity.get(b)!-affinity.get(a)!)
    const known=hasRead(book) || saved.has(book.key)
    const score=known ? -1 : tags.reduce((sum,t)=>sum+affinity.get(t)!,0)
    const reason=score>0 ? '同为'+tags[0]+'题材' : ''
    return {book,score,reason}
  })
  // Stable ties follow the editorial order, never fabricated popularity counts.
  const personal=selection.some(row=>row.score>0)
  selection.sort(({book:a,score:x},{book:b,score:y})=>{
    switch (filters.sort) {
      case 'relevant': return personal?y-x:0
      case 'recent': return b.added.localeCompare(a.added)
      case 'short': return (a.pages||a.count)-(b.pages||b.count)
      case 'long': return (b.pages||b.count)-(a.pages||a.count)
      case 'title': return a.title.localeCompare(b.title,'zh-CN',{numeric:true})
      default: return 0
    }
  })
  return {selection,personal}
}

export function personalBooks(books:Listing[],data:ReadingData) {
  const entries=new Map(data.entries.map(e=>[e.key,e]))
  const saved=new Set(data.favorites)
  for (const item of books) {
    if (!entries.has(item.key) && (data.marks[item.key] || saved.has(item.key))) entries.set(item.key,item)
  }
  return [...entries.values()].sort((a,b)=>(data.marks[b.key]?.updated||0)-(data.marks[a.key]?.updated||0))
}
