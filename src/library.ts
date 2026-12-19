import { readAttribution } from './attribution.ts'
import { isObject, parseManifest, sourceKey, type Book, type Entry, type Marks, type Source } from './model.ts'
import { filmInfo } from './trailer.ts'
import type { Listing } from './catalog.ts'
import { describeWork, parseNovel, type Work, type NovelBook } from './novel.ts'
import { describeVideo, parseVideo, type LibraryWork, type VideoBook } from './video.ts'
import { rawUrl, repoSource, requestChapter, sourcePath, encodePath } from './sources.ts'

declare const __BEACON__:unknown
declare const __SAMPLES__: Record<string, unknown>
declare const __NOVELS__: Record<string,unknown>
declare const __CATALOG__: Listing[]
export const catalog: Listing[] = __CATALOG__
export const listedByKey = new Map(catalog.map(e=>[e.key,e]))
const demos: Book[] = Object.entries(__SAMPLES__).map(([id, data]) => {
  const source = { kind: 'sample' as const, id }
  return {
    key: sourceKey(source), source, comic: parseManifest(data),
    image: file => './samples/' + id + '/' + file,
  }
})
export const samples = demos.filter(b => !b.comic.trailer)
export const novels:NovelBook[]=Object.entries(__NOVELS__).map(([id,data])=>{
  const source={kind:'sample' as const,id}
  const path=(file:string)=>'./samples/'+id+'/'+encodePath(file)
  return {source,key:sourceKey(source),novel:parseNovel(data),image:path,loadText:(file,signal)=>requestChapter(path(file),signal)}
})
export const sampleByKey = new Map<string,Work>([...demos,...novels].map(b => [b.key, b]))
export const beacon:VideoBook={source:{kind:'sample',id:'beacon'},key:'sample/beacon',video:parseVideo(__BEACON__),
  image:path=>'./samples/beacon/'+encodePath(path)}
export const libraryByKey=new Map<string,LibraryWork>(sampleByKey).set(beacon.key,beacon)
export const libraryEntry=(book:LibraryWork)=>'video' in book?describeVideo(book):describeWork(book)
export const trailerDemo = demos.find(b=>b.key==='sample/fog')!

export type Preferences = {
  dark: boolean
  quality?: 'lite' | 'original'
  layout: 'grid' | 'list'
  mode?: 'paged' | 'scroll'
  fit?: 'page' | 'width'
  paper?: 'ink' | 'white' | 'sepia'
  veil?: 'soft' | 'solid'
}
export type ShelfData = {
  entries: Entry[]
  favorites: string[]
  marks: Marks
}
// Keep existing readers’ collections across the move on the same Pages origin.
const prefix = 'aimanpost-v1:'
export function readSaved(key: string) {
  try { return JSON.parse(localStorage.getItem(prefix + key) || 'null') as unknown }
  catch { return null }
}
export function writeSaved(key: string, value: unknown) {
  try { localStorage.setItem(prefix + key, JSON.stringify(value)); return true }
  catch { return false }
}
export function loadPreferences(): Preferences {
  const data = readSaved('preferences')
  const v = isObject(data) ? data : {}
  return {
    dark: v.dark === true,
    quality: v.quality==='lite' || v.quality==='original' ? v.quality : undefined,
    layout: v.layout === 'list' ? 'list' : 'grid',
    mode: v.mode === 'paged' || v.mode === 'scroll' ? v.mode : undefined,
    fit: v.fit === 'width' ? 'width' : 'page',
    veil: v.veil === 'solid' ? 'solid' : 'soft',
    paper: v.paper === 'sepia' || v.paper === 'white' ? v.paper : 'ink',
  }
}
export function loadShelf(): ShelfData {
  const data = readSaved('shelf')
  const empty: ShelfData = { entries: [], favorites: [], marks: {} }
  if (!isObject(data)) return empty
  const entries: Entry[] = []
  if (Array.isArray(data.entries)) for (const item of data.entries) {
    try {
      const s = item?.source
      if (s?.kind==='sample') {
        const book=libraryByKey.get(item.key)
        if (book) entries.push(libraryEntry(book))
        continue
      }
      if (s?.kind !== 'github' || !Array.isArray(item.tags) || item.tags.some((t: unknown) => typeof t !== 'string') ||
          typeof item.title !== 'string' || typeof item.author !== 'string' ||
          typeof item.cover !== 'string' || !Number.isSafeInteger(item.count) || !Number.isSafeInteger(item.pages)) continue
      const source = repoSource(s.repo, s.ref, sourcePath(s))
      if (item.cover || (!source.novel&&!source.video)) rawUrl(source, item.cover)
      if (sourceKey(source) === item.key) {
        const entry:Entry={...item,source}
        try { Object.assign(entry,readAttribution(item)) }
        catch { delete entry.credits; delete entry.commission }
        if (entry.preview && entry.film) {
          try { entry.film=filmInfo(entry.film) } catch { delete entry.film }
        }
        entries.push(entry)
      }
    } catch { /* A damaged bookmark should not prevent opening other books. */ }
  }
  const keys = new Set([...entries.map(e => e.key), ...listedByKey.keys()])
  const marks: Marks = {}
  if (isObject(data.marks)) for (const [key, item] of Object.entries(data.marks)) {
    if (keys.has(key) && isObject(item) && Number.isSafeInteger(item.chapter) && Number.isSafeInteger(item.page) &&
        typeof item.src === 'string' && typeof item.chapterTitle === 'string' && Number.isSafeInteger(item.updated)) {
      marks[key] = item as Marks[string]
    }
  }
  const favorites = Array.isArray(data.favorites) ? data.favorites.filter(key => keys.has(key)) : []
  return { entries, favorites, marks }
}
export function saveShelf(data: ShelfData) {
  return writeSaved('shelf', {
    entries: data.entries.filter(e => e.source.kind !== 'local'),
    favorites: data.favorites.filter(k => !k.startsWith('local/')),
    marks: Object.fromEntries(Object.entries(data.marks).filter(([k]) => !k.startsWith('local/'))),
  })
}
export function coverUrl(entry: Entry, cache: Map<string, LibraryWork>, small=false) {
  if (!entry.cover) return
  const info=listedByKey.get(entry.key)
  const preview=(small && info?.coverSmall) || info?.coverPreview
  if (preview) return './'+preview
  const s: Source = entry.source
  return s.kind === 'github' ? rawUrl(s, entry.cover) : cache.get(entry.key)?.image(entry.cover)
}

export const chaptersLabel = (count: number) => count === 1 ? '短篇' : `全 ${count} 话`
export function lengthLabel(entry:Pick<Entry,'volumes'|'extras'|'count'|'preview'|'novel'|'video'|'status'>) {
  if (entry.video) return (entry.status==='ongoing'?'连载 ':'')+entry.count+' 集'
  if (entry.novel) return (entry.status==='completed'?'全 ':entry.status==='ongoing'?'连载 ':'')+entry.count+' 章'
  if (entry.preview) return '漫画预告'
  if (entry.volumes) return entry.volumes+' 卷'+(entry.extras?' + 番外':'')
  return chaptersLabel(entry.count)
}
export {chapterLabel} from './comicLabels.ts'
export function timeLabel(timestamp: number) {
  const delta = Math.max(0, Date.now() - timestamp)
  if (delta < 60_000) return '刚刚'
  if (delta < 3_600_000) return Math.floor(delta / 60_000) + ' 分钟前'
  if (delta < 86_400_000) return Math.floor(delta / 3_600_000) + ' 小时前'
  return new Date(timestamp).toLocaleDateString('zh-CN')
}
export function download(data: string, name = 'comic.json') {
  downloadBlob(new Blob([data], { type: 'application/json;charset=utf-8' }), name)
}
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

// An explicit choice wins. Only callers with a declared, available edition use this default.
export const prefersLite=(quality:Preferences['quality'])=>quality!=='original'
