import {imagePaths, isObject, type Comic, type Source} from './model.ts'
import {rawUrl, repoSource, requestText} from './sources.ts'

export const LITE_BRANCH = 'starpage-lite'
declare const __SAMPLE_EDITIONS__: Record<string,unknown>
export function hasSampleEdition(source:Source) {
  return source.kind==='sample' && typeof __SAMPLE_EDITIONS__!=='undefined' && Object.hasOwn(__SAMPLE_EDITIONS__,source.id)
}
export const webProfile = {width:1280, quality:84}
export const liteProfile = {width:840, quality:74}
export type LiteSource = {ref?:string; path?:string}
export type LiteAsset = {url:string; original:number; bytes:number}
export type LiteImages = Map<string, LiteAsset>
export const assetName = (id:string) => 'images/'+id+'.webp'

// Keep ordering stable across the CLI and browser. Include translated artwork but never manuscript text.
export function identity(comic:Comic) {
  return JSON.stringify([comic.title, imagePaths(comic)])
}
export async function digest(text:string|ArrayBuffer) {
  const hash = await crypto.subtle.digest('SHA-256',typeof text==='string'?new TextEncoder().encode(text):text)
  return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('')
}
export async function parseLite(index:unknown, comic:Comic, file:(name:string)=>string):Promise<LiteImages> {
  const paths=imagePaths(comic)
  if (!isObject(index) || index.version!==1 || !Array.isArray(index.images) ||
      index.images.length!==paths.length || index.source!==await digest(identity(comic))) {
    throw new Error('省流版与当前作品目录不一致，请联系作者更新。')
  }
  const images:LiteImages=new Map()
  if (index.originals!==undefined && (!Array.isArray(index.originals) || index.originals.length!==paths.length ||
      index.originals.some(v=>typeof v!=='string'|| !/^[a-f0-9]{32}$/.test(v)))) throw new Error('省流版原图摘要无效。')
  for (const [i,item] of index.images.entries()) {
    if (!Array.isArray(item) || item.length!==3 || typeof item[0]!=='string' || !/^[a-f0-9]{32}$/.test(item[0]) ||
        !Number.isSafeInteger(item[1]) || item[1]<1 || !Number.isSafeInteger(item[2]) || item[2]<1) {
      throw new Error('省流版图片索引无效。')
    }
    images.set(paths[i],{url:file(assetName(item[0])), original:item[1],bytes:item[2]})
  }
  return images
}
export function selectedLite(source:Source,config:LiteSource|undefined,fixed:unknown){
  return source.kind==='github'&&/^[a-f0-9]{40}$/.test(source.ref)&&typeof fixed==='string'&&/^[a-f0-9]{40}$/.test(fixed)
    ?{ref:fixed}:config??{}
}
export async function loadLite(source:Source, comic:Comic, config:LiteSource, signal:AbortSignal) {
  if (source.kind==='local') throw new Error('本地试读直接使用本机图片。')
  if (source.kind==='sample') {
    return parseLite(__SAMPLE_EDITIONS__[source.id],comic,name=>'./lite/'+source.id+'/'+name)
  }
  const remote=repoSource(source.repo,config.ref || LITE_BRANCH,config.path ?? source.path)
  const file=(name:string)=>rawUrl(remote,name)
  const text=await requestText(file('lite.json'),signal,true)
  if (!text) throw new Error('这部作品暂时没有可用的省流版。')
  return parseLite(JSON.parse(text),comic,file)
}
export function byteLabel(size:number) {
  return size>=1e6 ? (size/1e6).toFixed(2)+' MB' : Math.max(1,Math.round(size/1000))+' KB'
}
