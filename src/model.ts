import { readAttribution, type Attribution } from './attribution.ts'
import { readClips, type Clip } from './video.ts'
import { readAudio, type AudioMap } from './audioFiles.ts'
import { filmInfo, parseTrailer, type FilmInfo, type Trailer } from './trailer.ts'
import { readFeedback, type FeedbackChannel } from './feedbackChannel.ts'
import { readSupport, type SupportLinks } from './support.ts'
import { readTranscript, transcriptTranslations, type TranscriptItem } from './transcript.ts'
import { guideFields, routeFields, type GuideItem, type AuthorRoute } from './readingGuide.ts'

import { IMG, isObject, label, languageCode, picture } from './manifest.ts'
import { artEntry, spotlightEntry, focusPosition, guidedAssets, readGuides, translatedLines, translatedSceneText, type SceneText, type ArtPanel, type Dialogue, type Focus } from './guided.ts'
export { IMG, isObject, label, languageCode, picture, relative } from './manifest.ts'
export const MAX_PAGES = 20000
export const MAX_CHAPTERS = 2000
export const MAX_MANIFEST = 4 * 1024 * 1024
export type Mode = 'paged' | 'scroll'
export type Direction = 'ltr' | 'rtl'
export type Translation = { sceneText?: Record<string,string>; lines?: Record<string,string>; postcard?: boolean; text?: string; src?: string; alt?: string }
export type Edition = { language: string; images: boolean }
export type Page = { src: string; clips?:Clip[]; audio?:AudioMap; title?:string; episode?:number; transcript?:TranscriptItem[]; sceneText?: SceneText[]; dialogue?: Dialogue; panels?: ArtPanel[]; postcard?: boolean; alt?: string; text?: string; translations?: Record<string, Translation> }
export type Chapter = { title: string; pages: Page[] }
export type Comic = Attribution & {
  reading?: GuideItem[]
  routes?: AuthorRoute[]
  title: string
  lite?: boolean
  language?: string
  feedback?: FeedbackChannel
  support?: SupportLinks
  trailer?: Trailer
  author: string
  description: string
  cover: string
  tags: string[]
  direction: Direction
  mode: Mode
  chapters: Chapter[]
}
export type SampleSource = { kind: 'sample'; id: string }
export type RepoSource = { kind: 'github'; repo: string; ref: string; path: string; novel?: true; video?: true; file?: string }
export type LocalSource = { kind: 'local'; id: string; title: string }
export type Source = SampleSource | RepoSource | LocalSource
export type Book = {
  key: string
  source: Source
  comic: Comic
  image: (path: string) => string
  inferred?: boolean
  localFile?: (path: string) => File | undefined
  release?: () => void
}
export type Entry = Attribution & {
  key: string
  source: Source
  title: string
  author: string
  cover: string
  tags: string[]
  count: number
  novel?: true
  video?: true
  status?: 'completed' | 'ongoing'
  volumes?: number
  extras?: number
  preview?: boolean
  film?: FilmInfo
  ad?: boolean
  pages: number
}
export type Position = {
  chapter: number; page: number; focus?: Focus; cue?: string; line?: string
  pace?: 'art'; phase?: 'before' | 'after'
}
export type Progress = Position & {
  updated: number; src: string; chapterTitle: string; pageTitle?:string; episode?:number; finished: boolean; edition?: Edition
  seconds?:number; duration?:number
  paragraph?: number; offset?: number; percent?: number
}
export type Marks = Record<string, Progress>
export const message = (error: unknown) => error instanceof Error ? error.message : '读取失败，请稍后再试。'
export function sourceKey(source: Source): string {
  switch (source.kind) {
    case 'sample': return 'sample/' + source.id
    case 'local': return 'local/' + source.id
    case 'github': return [source.repo.toLowerCase(), source.ref, source.path, ...(source.video ? ['video'] : source.novel ? ['novel',source.file || ''] : [])].map(encodeURIComponent).join('|')
  }
}
export function volumeInfo(c:Comic) {
  const volumes=c.chapters.filter(ch=>/^第\s*[\d一二三四五六七八九十百千零两]+\s*卷/.test(ch.title)).length
  const extras=c.chapters.filter(ch=>/^(?:番外|附录|特别篇)/.test(ch.title)).length
  return volumes && volumes+extras===c.chapters.length ? {volumes,extras} : {}
}
export function describe(book: Pick<Book,'comic'|'key'|'source'>): Entry {
  const { comic: c } = book
  return {
    key: book.key, source: book.source, title: c.title, author: c.author, ...readAttribution(c),
    cover: c.cover, tags: c.tags, count: c.chapters.length, ...volumeInfo(c),
    ...(c.trailer && {preview:true,ad:c.trailer.ad,film:filmInfo(c.trailer)}),
    pages: c.chapters.reduce((n, ch) => n + ch.pages.length, 0),
  }
}
function translationMap(value: unknown, field: string, guides:Pick<Page,'dialogue'|'sceneText'|'transcript'>, reading=false) {
  if (value === undefined) return
  if (!isObject(value)) throw new Error(field + ' 的 translations 应为以语言代码为键的对象。')
  const result: Record<string, Translation> = {}
  for (const [key, item] of Object.entries(value)) {
    const lang = languageCode(key, field + ' translations')
    if (result[lang]) throw new Error(field + ' 存在重复语言 ' + lang + '。')
    const part = typeof item === 'string' ? {text:item} : item
    const where = field + ' ' + lang
    if (!isObject(part)) throw new Error(where + ' 的翻译应为文本或对象。')
    const text = label(part.text, where + ' 译文', 8000)
    const src = part.src === undefined ? undefined : picture(part.src, where + ' 译图')
    const alt = label(part.alt, where + ' 译图说明', 1000)
    let lines, sceneText
    try { lines=guides.transcript?transcriptTranslations(part.lines,where,guides.transcript):translatedLines(part.lines,where,guides.dialogue) }
    catch (e) { if (!reading) throw e }
    try { sceneText=translatedSceneText(part.sceneText,where,guides.sceneText) }
    catch (e) { if (!reading) throw e }
    if (!text && !src && !lines && !sceneText) {
      if (reading && (part.lines!==undefined || part.sceneText!==undefined)) continue
      throw new Error(where + ' 需要译文 text、逐句译文 lines、译图 src 或画内译文 sceneText。')
    }
    result[lang] = { ...(sceneText && {sceneText}), ...(lines && {lines}), ...(text && {text}), ...(src && {src}), ...(alt && {alt}),
        ...(src && typeof part.postcard==='boolean' && {postcard:part.postcard}) }
  }
  return Object.keys(result).length ? result : undefined
}
export function imagePaths(comic: Comic) {
  const paths = new Set([comic.cover])
  for (const ch of comic.chapters) for (const page of ch.pages) {
    paths.add(page.src)
    for (const asset of guidedAssets(page)) paths.add(asset.src)
    for (const value of Object.values(page.translations || {})) {
      if (value.src) paths.add(value.src)
    }
  }
  return [...paths]
}
export function parsePage(p: unknown, field: string, reading=false): Page {
  if (!isObject(p)) return { src: picture(p, field) }
  const text = label(p.text, field + ' 原文', 8000)
  const alt = label(p.alt, field + ' 图片说明 alt', 1000)
  // When reading a public book, a malformed optional feature must not hide the original page.
  // Local imports, publication, compression and the checker always use the strict path.
  const guides:Pick<Page,'panels'|'dialogue'|'sceneText'|'transcript'|'episode'|'title'>={}
  for (const key of ['panels','dialogue','sceneText'] as const) {
    if (p[key]===undefined) continue
    try { Object.assign(guides,readGuides({[key]:p[key]},field,reading)) }
    catch (e) { if (!reading) throw e }
  }
  if(p.transcript!==undefined){
    if(p.dialogue!==undefined&&!reading)throw Error(field+' 文字稿 transcript 和动态气泡 dialogue 只能选一种，已排字成稿请保留 transcript。')
    // Never paint over a composite when a public file accidentally contains both modes.
    delete guides.dialogue
    try{guides.transcript=readTranscript(p.transcript,field+'.transcript',guides)}
    catch(e){if(!reading)throw e}
  }
  if(p.title!==undefined)try{
    const title=label(p.title,field+'.title',120)
    if(title)guides.title=title
  }catch(e){if(!reading)throw e}
  if(p.episode!==undefined){
    if(typeof p.episode==='number'&&Number.isSafeInteger(p.episode)&&p.episode>=0&&p.episode<=1000000)guides.episode=p.episode
    else if(!reading)throw Error(field+'.episode 原作话号应为 0 到 1000000 之间的整数。')
  }
  const ids=new Set(guides.panels?.map(panel=>panel.id))
  for (const [i,line] of (guides.dialogue?.lines??[]).entries()) {
    if (line.panelId&&!ids.has(line.panelId)) {
      if (!reading) throw new Error(field+'.dialogue.lines['+i+'].panelId 必须指向同一页的画格编号。')
      delete line.panelId
    }
  }
  let clips:Clip[]|undefined
  if(p.clips!==undefined){
    try{clips=readClips(p.clips,guides,field)}
    catch(error){if(!reading)throw error}
  }
  const audio=readAudio(p.audio,field,reading,guides.transcript??guides.dialogue?.lines??[])
  const translations = translationMap(p.translations, field, guides, reading)
  return { src: picture(p.src, field), ...guides, ...(clips&&{clips}), ...(audio&&{audio}), ...(alt && {alt}), ...(text && {text}), ...(translations && {translations}),
    ...(typeof p.postcard==='boolean' && {postcard:p.postcard}) }
}
export function parseManifest(data: unknown, options?: { reading?: boolean }): Comic {
  if (!isObject(data)) throw new Error('comic.json 最外层应是一个 JSON 对象。')
  if (data.version !== undefined && data.version !== 1) throw new Error('目前支持 comic.json 的 version 1。')
  const title = label(data.title, 'title', 120)
  if (!title) throw new Error('请在 comic.json 里填写作品名 title。')
  if (data.lite!==undefined && typeof data.lite!=='boolean') {
    throw new Error('lite 应填写布尔值。仅在同一公开仓库的省流版就绪后设为 true。')
  }
  if (!Array.isArray(data.chapters) || !data.chapters.length || data.chapters.length > MAX_CHAPTERS) {
    throw new Error(`chapters 应包含 1 到 ${MAX_CHAPTERS} 个章节。`)
  }
  let total = 0
  const chapters = data.chapters.map((chapter, i) => {
    const where = `第 ${i + 1} 话`
    if (!isObject(chapter) || !Array.isArray(chapter.pages) || !chapter.pages.length) {
      throw new Error(`${where} 的 pages 必须是非空图片列表。`)
    }
    total += chapter.pages.length
    if (total > MAX_PAGES) throw new Error(`每部作品最多支持 ${MAX_PAGES} 页，请拆分成多卷。`)
    const pages = chapter.pages.map((p,j) => parsePage(p, `${where}第 ${j + 1} 页`,options?.reading))
    return { title: label(chapter.title, where + '标题', 120, where), pages }
  })
  if (data.direction !== undefined && data.direction !== 'rtl' && data.direction !== 'ltr') {
    throw new Error('direction 应为 ltr（从左到右）或 rtl（从右到左）。')
  }
  if (data.mode !== undefined && data.mode !== 'paged' && data.mode !== 'scroll') {
    throw new Error('mode 应为 paged（翻页）或 scroll（条漫）。')
  }
  const tags = data.tags ?? []
  if (!Array.isArray(tags) || tags.length > 10) throw new Error('tags 最多填写 10 个标签。')
  // A bad optional support block disables every link. It must never block reading.
  const support=readSupport(data.support).links
  const {channel:feedback}=readFeedback(data.feedback)
  const summary = {
    author: label(data.author, 'author', 100), ...readAttribution(data,options?.reading),
    description: label(data.description, 'description', 2000),
    tags: tags.map(t => label(t, '标签', 30)).filter(Boolean),
  }
  return {
    title,
    ...(data.lite!==undefined && {lite:data.lite}),
    ...(support && {support}),
    ...(feedback!==undefined && {feedback}),
    ...(data.language !== undefined && { language: languageCode(data.language, 'language') }),
    ...summary,
    ...guideFields(data.reading,chapters,options?.reading),
    ...routeFields(data.routes,chapters,options?.reading),
    ...(data.trailer !== undefined && {trailer:parseTrailer(data.trailer,summary)}),
    direction: data.direction ?? 'ltr', mode: data.mode ?? 'paged',
    cover: data.cover === undefined ? chapters[0].pages[0].src : picture(data.cover, '封面'),
    chapters,
  }
}
// The original and each translated picture have independent sharing permissions.
export function allowsPostcard(comic:Comic, picture?:Pick<Translation,'src'|'postcard'>) {
  return !comic.trailer && !!comic.author.trim() && !!picture?.src && picture.postcard===true
}

export function serialize(comic: Comic) {
  return JSON.stringify({
    version: 1, ...comic,
    chapters: comic.chapters.map(ch => ({ ...ch, pages: ch.pages.map(p => p.clips || p.audio || p.title || p.episode!==undefined || p.transcript || p.panels || p.dialogue || p.sceneText || p.alt || p.text || p.translations || p.postcard!==undefined ? p : p.src) })),
  }, null, 2) + '\n'
}

const sort = new Intl.Collator('zh-Hans', { numeric: true, sensitivity: 'base' })
const number = (path: string) => Number(path.split('/').pop()?.match(/^(\d+)(?:\D|$)/)?.[1] ?? -1)
const ignore = /^(?:\.|node_modules$|__macosx$|dist$|build$|vendor$|tools?$|studio$|thumbnails?$|thumbs?$|icons?$|avatars?$|drafts?$|translations?$|locales?$|译图$|草稿$|缩略图$|脚本$)/i
const isCover = /^(?:cover|封面)\.[^.]+$/i
const extra = /^(?:bonus|extras?|番外|附录)(?:\/|$)/i
const primary = /^(?:comic|comics|chapters|pages|正篇|正文|漫画)(?:\/|$)/i

export type Volume = [number, string]
export function parseVolumes(value: unknown): Volume[] {
  if (!Array.isArray(value)) return []
  const valid = value.filter((v): v is Volume => Array.isArray(v) && Number.isSafeInteger(v[0]) && v[0] >= 0 &&
    typeof v[1] === 'string' && v[1].trim().length > 0 && v[1].length <= 120)
  return valid.sort((a, b) => a[0] - b[0])
}
export function inferComic(files: string[], title: string, volumes: Volume[] = []): Comic {
  const images = files.filter(path => IMG.test(path) && !path.split('/').some(s => ignore.test(s)) &&
    !/(?:^|\/)(?:banner(?:-\d+)?|poster|avatar|logo|favicon|icon|thumb|preview|海报|头像|预览)\.[^.]+$/i.test(path))
  const cover = images.find(path => isCover.test(path))
  const candidates = images.filter(path => !isCover.test(path.split('/').pop()!))
  const hasPrimary = candidates.some(path => primary.test(path))
  const groups = new Map<string, string[]>()
  for (const path of candidates.sort(sort.compare)) {
    if (hasPrimary && !primary.test(path) && !extra.test(path)) continue
    const dir = path.split('/').slice(0, -1).join('/')
    if (!groups.has(dir)) groups.set(dir, [])
    groups.get(dir)!.push(path)
  }
  const chapters: { title: string; pages: string[] }[] = []
  const entries = [...groups].sort(([a], [b]) =>
    Number(extra.test(a)) - Number(extra.test(b)) || sort.compare(a, b))
  for (const [dir, pages] of entries) {
    const root = !dir || /^(?:comic|comics|pages|正篇|正文|漫画)$/i.test(dir)
    if (root && volumes.length && pages.every(p => number(p) >= 0)) {
      let index = -1
      let group: string[] = []
      for (const path of pages) {
        const n = number(path)
        while (index + 1 < volumes.length && volumes[index + 1][0] <= n) {
          index++
          group = []
        }
        if (!group.length) chapters.push({ title: volumes[index]?.[1] ?? '序章', pages: group })
        group.push(path)
      }
      continue
    }
    const name = root ? '正篇' : /^(?:bonus|extras?)$/i.test(dir) ? '番外' :
      dir.replace(/^(?:comic|comics|chapters|pages|正篇|正文|漫画)\//i, '').replaceAll('/', ' · ')
    chapters.push({ title: name.slice(0, 120), pages })
  }
  if (!chapters.length) throw new Error('没有找到漫画图片。请选择作品目录，或添加 comic.json 和漫画页。')
  return parseManifest({ title: title.slice(0, 120) || '未命名漫画', cover, chapters })
}

export function clamp(n: number, max: number) {
  return Number.isSafeInteger(n) ? Math.max(0, Math.min(max, n)) : 0
}
export function positionFor(comic: Comic, desired?: Partial<Progress>): Position {
  const chapter = clamp(desired?.chapter ?? 0, comic.chapters.length - 1)
  const page = clamp(desired?.page ?? 0, comic.chapters[chapter].pages.length - 1)
  const lookup = (c: number, p: number): Position => ({
    chapter:c, page:p, ...focusPosition(comic.chapters[c].pages[p], desired)
  })
  if (desired?.src && comic.chapters[chapter].pages[page].src !== desired.src) {
    for (const [c, ch] of comic.chapters.entries()) {
      const p = ch.pages.findIndex(img => img.src === desired.src)
      if (p >= 0) return lookup(c,p)
    }
  }
  return lookup(chapter,page)
}
export function adjacent(comic: Comic, pos: Position, step: 1 | -1): Position | undefined {
  const { chapter: c, page: p } = pos
  if (step > 0) {
    if (p + 1 < comic.chapters[c].pages.length) return { chapter: c, page: p + 1 }
    if (c + 1 < comic.chapters.length) return { chapter: c + 1, page: 0 }
  } else {
    if (p > 0) return { chapter: c, page: p - 1 }
    if (c > 0) return { chapter: c - 1, page: comic.chapters[c - 1].pages.length - 1 }
  }
}

export function resumePosition(comic: Comic, mark?: Progress): Position {
  const last = positionFor(comic, mark)
  if (!mark?.finished) return last
  // If the artist appended more pages after the reader reached the old ending,
  // start at the first unread page. A finished, unchanged book restarts at page 1.
  if (comic.chapters[last.chapter].pages[last.page].src === mark.src) {
    const next=adjacent(comic, last, 1) ?? { chapter: 0, page: 0 }
    const page=comic.chapters[next.chapter].pages[next.page]
    if (last.focus==='transcript'&&page.transcript) return {...next,...focusPosition(page,{focus:'transcript'})}
    if (last.focus==='spotlight') return spotlightEntry(page,{...next,pace:last.pace})
    return last.pace?artEntry(page,{...next,focus:last.focus}):next
  }
  return last
}
