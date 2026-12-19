import { IMG, MAX_MANIFEST, relative, type Comic, type Page } from './model.ts'
import { AUDIO, type AudioMap } from './audioFiles.ts'
import { remapDialogue } from './guided.ts'
import type { LiteImages } from './lite.ts'
import { TEXT, type Novel } from './novel.ts'
import { clipsOf, externalVideo, remapClip, VIDEO, VTT, type LibraryWork, type Series } from './video.ts'

export type FileKind='picture'|'voice'|'video'|'caption'|'text'
export type OfflineAsset={path:string;name:string;kind:FileKind;url:string;bytes?:number;digest?:string}
export type OfflineContent={comic:Comic}|{novel:Novel}|{video:Series}
export const contentOf=(b:OfflineContent)=>'comic'in b?b.comic:'novel'in b?b.novel:b.video
export function externalCount(book:OfflineContent){
  const items='video'in book?book.video.chapters:'comic'in book?clipsOf(book.comic):[]
  return new Set(items.filter(m=>externalVideo(m.src)).map(m=>m.src)).size
}
export function packageName(book:OfflineContent,lite:boolean){
  const title=contentOf(book).title.replace(/[^\p{L}\p{M}\p{N}_ -]/gu,'').trim().slice(0,60)
  return '星页-'+(title||'作品')+(lite?'-省流':'')+'.zip'
}
const formats={picture:IMG,voice:AUDIO,video:VIDEO,caption:VTT,text:TEXT}

// Never enumerate a repository. Use generated names for every entry in the ZIP,
// even when two old files differ only by case or contain Windows reserved names.
export function offlinePlan(book:LibraryWork,lite?:LiteImages){
  if(book.source.kind==='local')throw Error('本机作品已在你的设备上。')
  if(lite&& !('comic'in book))throw Error('只有漫画可以使用省流图片。')
  const files=new Map<string,OfflineAsset>()
  function add(path:string,kind:FileKind){
    relative(path)
    if(!formats[kind].test(path))throw Error('作品中的文件类型不匹配。')
    const asset=kind==='picture'&&lite?lite.get(path):undefined
    if(lite&&kind==='picture'&&!asset)throw Error('省流版不完整，请重试或选择原图。')
    const key=asset?'lite:'+asset.url:'source:'+path
    const known=files.get(key)
    if(known){
      if(known.kind!==kind||known.bytes!==asset?.bytes)throw Error('同一文件的类型或大小不一致。')
      return known.name
    }
    const ext=asset?'webp':path.slice(path.lastIndexOf('.')+1).toLowerCase()
    const name='assets/'+String(files.size+1).padStart(5,'0')+'.'+ext
    const url=asset?.url??book.image(path)
    const digest=asset&&/\/([a-f0-9]{32})\.webp$/.exec(asset.url)?.[1]
    if(asset&&!digest)throw Error('省流版索引缺少图片摘要。')
    files.set(key,{name,path,kind,url,bytes:asset?.bytes,digest})
    return name
  }
  const picture=(p:string)=>add(p,'picture')
  const video=(p:string)=>add(p,VTT.test(p)?'caption':'video')
  const audio=(tracks:AudioMap)=>Object.fromEntries(Object.entries(tracks).map(([id,p])=>[id,add(p,'voice')]))
  function remap(page:Page):Page{
    const result:Page={...page,src:picture(page.src)}
    if(page.dialogue)result.dialogue=remapDialogue(page.dialogue,picture)
    if(page.audio)result.audio=audio(page.audio)
    if(page.clips)result.clips=page.clips.map(c=>remapClip(c,video))
    if(page.translations)result.translations=Object.fromEntries(Object.entries(page.translations).map(([code,t])=>
      [code,t.src?{...t,src:picture(t.src)}:t]))
    return result
  }
  let work:OfflineContent
  if('comic'in book){
    const c=book.comic
    work={comic:{...c,lite:false,cover:picture(c.cover),chapters:c.chapters.map(ch=>({...ch,pages:ch.pages.map(remap)}))}}
  }else if('novel'in book){
    const n=book.novel
    work={novel:{...n,cover:n.cover&&picture(n.cover),chapters:n.chapters.map(ch=>{
      const src=add(ch.src,'text')
      const translations=ch.translations&&Object.fromEntries(Object.entries(ch.translations).map(([code,t])=>
        [code,{...t,src:add(t.src,'text')}]))
      return {...ch,id:ch.id.length>128?src:ch.id,src,translations,...(ch.audio&&{audio:audio(ch.audio)})}
    })}}
  }else{
    const v=book.video
    work={video:{...v,cover:v.cover&&picture(v.cover),chapters:v.chapters.map(ch=>({...ch,...remapClip(ch,video)}))}}
  }
  const {cover,...body}=contentOf(work)
  const manifest=new Blob([JSON.stringify({version:1,...body,...(cover&&{cover})})+'\n'],{type:'application/json'})
  if(manifest.size>MAX_MANIFEST)throw Error('整理后的作品清单超过 4 MiB，无法生成可导回的离线包。')
  const manifestName='video'in work?'video.json':'novel'in work?'novel.json':'comic.json'
  return {work,files:[...files.values()],manifestName,manifest,external:externalCount(work)}
}
