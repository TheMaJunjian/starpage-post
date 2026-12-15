import type { Comic } from './model.ts'

export const trailerKinds = {
  fictional: '虚构电影', original: '自制电影', authorized: '授权宣传', independent: '独立介绍',
} as const
export const artLabels = {generated:'AI 生成', assisted:'AI 辅助', none:'人工创作'} as const
export type Trailer = {
  kind: keyof typeof trailerKinds
  ai: keyof typeof artLabels
  ad: boolean
  hook: string
  tone: string
  audience: string
  contentNote?: string
  runtimeMinutes?: number
  link?: string
}

// A creator can point to a single identifiable film/video, never arbitrary HTML, redirects or tracking parameters.
const destinations = [
  {name:'豆瓣电影', pattern:/^https:\/\/movie\.douban\.com\/subject\/[1-9]\d{0,11}\/?$/},
  {name:'IMDb', pattern:/^https:\/\/www\.imdb\.com\/title\/tt\d{7,12}\/?$/},
  {name:'哔哩哔哩', pattern:/^https:\/\/www\.bilibili\.com\/video\/BV[A-Za-z0-9]{10}\/?$/},
  {name:'YouTube', pattern:/^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/},
]
export function destinationName(url: string) {
  return destinations.find(d=>d.pattern.test(url))?.name
}

export class TrailerError extends Error {
  field: string
  constructor(field:string, description:string) {
    super(field+' '+description)
    this.field = field
  }
}

const allowed = ['kind','ai','ad','hook','tone','audience','contentNote','runtimeMinutes','link']
function shortText(value:unknown, key:string, limit:number):string {
  if (typeof value!=='string' || !value.trim() || value.length>limit ||
      /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value)) {
    throw new TrailerError('trailer.'+key,'请填写 1 到 '+limit+' 个字符的单行文字。')
  }
  return value.trim()
}
export function parseTrailer(input:unknown, summary:{author:string; description:string; tags:string[]}): Trailer {
  if (!input || typeof input!=='object' || Array.isArray(input)) throw new TrailerError('trailer','需要一个漫画预告对象。')
  const data=input as Record<string,unknown>
  if (Object.keys(data).some(k=>!allowed.includes(k))) {
    throw new TrailerError('trailer','中有未识别的字段，请移除私密笔记、剧情答案或额外字段。')
  }
  const {kind,ai,ad,contentNote,runtimeMinutes,link}=data
  if (typeof kind!=='string' || !Object.hasOwn(trailerKinds,kind)) {
    throw new TrailerError('trailer.kind','请填写 fictional、original、authorized 或 independent。')
  }
  if (typeof ai!=='string' || !Object.hasOwn(artLabels,ai)) {
    throw new TrailerError('trailer.ai','请填写 generated、assisted 或 none。')
  }
  if (typeof ad!=='boolean') throw new TrailerError('trailer.ad','请用 true 或 false 声明是否为广告。')
  if (runtimeMinutes!==undefined && (typeof runtimeMinutes!=='number' || !Number.isSafeInteger(runtimeMinutes) || runtimeMinutes<1)) {
    throw new TrailerError('trailer.runtimeMinutes','请填写正片分钟数的正整数，未知时省略。')
  }
  if (link!==undefined) {
    if (kind==='fictional') throw new TrailerError('trailer.link','虚构示例请省略外部影片链接。')
    if (typeof link!=='string' || !destinationName(link)) {
      throw new TrailerError('trailer.link','请使用豆瓣电影、IMDb 影片页或哔哩哔哩、YouTube 视频直达地址，移除短链、追踪参数和锚点。')
    }
  }
  if (!summary.author) throw new TrailerError('author','请为漫画预告填写公开署名。')
  if (!summary.description) throw new TrailerError('description','请填写不剧透的电影开场简介。')
  if (!summary.tags.length) throw new TrailerError('tags','请填写至少一个影片类型。')
  return {
    kind:kind as Trailer['kind'],ai:ai as Trailer['ai'],ad,
    hook:shortText(data.hook,'hook',80),tone:shortText(data.tone,'tone',160),
    audience:shortText(data.audience,'audience',160),
    ...(contentNote!==undefined && {contentNote:shortText(contentNote,'contentNote',160)}),
    ...(runtimeMinutes!==undefined && {runtimeMinutes}),
    ...(link!==undefined && {link}),
  }
}
export function trailerLabel(t:Trailer) {
  return [t.ad && '广告',trailerKinds[t.kind],artLabels[t.ai]].filter(Boolean).join(' · ')
}

// Deliberately exclude the page text, the reader's position and outbound links.
export function trailerPitch(comic:Comic) {
  const t=comic.trailer
  if (!t) return
  const pages=comic.chapters.reduce((n,ch)=>n+ch.pages.length,0)
  return [
    '《'+comic.title+'》 · '+comic.tags.join(' / '),
    t.hook,
    comic.description.length<=140 ? comic.description : '',
    pages+' 页漫画预告 · '+comic.author+' · '+trailerLabel(t),
  ].filter(Boolean).join('\n')
}
