import {readAttribution} from '../src/attribution.ts'
import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {MAX_PARTS,parseNovel} from '../src/novel.ts'
import {inspectVideo} from '../src/videoChecks.ts'
import {metadata,novelMetadata,videoMetadata} from '../src/catalog.ts'
import {parseManifest, languageCode, sourceKey, relative, IMG, MAX_CHAPTERS, MAX_PAGES} from '../src/model.ts'
import {parseRepo, rawUrl, repoSource, requestText} from '../src/sources.ts'
import {inspectNovel} from '../src/novelChecks.ts'
import {inspectComic} from '../src/checks.ts'
import {filmInfo} from '../src/trailer.ts'
import {assetName} from '../src/lite.ts'

const load=path=>JSON.parse(readFileSync(path,'utf8'))
function check(ok,reason) {if (!ok) throw new Error('书城目录 · '+reason)}
function line(value,limit) {
  check(typeof value==='string' && !!value.trim() && value.length<=limit &&
    !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value),'需要不为空且不超过 '+limit+' 字符的单行文字')
  return value.trim()
}

// Publish a small, reviewed snapshot for discovery. Never store the remote manuscript or page list here.
export function catalogEntry(source,text,added) {
  check(source.kind==='github','只接受公开的 GitHub 作品地址')
  check(!source.file,'书城上架小说请提供 novel.json，单文件可直接分享阅读')
  let meta
  if (source.video) {
    const {report,video}=inspectVideo({scope:'manifest',text})
    check(report.ok,report.issues.map(i=>i.message).join(' '))
    meta=videoMetadata(source,video)
  } else if (source.novel) {
    const {report,novel}=inspectNovel({scope:'manifest',text})
    check(report.ok,report.issues.map(i=>i.message).join(' '))
    meta=novelMetadata(source,novel)
  } else {
    const {comic,report}=inspectComic({scope:'manifest',text})
    check(report.ok,report.issues.map(i=>i.message).join(' '))
    meta=metadata(source,comic)
  }
  const {key,source:location,...info}=meta
  check(info.author && info.intro && info.tags.length,'请先补全公开署名、内容简介和题材')
  return {repo:location.repo,ref:location.ref,path:location.path,added,...info}
}
function githubEntry(item) {
  const source=repoSource(item.repo,item.ref,item.path,item.novel===true,item.video===true)
  check(!source.file && !!source.video===!!item.video && !!source.novel===!!item.novel,'作品类型与目录不符')
  const count=item.count, pages=item.pages
  if (item.video) {
    check(item.video===true&&!item.novel&&!item.lite&&!item.preview&&!item.volumes&&Number.isSafeInteger(count)&&count>=1&&count<=2000&&pages===0,'视频集数或格式无效')
    check(!item.status||['ongoing','completed'].includes(item.status),'视频状态无效')
  } else if (item.novel) {
    check(item.novel===true && !item.lite && !item.preview && !item.volumes && Number.isSafeInteger(count) && count>=1 && count<=MAX_PARTS && pages===0,'小说章节数或格式无效')
    check(!item.status || ['ongoing','completed'].includes(item.status),'小说状态无效')
  } else check(Number.isSafeInteger(count)&&count>0&&count<=MAX_CHAPTERS && Number.isSafeInteger(pages)&&pages>=count&&pages<=MAX_PAGES,'页数或章节数无效')
  check(Array.isArray(item.tags) && item.tags.length && item.tags.length<=10,'需要 1 至 10 个题材标签')
  check(Array.isArray(item.translations),'translations 应列出可用的翻译语言')
  check(item.preview===undefined || typeof item.preview==='boolean','预告类型需为布尔值')
  check(!item.preview || typeof item.ad==='boolean','预告需要声明是否为广告')
  check(item.film===undefined || (item.preview && item.film && typeof item.film==='object' && !Array.isArray(item.film)),'只有预告可以填写影片资料')
  if ((!item.novel&&!item.video) || item.cover) {
    check(IMG.test(relative(item.cover)),'封面图片格式无效')
    rawUrl(source,item.cover)
  }
  const b={
    key:sourceKey(source),source,title:line(item.title,120),author:line(item.author,100),...readAttribution(item),
    ...(item.video && {video:true,...(item.status && {status:item.status})}),
    ...(item.novel && {novel:true,...(item.status && {status:item.status})}),
    intro:line(item.intro,220),cover:item.cover||'',tags:item.tags.map(t=>line(t,30)),count,pages,
    ...(item.language && {language:languageCode(item.language)}),
    translations:[...new Set(item.translations.map(t=>languageCode(t)))],
    ...(item.preview===true && {preview:true,ad:item.ad,...(item.film && {film:filmInfo(item.film)})}),
  }
  if (item.volumes!==undefined) {
    check(Number.isSafeInteger(item.volumes) && item.volumes>0 && Number.isSafeInteger(item.extras) &&
      item.extras>=0 && item.volumes+item.extras===count,'卷数与附录数量不符')
    b.volumes=item.volumes
    b.extras=item.extras
  }
  if (item.coverPreview) {
    check(/^covers\/[a-z0-9-]+\.webp$/.test(item.coverPreview) && existsSync('public/'+item.coverPreview),'请核对已获准使用的站内封面')
    b.coverPreview=item.coverPreview
    const small=item.coverPreview.replace(/\.webp$/,'-small.webp')
    if (existsSync('public/'+small)) b.coverSmall=small
  }
  if (item.lite) {
    check(typeof item.lite.ref==='string' && typeof (item.lite.path??'')==='string','需要指定省流版分支和目录')
    const lite=repoSource(source.repo,item.lite.ref,item.lite.path??source.path)
    b.lite={ref:lite.ref,path:lite.path}
  }
  return b
}
export const automaticPath='catalog/automatic.json'
export const readAutomatic=()=>load(automaticPath)
const positive=n=>Number.isSafeInteger(n)&&n>0
export function blocked(deny,entry) {
  const keys=[entry.work.repo.toLowerCase(),'owner:'+entry.ownerId,'repo:'+entry.repoId,'issue:'+entry.issue]
  return deny.some(key=>keys.includes(key.toLowerCase()))
}
// A withdrawal is per work, including after a branch rename. A transient HTTP
// status never writes a withdrawal. Keep no manuscript or synopsis in this list.
export const sameWork=(a,b)=>a.repo.toLowerCase()===b.repo.toLowerCase()&&
  a.path===b.path&&!!a.novel===!!b.novel&&!!a.video===!!b.video
export const withdrawn=(registry,source)=>(registry.withdrawn??[]).some(item=>sameWork(item,source))
// Only unprivileged, normalized metadata reaches the reader. The admission
// record, including the verified numeric GitHub IDs, stays out of catalog.json.
function admitted(registry) {
  check(registry?.version===1 && Array.isArray(registry.entries) && Array.isArray(registry.blocked) &&
    registry.blocked.every(k=>typeof k==='string' && /^(?:(?:repo|owner|issue):[1-9]\d*|[\w-]+\/[\w.-]+)$/.test(k)),'自动上架登记格式无效')
  for (const row of registry.withdrawn??[]) {
    const s=repoSource(row.repo,'main',row.path,!!row.novel,!!row.video)
    check(!s.file&&row.path===s.path&&(!('video' in row)||typeof row.video==='boolean')&&(!('novel' in row)||typeof row.novel==='boolean'),'撤回记录需要仓库和作品目录')
  }
  const issues=new Set()
  return registry.entries.flatMap(row=>{
    const {work,issue,ownerId,repoId,revision}=row
    check(positive(issue)&&positive(ownerId)&&positive(repoId)&&!issues.has(issue)&&/^[a-f0-9]{40}$/.test(revision),'自动上架凭据无效')
    issues.add(issue)
    check(work.repo&&work.sample===undefined&&work.featured===undefined&&work.coverPreview===undefined&&
      work.edition===undefined&&work.community===undefined,'自动上架不能指定推荐位、展示副本或版本说明')
    if (blocked(registry.blocked,row)||withdrawn(registry,work)) return []
    return [{...work,community:{issue}}]
  })
}
export function buildCatalog(index,registry) {
  if (!index) {
    index=load('catalog/works.json')
    registry??=readAutomatic()
  }
  const seen=new Set()
  check(index.version===1 && Array.isArray(index.works),'需要 version 1 和 works 列表')
  const extra=registry?admitted(registry):[]
  const works=[...index.works,...extra].map((item,i)=>{
    const {sample,added,featured,edition}=item
    check(/^\d{4}-\d\d-\d\d$/.test(added) && new Date(added).toISOString().slice(0,10)===added,'上架日期无效')
    let info
    if (sample!==undefined) {
      check(/^[a-z0-9-]+$/.test(sample) && !item.repo,'样例目录无效')
      const root='samples/'+sample+'/'
      const source={kind:'sample',id:sample}
      info=item.novel?novelMetadata(source,parseNovel(load('public/'+root+'novel.json'))):
        metadata(source,parseManifest(load('public/'+root+'comic.json')))
      if (item.novel && existsSync('public/'+root+'thumb.webp')) info.coverSmall=root+'thumb.webp'
      const directory='lite/'+sample+'/'
      if (existsSync('public/'+directory+'lite.json')) {
        info.lite={}
        if (!existsSync('public/samples/'+sample+'/thumb.webp')) {
          const [id]=load('public/'+directory+'lite.json').images[0]
          check(/^[a-f0-9]{32}$/.test(id) && existsSync('public/'+directory+assetName(id)),'省流封面不存在')
          info.coverSmall=directory+assetName(id)
        }
      }
      if (featured && !info.preview) check(existsSync('public/samples/'+sample+'/banner.webp'),'推荐样例缺少横图')
    } else info=githubEntry(item)
    check(!seen.has(info.key),'重复收录 '+info.title)
    check(!featured || !info.preview,'漫画预告使用独立的介绍页')
    seen.add(info.key)
    return {...info,added,...(featured===true && {featured:true}),...(edition && {edition:line(edition,44)}),
      ...(i>=index.works.length && {community:item.community})}
  })
  check(works.some(b=>b.featured),'至少选一部作品作为首页推荐')
  return {version:1,works}
}
export function writeCatalog() {
  const catalog=buildCatalog()
  writeFileSync('public/catalog.json',JSON.stringify(catalog,null,2)+'\n')
  return catalog
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const [, ,address,ref='',path='']=process.argv
  try {
    if (!address) throw new Error('用法：node scripts/catalog.mjs OWNER/REPO [ref] [path]')
    let source=parseRepo(address,ref,path)
    check(!source.file,'请指定包含 novel.json 的作品目录')
    const signal=new AbortController().signal
    let text=source.video ? await requestText(rawUrl(source,'video.json'),signal) :
      source.novel ? null : await requestText(rawUrl(source,'comic.json'),signal,true)
    if(text===null){
      text=await requestText(rawUrl(source,'novel.json'),signal,!source.novel)
      source=text===null?{...source,video:true}:{...source,novel:true}
      if(text===null)text=await requestText(rawUrl(source,'video.json'),signal)
    }
    const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'})
    const entry=catalogEntry(source,text,today)
    githubEntry(entry)
    console.log(JSON.stringify(entry,null,2))
  } catch(e) {
    console.error(e.message)
    process.exitCode=1
  }
}
