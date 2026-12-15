import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {metadata} from '../src/catalog.ts'
import {parseManifest, languageCode, sourceKey, relative, IMG, MAX_CHAPTERS, MAX_PAGES} from '../src/model.ts'
import {parseRepo, rawUrl, repoSource, requestText} from '../src/sources.ts'
import {inspectComic} from '../src/checks.ts'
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
  const {comic,report}=inspectComic({scope:'manifest',text})
  check(report.ok,report.issues.map(i=>i.message).join(' '))
  const {key,source:location,...info}=metadata(source,comic)
  check(info.author && info.intro && info.tags.length,'请先补全公开署名、内容简介和题材')
  return {repo:location.repo,ref:location.ref,path:location.path,added,...info}
}
function githubEntry(item) {
  const source=repoSource(item.repo,item.ref,item.path)
  const count=item.count, pages=item.pages
  check(Number.isSafeInteger(count)&&count>0&&count<=MAX_CHAPTERS && Number.isSafeInteger(pages)&&pages>=count&&pages<=MAX_PAGES,'页数或章节数无效')
  check(Array.isArray(item.tags) && item.tags.length && item.tags.length<=10,'需要 1 至 10 个题材标签')
  check(Array.isArray(item.translations),'translations 应列出可用的翻译语言')
  check(!item.preview || typeof item.ad==='boolean','预告需要声明是否为广告')
  check(IMG.test(relative(item.cover)),'封面图片格式无效')
  rawUrl(source,item.cover)
  const b={
    key:sourceKey(source),source,title:line(item.title,120),author:line(item.author,100),
    intro:line(item.intro,220),cover:item.cover,tags:item.tags.map(t=>line(t,30)),count,pages,
    ...(item.language && {language:languageCode(item.language)}),
    translations:[...new Set(item.translations.map(t=>languageCode(t)))],
    ...(item.preview===true && {preview:true,ad:item.ad}),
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
export function buildCatalog(index=load('catalog/works.json')) {
  const seen=new Set()
  check(index.version===1 && Array.isArray(index.works),'需要 version 1 和 works 列表')
  const works=index.works.map(item=>{
    const {sample,added,featured,edition}=item
    check(/^\d{4}-\d\d-\d\d$/.test(added) && new Date(added).toISOString().slice(0,10)===added,'上架日期无效')
    let info
    if (sample!==undefined) {
      check(/^[a-z0-9-]+$/.test(sample) && !item.repo,'样例目录无效')
      const comic=parseManifest(load('public/samples/'+sample+'/comic.json'))
      info=metadata({kind:'sample',id:sample},comic)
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
    return {...info,added,...(featured===true && {featured:true}),...(edition && {edition:line(edition,44)})}
  })
  check(works.some(b=>b.featured),'至少选一部作品作为首页推荐')
  return {version:1,works}
}
export function writeCatalog() {
  writeFileSync('public/catalog.json',JSON.stringify(buildCatalog(),null,2)+'\n')
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const [, ,address,ref='',path='']=process.argv
  try {
    if (!address) throw new Error('用法：node scripts/catalog.mjs OWNER/REPO [ref] [path]')
    const source=parseRepo(address,ref,path)
    const text=await requestText(rawUrl(source,'comic.json'),new AbortController().signal)
    const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'})
    const entry=catalogEntry(source,text,today)
    githubEntry(entry)
    console.log(JSON.stringify(entry,null,2))
  } catch(e) {
    console.error(e.message)
    process.exitCode=1
  }
}
