import { createHash } from 'node:crypto'
import { inspectComic, imageProblem } from '../src/checks.ts'
import { inspectVideo } from '../src/videoChecks.ts'
import { VTT, MAX_VTT, MAX_VIDEO, VIDEO } from '../src/video.ts'
import { mediaProblem } from '../src/mediaChecks.ts'
import { inspectNovel, chapterProblem, chapterTitles, chapterLimits } from '../src/novelChecks.ts'
import { imagePaths, MAX_MANIFEST } from '../src/model.ts'
import { TEXT, MAX_TEXT } from '../src/novel.ts'
import { AUDIO, maxClip } from '../src/audioFiles.ts'
import { LITE_BRANCH, parseLite } from '../src/lite.ts'
import { PUBLIC_URL, parseRepo, rawUrl, repoSource } from '../src/sources.ts'
import { acceptsSource, autoTitle, formBody, manifestLink } from '../src/autoListing.ts'
import { assetsOf, mediaOf, manifestName, sha256 } from './release-files.mjs'
import { blocked, buildCatalog, catalogEntry, sameWork, withdrawn } from './catalog.mjs'
import { prepareUpdates } from './updates.mjs'

const MiB=1024*1024
const utf8=data=>new TextDecoder('utf-8',{fatal:true}).decode(data)
const positive=n=>Number.isSafeInteger(n)&&n>0
const hash=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value)
const branch=value=>typeof value==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,99}$/.test(value)&&!hash(value)
export const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'})
export const blobSha=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')

// Never return exception strings, applicant-supplied Markdown or upstream errors to Issues or workflow commands.
export const reasons={
  form:'请仅填写自动上架表单中的清单文件链接。',
  address:'请确认仓库已公开并且清单可读。请填写 GitHub 上 comic.json、novel.json 或 video.json 的文件链接，使用实际分支或 HEAD。',
  manifest:'清单未通过发布检查。请核对书名、署名、简介、题材、封面及章节，使用官方检查器定位问题。',
  assets:'清单引用的文件缺失、类型不符或无法直接读取。请检查大小写、译文、配音、图片和 Git LFS 指针。',
  lite:'请核对 starpage-lite 分支同目录的省流索引和图片。没有省流版时无需声明 lite。',
  changed:'公开内容在检查期间变动，或读者地址仍在缓存旧版本。请在版本稳定后重试。',
  duplicate:'此作品已有书目或同一位置已有其他版本，不会重复收录或覆盖。请核对现有阅读链接，变更书目请走人工通道。',
  review:'这份申请需要人工核对，已留在原帖。请勿重复提交。',
  network:'暂时无法核实公开文件或 GitHub 服务状态。请核对公开地址，稍后重试。',
  publish:'书目可能已登记，但尚未核实正式站。请先查公开书目，未生效时由维护者重试发布，请勿重复提交。',
}
export class Review extends Error {}
export function requireThat(ok,code='review') { if (!ok) throw new Review(code) }
export function reason(error) {
  return error instanceof Review&&Object.hasOwn(reasons,error.message)?error.message:'network'
}
export function optedIn(issue) {
  return typeof issue?.title==='string'&&issue.title.startsWith(autoTitle)&&typeof issue.body==='string'&&
    issue.body.length<=4096
}

export function parseApplication(issue) {
  requireThat(optedIn(issue),'form')
  const body=issue.body.trim().replaceAll('\r\n','\n')
  const values=body.split('\n').map(s=>s.trim()).filter(Boolean)
  const address=values.at(-1)
  requireThat(values.length===1||values.join('\n')===formBody(address).replaceAll('\n\n','\n'),'form')
  // Accept literal Unicode as well as the percent-encoded paths produced by GitHub.
  requireThat(/^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/blob\/[^/?#]+\/(?:[^?#]+\/)?(?:comic|novel|video)\.json$/.test(address)&&
    !/[\s\\<>\p{Cc}]|%(?:2f|5c|25)/iu.test(address),'address')
  let source
  try {
    source=parseRepo(address)
    requireThat(decodeURI(manifestLink(source))===decodeURI(address)&&acceptsSource(source),'address')
  } catch { throw new Review('address') }
  return source
}

// A runner shares the anonymous API IP quota with other jobs. Its ephemeral
// token is only for these GitHub REST metadata GETs, never for an asset URL,
// the application site, a redirect, or any code from the applicant.
export function listingReader(token,send=fetch) {
  return (url,max)=>publicBytes(url,max,(address,options)=>{
    const target=new URL(address)
    if(target.origin==='https://api.github.com'&&token){
      requireThat(/^\/repos\/[\w-]+\/[\w.-]+(?:\/branches\/[\w.-]+|\/git\/trees\/[a-f0-9]{40})?$/.test(target.pathname)&&
        (!target.search||target.search==='?recursive=1'),'address')
      return send(address,{...options,method:'GET',headers:{...options.headers,Authorization:'Bearer '+token}})
    }
    return send(address,options)
  })
}

// Public assets and the published catalog must always work anonymously.
export async function publicBytes(url,max,send=fetch) {
  const target=new URL(url)
  const catalog=target.origin+target.pathname===PUBLIC_URL+'catalog.json'
  requireThat((catalog||['https://api.github.com','https://raw.githubusercontent.com'].includes(target.origin))&&
    !target.username&&!target.password&&!target.hash,'address')
  const response=await send(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(18000),
    headers:{'user-agent':'Starpage-Post-Listing'}})
  if (!response.ok||Number(response.headers.get('content-length'))>max) {
    await response.body?.cancel()
    const error=new Review(response.status===404?'address':response.ok?'review':'network')
    error.httpStatus=response.status
    throw error
  }
  const parts=[]
  let size=0
  for await (const part of response.body) {
    size+=part.length
    requireThat(size<=max)
    parts.push(part)
  }
  return Buffer.concat(parts,size)
}
const api=(source,path='')=>'https://api.github.com/repos/'+source.repo+path
const get=async (read,url,max=MiB)=>JSON.parse(utf8(await read(url,max)))
export async function repoInfo(read,source) {
  const repo=await get(read,api(source))
  requireThat(positive(repo.id)&&repo.full_name?.toLowerCase()===source.repo.toLowerCase()&&
    repo.visibility==='public'&&repo.private===false&&!repo.disabled&&positive(repo.owner?.id),'address')
  return repo
}
export async function revision(read,source) {
  requireThat(branch(source.ref)&&source.ref!=='HEAD','address')
  const {name,commit}=await get(read,api(source,'/branches/'+source.ref))
  requireThat(name===source.ref&&hash(commit?.sha)&&hash(commit.commit?.tree?.sha),'address')
  return {sha:commit.sha,tree:commit.commit.tree.sha}
}
async function directory(read,source,rev) {
  const data=await get(read,api(source,'/git/trees/'+rev.tree+'?recursive=1'),12*MiB)
  requireThat(data.sha===rev.tree&&data.truncated===false&&Array.isArray(data.tree))
  const map=new Map(data.tree.map(f=>[f.path,f]))
  function file(path,max=100*MiB) {
    const entry=map.get(source.path?source.path+'/'+path:path)
    requireThat(entry?.type==='blob'&&['100644','100755'].includes(entry.mode)&&hash(entry.sha)&&
      positive(entry.size)&&entry.size<=max,'assets')
    return entry
  }
  async function contents(path,max,live=false) {
    const {size,sha}=file(path,max)
    const data=await read(rawUrl(live?source:{...source,ref:rev.sha},path),size)
    requireThat(data.length===size&&blobSha(data)===sha,'changed')
    return data
  }
  return {file,contents}
}
function selection(book,novel,video,paths,dir,media) {
  const limit=p=>media.has(p)?(VTT.test(p)?MAX_VTT:MAX_VIDEO):TEXT.test(p)?MAX_TEXT:AUDIO.test(p)?maxClip:100*MiB
  const size=paths.reduce((sum,p)=>sum+dir.file(p,limit(p)).size,0)
  if (paths.length<=32&&size<=32*MiB) return paths
  const [first,last]=[book.chapters[0],book.chapters.at(-1)]
  const subset=[book.cover]
  if(!video)subset.push(novel?first.src:first.pages[0].src,novel?last.src:last.pages.at(-1).src,
    paths.find(p=>!media.has(p)&&AUDIO.test(p)),Object.values(first.translations??{})[0]?.src)
  // Bound work even for long series. Only repository blobs can be sampled.
  const movies=[...media].filter(p=>VIDEO.test(p))
  subset.push(movies[0],movies.at(-1),[...media].find(p=>VTT.test(p)))
  return [...new Set(subset.filter(Boolean))]
}

export async function assets(read,source,rev) {
  const dir=await directory(read,source,rev)
  const novel=!!source.novel,video=!!source.video
  const text=utf8(await dir.contents(manifestName(novel,video),MAX_MANIFEST,true))
  const parsed=(video?inspectVideo:novel?inspectNovel:inspectComic)({scope:'manifest',text})
  requireThat(parsed.report.ok,'manifest')
  const book=parsed.video??parsed.comic??parsed.novel
  const paths=assetsOf(book,novel,video)
  const media=new Set(mediaOf(book,novel,video))
  const selected=selection(book,novel,video,paths,dir,media)
  const titles=novel?chapterTitles(book):null
  const limits=novel?chapterLimits(book):null
  const digests=new Map()
  for (const name of selected) {
    const bytes=await dir.contents(name)
    requireThat(!(media.has(name)?mediaProblem(name,bytes.length,bytes):TEXT.test(name)?chapterProblem(bytes.length,bytes,name,titles.get(name),limits.get(name)):
      imageProblem(name,bytes.length,bytes)),'assets')
    digests.set(name,sha256(bytes).slice(0,32))
  }
  if (book.lite) {
    try {
      const lite={...source,ref:LITE_BRANCH}
      const mirror=await directory(read,lite,await revision(read,lite))
      const index=JSON.parse(utf8(await mirror.contents('lite.json',MAX_MANIFEST,true)))
      const entries=await parseLite(index,book,x=>x)
      for (const [i,name] of imagePaths(book).entries()) {
        const asset=entries.get(name)
        requireThat(dir.file(name).size===asset.original&&mirror.file(asset.url).size===asset.bytes,'lite')
        if (digests.has(name)) {
          const bytes=await mirror.contents(asset.url)
          requireThat(!imageProblem(asset.url,bytes.length,bytes)&&asset.url==='images/'+sha256(bytes).slice(0,32)+'.webp'&&
            (!index.originals||index.originals[i]===digests.get(name)),'lite')
        }
      }
    } catch {throw new Review('lite')}
  }
  return {text,checked:selected.length,total:paths.length}
}

export function preflight(registry,id,repo,source,issue) {
  const stub={issue,ownerId:id,repoId:repo,work:source}
  requireThat(!blocked(registry.blocked,stub)&&!withdrawn(registry,source))
  requireThat(!registry.entries.some(e=>e.issue===issue||sameWork(e.work,source)||
    e.repoId===repo&&e.work.path===source.path&&!!e.work.novel===!!source.novel&&!!e.work.video===!!source.video),'duplicate')
  const current=buildCatalog(undefined,registry)
  requireThat(!current.works.some(({source:s})=>s.kind==='github'&&sameWork(s,source)),'duplicate')
}

export function append(registry,entry) {
  const {work,issue,ownerId,repoId}=entry
  preflight(registry,ownerId,repoId,work,issue)
  const candidate={...registry,entries:[...registry.entries,entry]}
  requireThat(Buffer.byteLength(JSON.stringify(candidate,null,2))<2*MiB)
  const catalog=buildCatalog(undefined,candidate)
  prepareUpdates(catalog)
  return candidate
}

export async function checkListing(issue,registry,read=publicBytes,day=today()) {
  const input=parseApplication(issue)
  const repo=await repoInfo(read,input)
  const source=repoSource(repo.full_name,input.ref==='HEAD'?repo.default_branch:input.ref,input.path,!!input.novel,!!input.video)
  preflight(registry,repo.owner.id,repo.id,source,issue.number)
  const rev=await revision(read,source)
  const {text,total,checked}=await assets(read,source,rev)
  let work
  try {
    work=catalogEntry(source,text,day)
  } catch(e) {throw e instanceof Review?e:new Review('manifest')}
  const entry={work,revision:rev.sha,ownerId:repo.owner.id,repoId:repo.id,issue:issue.number}
  append(registry,entry)
  return {entry,total,checked}
}
