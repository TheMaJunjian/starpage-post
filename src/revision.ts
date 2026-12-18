import { parseManifest, type Book } from './model.ts'
import { PROJECT, PUBLIC_URL, rawUrl, readerLink, requestText } from './sources.ts'
import { loadLite, LITE_BRANCH, type LiteImages, type LiteSource } from './lite.ts'
import type { Edition, Position } from './model.ts'

declare const __STAR_RELEASE__:string
export type Revision={sha:string;lite?:string}
export const validSha=(s:unknown):s is string=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s)
export function bakedRevision(book:Book,lite:boolean):Revision|undefined{
  // The generated exercises and the sample WebP editions exist only in
  // the Pages build, so a Git object URL cannot address them.
  if(book.source.kind==='sample'&&!lite&&!['ferry-pages','printed'].includes(book.source.id)&&typeof __STAR_RELEASE__!=='undefined'&&validSha(__STAR_RELEASE__))return {sha:__STAR_RELEASE__}
  if(book.source.kind==='github'&&!lite&&validSha(book.source.ref))return {sha:book.source.ref}
}
export function snapshotLink(book:Book,pos:Position,edition:Edition,lite:boolean,v?:Revision) {
  if(!v||!validSha(v.sha)||book.source.kind==='local'||(lite?!validSha(v.lite):v.lite!==undefined))return ''
  if(book.source.kind==='sample'&&(lite||['ferry-pages','printed'].includes(book.source.id)))return ''
  const s=book.source.kind==='github'?{...book.source,ref:v.sha}:
    {kind:'github' as const,repo:PROJECT,ref:v.sha,path:'public/samples/'+book.source.id}
  return readerLink(s,pos,PUBLIC_URL,edition,!!v.lite,v.lite??'original')
}

async function resolve(repo:string,ref:string,signal:AbortSignal){
  if(validSha(ref))return ref
  const text=await requestText('https://api.github.com/repos/'+repo+'/commits/'+encodeURIComponent(ref),signal)
  const sha=JSON.parse(text||'{}').sha
  if(!validSha(sha))throw Error('暂时无法取得提交编号。')
  return sha
}
// An optional, explicit network check. Only repo/ref and the public manifests
// leave the browser. Do not attach a guessed revision to a reader's report.
export async function checkRevision(book:Book,config:LiteSource,images:LiteImages|undefined,signal:AbortSignal):Promise<Revision>{
  const s=book.source
  if(s.kind!=='github'||book.inferred)throw Error('当前作品没有可核对的公开清单。')
  const sha=await resolve(s.repo,s.ref,signal)
  const text=await requestText(rawUrl({...s,ref:sha},'comic.json'),signal)
  const pinned=parseManifest(JSON.parse((text||'').replace(/^\uFEFF/,'')),{reading:true})
  if(JSON.stringify(pinned)!==JSON.stringify(book.comic))throw Error('公开目录已经变化，无法确认阅读版本。')
  if(!images)return {sha}
  if(config.path!==undefined&&config.path!==s.path)throw Error('省流版使用独立目录，无法通过原作品路径还原。')
  const lite=await resolve(s.repo,config.ref||LITE_BRANCH,signal)
  const fixed=await loadLite(s,pinned,{...config,ref:lite},signal)
  const matches=images.size===fixed.size&&[...images].every(([key,it])=>{
    const next=fixed.get(key)
    return next&&it.url.split('/').pop()===next.url.split('/').pop()&&it.bytes===next.bytes&&it.original===next.original
  })
  if(!matches)throw Error('省流版已经变化，无法确认阅读版本。')
  return {sha,lite}
}
