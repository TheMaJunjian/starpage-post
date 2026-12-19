import { readAttribution, type Attribution } from './attribution.ts'
import { id, items, row } from './guideFields.ts'
import { isObject, label, languageCode, picture, relative } from './manifest.ts'
import { readSupport, type SupportLinks } from './support.ts'
import type { Book, Comic, Entry, Page, Progress } from './model.ts'
import type { Work } from './novel.ts'

export const VIDEO=/\.(?:mp4|webm)$/i
export const VTT=/\.vtt$/i
export const MAX_VIDEO=100*1024*1024
export const MAX_VTT=2*1024*1024
export const externalVideo=(path:string)=>path.startsWith('https://')
export type Subtitles=Record<string,string>
export type Media={src:string;subtitles?:Subtitles}
export type Episode=Media & {title:string;id?:string}
export type Clip=Media & {
  title?:string; panelId?:string; lineId?:string; start?:number; end?:number
}
export type Series=Attribution & {
  title:string; author:string; description:string; tags:string[]; language?:string
  cover:string; chapters:Episode[]; support?:SupportLinks; status?:'ongoing'|'completed'
}
export type VideoBook=Omit<Book,'comic'> & {video:Series}
export type LibraryWork=Work|VideoBook

function local(value:unknown,field:string,format:RegExp){
  const path=relative(value,field)
  if(!format.test(path)||/[?#%]/.test(path)||path.split('/').some(p=>p.startsWith('.')))
    throw Error(field+' 请填写作品目录中的'+(format===VTT?' WebVTT 字幕（.vtt）':' MP4 或 WebM 视频')+'相对路径。')
  return path
}
export function videoPath(value:unknown,field:string){
  if(typeof value!=='string'||!externalVideo(value))return local(value,field,VIDEO)
  const invalid=()=>Error(field+' 请使用公开 HTTPS 的 MP4 或 WebM 文件直链，不含登录信息、临时参数、端口或锚点。')
  let url
  try {url=new URL(value)}catch{throw invalid()}
  if(value.length>2048||!/^https:\/\/[^/:]+\/./i.test(value)||/[\s\\?#@<>\p{Cc}]|%(?:2f|5c|00|0d|0a)/iu.test(value)||
      url.protocol!=='https:'||url.username||url.password||url.port||!VIDEO.test(url.pathname)||
      !/^(?:[a-z0-9][a-z0-9-]*\.)+[a-z][a-z0-9-]+$/i.test(url.hostname)||
      /\.(?:localhost|local|internal|home|lan)$/i.test(url.hostname))throw invalid()
  return url.href
}
function media(value:Record<string,unknown>,where:string):Media{
  const src=videoPath(value.src,where+'.src')
  if(value.subtitles===undefined)return {src}
  const fields=value.subtitles
  if(!isObject(fields)||!Object.keys(fields).length||Object.keys(fields).length>32)
    throw Error(where+'.subtitles 应按语言代码给出 1 至 32 份 WebVTT 字幕。')
  const subtitles:Subtitles={}
  for(const [key,path] of Object.entries(fields)){
    const lang=languageCode(key,where+'.subtitles')
    if(subtitles[lang])throw Error(where+' 字幕语言重复 '+lang)
    subtitles[lang]=local(path,where+'.subtitles.'+lang,VTT)
  }
  return {src,subtitles}
}
export function parseVideo(data:unknown,options?:{reading?:boolean}):Series{
  const v=row(data,['version','title','author','credits','commission','description','tags','language','status','cover','support','chapters'],'video.json')
  if(v.version!==undefined&&v.version!==1)throw Error('目前支持 video.json 的 version 1。')
  const title=label(v.title,'title',120)
  if(!title)throw Error('请在 video.json 填写作品名 title。')
  const tags=v.tags??[]
  if(!Array.isArray(tags)||tags.length>10)throw Error('tags 最多填写 10 个题材。')
  if(v.status!==undefined&&v.status!=='completed'&&v.status!=='ongoing')throw Error('status 应为 completed 或 ongoing。')
  const keys=new Set<string>()
  const chapters=items(v.chapters,'chapters',2000,(value,where)=>{
    const ch=row(value,['title','id','src','subtitles'],where)
    const part=media(ch,where)
    const key=ch.id===undefined?undefined:id(ch.id,where+'.id')
    if(keys.has(key??part.src))throw Error(where+' 集编号重复。重复使用同一文件时请给每集独立的 id。')
    keys.add(key??part.src)
    return {...part,...(key&&{id:key}),title:label(ch.title,where+'.title',120,'第 '+keys.size+' 集')}
  })
  const {links:support}=readSupport(v.support)
  return {title,...readAttribution(v,options?.reading),author:label(v.author,'author',100),description:label(v.description,'description',2000),
    tags:tags.map(t=>label(t,'题材',30)).filter(Boolean),cover:v.cover===undefined?'':picture(v.cover,'封面'),
    ...(v.language!==undefined&&{language:languageCode(v.language)}),...(v.status&&{status:v.status}),
    ...(support&&{support}),chapters}
}
export function readClips(input:unknown,page:Pick<Page,'panels'|'dialogue'|'transcript'>,field:string):Clip[] {
  return items(input,field+'.clips',64,(value,where)=>{
    const c=row(value,['title','src','subtitles','panelId','lineId','start','end'],where)
    const lineId=c.lineId===undefined?undefined:id(c.lineId,where+'.lineId')
    const lines=page.transcript??page.dialogue?.lines
    const line=lineId&&lines?.find(l=>l.id===lineId)
    if(lineId&&(!line||!line.text))throw Error(where+'.lineId 请指向同页已有文字的对白或旁白。')
    const panelId=c.panelId===undefined?(line?line.panelId:undefined):id(c.panelId,where+'.panelId')
    if(panelId&&!page.panels?.some(p=>p.id===panelId))throw Error(where+'.panelId 请指向同页已有画格。')
    if(line&&line.panelId&&line.panelId!==panelId)throw Error(where+' 的对白与画格不匹配。')
    const title=label(c.title,where+'.title',80)
    const {start,end}=c
    if((start!==undefined&&(typeof start!=='number'||!Number.isFinite(start)||start<0))||
      (end!==undefined&&(typeof end!=='number'||!Number.isFinite(end)||end<=(typeof start==='number'?start:0))))
      throw Error(where+' 起止时间以秒为单位，start 不能为负，end 必须晚于 start。')
    return {...media(c,where),...(title&&{title}),...(panelId&&{panelId}),...(lineId&&{lineId}),
      ...(start!==undefined&&{start}),...(end!==undefined&&{end})}
  })
}
export const clipsOf=(comic:Pick<Comic,'chapters'>)=>comic.chapters.flatMap(ch=>ch.pages.flatMap(p=>p.clips??[]))
export function mediaFiles(media:Media[]){
  const files=new Set<string>()
  for(const m of media){
    if(!externalVideo(m.src))files.add(m.src)
    for(const path of Object.values(m.subtitles??{}))files.add(path)
  }
  return [...files]
}
export function allVideoFiles(video:Series){
  return [...(video.cover?[video.cover]:[]),...mediaFiles(video.chapters)]
}
export const subtitleLanguages=(media:Media[])=>[...new Set(media.flatMap(m=>Object.keys(m.subtitles??{})))]
export const describeVideo=(book:Pick<VideoBook,'key'|'source'|'video'>):Entry=>{
  const {key,source,video:v}=book
  return {key,source,title:v.title,author:v.author,...readAttribution(v),cover:v.cover,tags:v.tags,video:true,
    count:v.chapters.length,pages:0,...(v.status&&{status:v.status})}
}
export function videoTime(seconds:number){
  const t=Number.isFinite(seconds)?Math.max(0,Math.floor(seconds)):0
  const two=(v:number)=>String(v).padStart(2,'0')
  return (t>=3600?Math.floor(t/3600)+':':'')+two(Math.floor(t/60)%60)+':'+two(t%60)
}

export type Screening={chapter:number;seconds:number}
export const episodeKey=(episode:Episode)=>episode.id??episode.src
export function initialScreening(video:Series,params:URLSearchParams,mark?:Progress):Screening{
  const explicit=params.has('id')||params.has('ch')||params.has('t')
  const id=params.get('id')
  const chapters=video.chapters
  const byId=id?chapters.findIndex(c=>c.id===id):-1
  const index=byId>=0?byId:Number(params.get('ch')||'1')-1
  if(explicit){
    const t=Number(params.get('t'))
    return {chapter:Number.isSafeInteger(index)&&chapters[index]?index:0,seconds:Number.isFinite(t)&&t>0?t:0}
  }
  if(mark&&!mark.finished){
    const chapter=chapters.findIndex(c=>episodeKey(c)===mark.src)
    if(chapter>=0){
      if(mark.duration&&mark.seconds!==undefined&&mark.seconds>=mark.duration&&chapters[chapter+1])return {chapter:chapter+1,seconds:0}
      return {chapter,seconds:mark.seconds&&Number.isFinite(mark.seconds)&&mark.seconds>0?mark.seconds:0}
    }
  }
  return {chapter:0,seconds:0}
}

export function remapClip(clip:Clip,file:(path:string)=>string):Clip{
  const {src,subtitles}=clip
  return {...clip,src:externalVideo(src)?src:file(src),
    ...(subtitles&&{subtitles:Object.fromEntries(Object.entries(subtitles).map(([lang,path])=>[lang,file(path)]))})}
}
