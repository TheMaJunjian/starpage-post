import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { inspectVideo } from '../src/videoChecks.ts'
import { MAX_VIDEO, MAX_VTT, VTT, mediaFiles } from '../src/video.ts'
import { mediaProblem } from '../src/mediaChecks.ts'
import { metadata, novelMetadata, videoMetadata } from '../src/catalog.ts'
import { inspectComic, imageProblem } from '../src/checks.ts'
import { chapterProblem, chapterTitles, chapterLimits, inspectNovel } from '../src/novelChecks.ts'
import { blocksOf, MAX_TEXT, TEXT } from '../src/novel.ts'
import { validCut } from '../src/readerAnchors.ts'
import { AUDIO, maxClip, proseText } from '../src/audioFiles.ts'
import { MAX_MANIFEST, sourceKey, imagePaths } from '../src/model.ts'
import { LITE_BRANCH, parseLite } from '../src/lite.ts'
import { PUBLIC_URL, encodePath, parseRepo, rawUrl, readerLink, repoSource, sourceFromQuery } from '../src/sources.ts'
import { publicTarget } from './public-target.mjs'
import { assetsOf, mediaOf, formatOf, manifestName } from './release-files.mjs'

const MiB=1024*1024
const utf8=data=>new TextDecoder('utf-8',{fatal:true}).decode(data)
const fields=['title','author','credits','commission','intro','cover','tags','language','translations','count','pages','volumes','extras','status','preview','ad','film','video']

// Only resolve canonical reader and GitHub locations. Never fetch a URL supplied by a manifest or forward a query string.
export function destination(input,novel,video=false) {
  let source,quality
  if (input===PUBLIC_URL+'fog.html') return {source:{kind:'sample',id:'fog'},novel:false,lite:false}
  if (input.startsWith(PUBLIC_URL+'?')) {
    const params=new URL(input).searchParams
    if ([...params.keys()].some(k=>params.getAll(k).length>1)) throw new Error('公开链接中有重复参数。')
    if (params.has('quality')&&!['lite','original'].includes(params.get('quality'))) throw new Error('画质参数无效。')
    if (params.has('repo')===params.has('sample')||params.has('local')) throw new Error('请使用唯一的公开作品阅读链接。')
    source=sourceFromQuery(params)
    quality=params.get('quality')
    if (source?.kind==='github'&&video&&!source.video)throw Error('视频请使用含 format=video 的观看链接。')
    if (source?.kind==='github'&&novel&&!source.novel) throw new Error('小说请使用含 format=novel 的阅读链接。')
  } else {
    if (/[?#]/.test(input)||/^(?!https:\/\/)[a-z]+:/i.test(input)) throw new Error('只接受公开 GitHub 地址或星页邮局的阅读链接。')
    source=parseRepo(input)
    if (video) source={...source,video:true}
    if (novel) source={...source,novel:true}
  }
  if (source?.kind==='sample'&&/^[a-z0-9-]{1,64}$/.test(source.id)) {
    if(video||source.id==='beacon'||new URL(input).searchParams.get('format')==='video')
      return {source,video:true,novel:false,lite:quality==='lite'}
    return {source,novel:!!novel||['wind-text','stars'].includes(source.id)||new URL(input).searchParams.get('format')==='novel',lite:quality==='lite'}
  }
  if (source?.kind!=='github'||source.file) throw new Error('请提供含 comic.json、novel.json 或 video.json 的公开作品地址。')
  if(source.novel&&source.video)throw Error('小说和视频不能混用。')
  return {source,...(source.video&&{video:true}),novel:!!source.novel,lite:quality==='lite'}
}

export function compareListing(index,expected) {
  if (index?.version!==1||!Array.isArray(index.works)) throw new Error('书城目录格式异常。')
  const found=index.works.filter(row=>row.key===expected.key&&sourceKey(row.source)===expected.key)
  if (found.length>1) throw new Error('书城目录中此地址重复。')
  if (!found.length) {
    const s=expected.source
    const otherRefs=s.kind==='github'?index.works.map(r=>r.source).filter(t=>t.kind==='github'&&
      t.repo.toLowerCase()===s.repo.toLowerCase()&&t.path===s.path&&!!s.video===!!t.video&&!!s.novel===!!t.novel).map(t=>t.ref):[]
    return {status:'unlisted',otherRefs}
  }
  const row=found[0]
  const diffs=fields.filter(k=>!isDeepStrictEqual(row[k],expected[k])).map(field=>({
    field,catalog:row[field]??null,published:expected[field]??null,
  }))
  // Branch selection, curated descriptions of editions and cover caches are editorial.
  // Use a valid explicit listing branch even for editions predating starpage-lite.
  if (expected.lite&&!row.lite) diffs.push({field:'lite',catalog:null,published:expected.lite})
  return {status:diffs.length?'changed':'matched',differences:diffs,lite:row.lite}
}

async function request(url,max,binary=false) {
  const response=await fetch(url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(30000)})
  if (!response.ok) {await response.body?.cancel();throw new Error('HTTP '+response.status)}
  if (Number(response.headers.get('content-length'))>max) {
    await response.body?.cancel()
    throw new Error('文件超过读取上限。')
  }
  const hash=createHash('sha256'),parts=[]
  let bytes=0
  for await (const chunk of response.body) {
    if (bytes+chunk.length>max) throw new Error('文件超过读取上限。')
    if (!binary||bytes<128) parts.push(binary?chunk.subarray(0,128-bytes):chunk)
    hash.update(chunk)
    bytes+=chunk.length
  }
  return {bytes,sha256:hash.digest('hex'),data:Buffer.concat(parts)}
}
const json=async url=>JSON.parse(utf8((await request(url,MAX_MANIFEST)).data))
export { json as readPublicJSON }
const reason=e=>e instanceof SyntaxError?'JSON 无法解析。':e.name==='TimeoutError'?'连接超时。':e.message
const fromSite=(source,kind)=>file=>PUBLIC_URL+kind+'/'+source.id+'/'+encodePath(file)
const publicFile=source=>source.kind==='sample'?fromSite(source,'samples'):file=>rawUrl(source,file)
function liteFile(source,listing) {
  if (source.kind==='sample') return fromSite(source,'lite')
  const ref=listing?.lite?.ref??LITE_BRANCH
  const path=listing?.lite?.path??source.path
  if (typeof ref!=='string'||typeof path!=='string') throw new Error('书城省流位置无效。')
  return publicFile(repoSource(source.repo,ref,path))
}

function pick(work,novel,paths,all,local,target,video,media) {
  if (all) return {paths,mode:'all'}
  const chapters=work.chapters
  const selected=new Set(video?[work.cover,...mediaFiles([chapters[0],chapters.at(-1)])].filter(Boolean):[work.cover,novel?chapters[0].src:chapters[0].pages[0].src,
    novel?chapters.at(-1).src:chapters.at(-1).pages.at(-1).src].filter(Boolean))
  if(!video&&media.size){
    const items=[...media]
    for(const p of [items.find(f=>!VTT.test(f)),items.find(f=>VTT.test(f))])if(p)selected.add(p)
  }
  for (const name of target?.files??[]) selected.add(name)
  const diff=local?.diff
  if (diff) {
    const updates=new Set([...diff.added,...diff.modified])
    // Never build a remote path from a local-only change or from an old snapshot.
    const changed=paths.filter(p=>updates.has(p))
    if (changed.length>48||diff.transferBytes>64*MiB) {
      return {paths:[...selected],mode:'sample',deferred:changed.filter(p=>!selected.has(p)).length}
    }
    for (const path of changed) selected.add(path)
  }
  return {paths:[...selected],mode:diff?'sample+changes':'sample'}
}

async function checkFiles(selected,total,resolve,verify,titles,limits,media=new Set()) {
  const report={total,checked:0,passed:0,bytes:0,unverified:total-selected.length,problems:[],omitted:0}
  const verified=new Map()
  for (const path of selected) {
    report.checked++
    try {
      const {url,name}=resolve(path)
      const text=TEXT.test(name)
      const audiovisual=media.has(name)
      const file=await request(url,audiovisual?(VTT.test(name)?MAX_VTT:MAX_VIDEO):text?MAX_TEXT:AUDIO.test(name)?maxClip:100*MiB,!text&&!VTT.test(name))
      report.bytes+=file.bytes
      const problem=audiovisual?mediaProblem(name,file.bytes,file.data):text?chapterProblem(file.bytes,file.data,path,titles.get(path),limits?.get(path)):imageProblem(name,file.bytes,file.data)
      if (problem) throw new Error(problem.message)
      verify(path,file)
      verified.set(path,{bytes:file.bytes,sha256:file.sha256})
      report.passed++
    } catch(e) {
      if (report.problems.length<80) report.problems.push({path,message:reason(e)})
      else report.omitted++
    }
  }
  report.ok=report.checked===report.passed
  return {report,verified}
}

async function lightEdition(source,listing,work,paths,selected,originals) {
  const file=liteFile(source,listing)
  const url=file('lite.json'),index=await json(url)
  const entries=await parseLite(index,work,name=>name)
  const report={index:url,count:entries.size,originalsChecked:0,hasOriginalHashes:!!index.originals,
    stale:[],omitted:0}
  for (const [i,path] of paths.entries()) {
    const original=originals.get(path)
    if (!original) continue
    report.originalsChecked++
    if (entries.get(path).original!==original.bytes||index.originals&&index.originals[i]!==original.sha256.slice(0,32)) {
      if (report.stale.length<80) report.stale.push(path)
      else report.omitted++
    }
  }
  const address=path=>({name:entries.get(path).url,url:file(entries.get(path).url)})
  const result=await checkFiles(selected,paths.length,address,(path,asset)=>{
    const entry=entries.get(path)
    if (asset.bytes!==entry.bytes||entry.url!=='images/'+asset.sha256.slice(0,32)+'.webp') {
      throw new Error('省流图片与索引不一致。')
    }
  })
  return {...report,files:result.report,ok:result.report.ok&&!report.stale.length}
}

export async function inspectPublished(options,prepared) {
  const {source,novel,video,lite}=destination(options.published,options.novel||prepared?.snapshot.format==='novel',options.video||prepared?.snapshot.format==='video')
  if(video&&(lite||options.lite||options.trailer||novel))throw Error('独立视频不使用小说、省流图或预告参数。')
  if (novel&&(lite||options.lite||options.trailer)) throw new Error('小说不使用省流图或预告参数。')
  const file=publicFile(source),manifest=manifestName(novel,video)
  const result={ok:false,reader:readerLink(source),manifest:{url:file(manifest)},browserTested:false}
  try {
    const html=utf8((await request(PUBLIC_URL,MiB)).data)
    result.readerAvailable=html.includes('id="root"')&&html.includes('星页邮局')&&html.includes('type="module"')
    if (!result.readerAvailable) result.readerError='阅读器入口内容异常。'
  } catch(e) { result.readerAvailable=false;result.readerError=reason(e) }
  let remote
  try { remote=await request(file(manifest),MAX_MANIFEST) }
  catch(e) { result.manifest.error=reason(e);return result }
  const text=utf8(remote.data)
  const inspected=(video?inspectVideo:novel?inspectNovel:inspectComic)({scope:'manifest',text,strict:options.strict,requireTrailer:options.trailer})
  const {report}=inspected
  Object.assign(result.manifest,{sha256:remote.sha256,ok:report.ok,issues:report.issues,omitted:report.omitted})
  Object.assign(result,{summary:report.summary,languages:report.languages,guided:report.guided,sceneText:report.sceneText,printed:report.printed})
  if (!report.ok) return result
  if(report.media)result.media={...report.media,playbackVerified:false}
  const work=inspected.video??inspected.novel??inspected.comic
  result.format=formatOf(work,novel,video)
  const paths=assetsOf(work,novel,video)
  const media=new Set(mediaOf(work,novel,video))
  const local=prepared&&new Map(prepared.snapshot.files.map(f=>[f.path,f]))
  if (local) result.manifest.sameBytes=local.get(manifest)?.sha256===remote.sha256
  if (options.catalog||options.listed) {
    try {
      result.catalog=compareListing(await json(PUBLIC_URL+'catalog.json'),(video?videoMetadata:novel?novelMetadata:metadata)(source,work))
      result.catalog.ok=result.catalog.status==='matched'||(result.catalog.status==='unlisted'&&!options.listed)
    } catch(e) {result.catalog={ok:false,status:'unverified',error:reason(e)}}
  }
  let target
  try {
    target=publicTarget(options.published,source,work,novel,video)
    if (target) result.reader=target.reader
  } catch(e) {
    result.target={ok:false,error:reason(e)}
    return result
  }
  const titles=novel?chapterTitles(work):undefined
  const selection=pick(work,novel,paths,options.all,prepared?.local,target,video,media)
  result.mode=selection.mode
  if (selection.deferred) result.deferredChanges=selection.deferred
  if (!options.all) result.sample=selection.paths
  const {report:files,verified}=await checkFiles(selection.paths,paths.length,path=>({name:path,url:file(path)}),(path,asset)=>{
    if (novel&&target?.files.includes(path)) {
      const block=blocksOf(utf8(asset.data),path,titles.get(path))[target.paragraph-1]
      if(!block)throw new Error('阅读链接的段落超出本章范围。')
      if(target.cut&&!validCut(proseText(block.text,!/\.txt$/i.test(path)),target.cut))throw new Error('阅读链接的选句与当前版本不符。')
    }
    if (local&&local.get(path)?.sha256!==asset.sha256) throw new Error('公开文件与本地发布副本的 SHA-256 不一致。')
  },titles,novel?chapterLimits(work):undefined,media)
  result.files=files
  if (target) {
    const {reader,...position}=target
    result.target={...position,ok:target.files.every(p=>verified.has(p))}
  }
  if (options.lite||lite) {
    try { result.lite=await lightEdition(source,result.catalog,work,imagePaths(work),selection.paths.filter(p=>!media.has(p)&&!AUDIO.test(p)),local??verified) }
    catch(e) {result.lite={ok:false,error:reason(e)}}
  }
  result.ok=result.readerAvailable&&result.manifest.sameBytes!==false&&files.ok&&!selection.deferred&&
    result.catalog?.ok!==false&&result.lite?.ok!==false
  result.complete=result.ok&&files.unverified===0&&!report.media?.externalUnverified
  return result
}
