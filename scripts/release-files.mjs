import { createHash } from 'node:crypto'
import { createReadStream, constants, copyFileSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { inspectDirectory } from './inspect-directory.mjs'
import { AUDIO,audioFiles } from '../src/audioFiles.ts'
import { imagePaths, IMG, isObject, relative as localPath } from '../src/model.ts'
import { novelFiles, TEXT } from '../src/novel.ts'
import { clipsOf, mediaFiles, allVideoFiles, VIDEO, VTT } from '../src/video.ts'
import { guidedAssets } from '../src/guided.ts'

export const sha256=value=>createHash('sha256').update(value).digest('hex')
export const manifestName=(novel,video=false)=>video?'video.json':novel?'novel.json':'comic.json'
export const mediaOf=(work,novel,video=false)=>mediaFiles(video?work.chapters:novel?[]:clipsOf(work))
export const assetsOf=(work,novel,video=false)=>video?allVideoFiles(work):
  [...(novel?[...(work.cover?[work.cover]:[]),...novelFiles(work)]:imagePaths(work)),...audioFiles(work),...mediaOf(work,novel)]
export const formatOf=(work,novel,video=false)=>video?'video':novel?'novel':work.trailer?'preview':'comic'

async function measure(root,path) {
  let bytes=0
  const hash=createHash('sha256')
  for await (const block of createReadStream(join(root,path))) {hash.update(block);bytes+=block.length}
  return {path,bytes,sha256:hash.digest('hex')}
}
function portable(path) {
  localPath(path)
  if (path.split('/').some(p=>p.startsWith('.')||/[. ]$/.test(p)||/^(con|prn|nul|aux|com\d|lpt\d)(\.|$)/i.test(p))) {
    throw new Error('请核对发布目录的文件名，不能包含隐藏路径或系统保留名。')
  }
  return path
}
const hex=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)
const invalid='上次快照格式不符，请使用此工具生成的完整快照。'
function previous(file,current) {
  const info=statSync(file)
  if (!info.isFile()||info.size>64*1024*1024) throw new Error(invalid)
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(file)))
  if (!isObject(data)||data.version!==1||!hex(data.workSha256)||!Array.isArray(data.files)||
      !Array.isArray(data.chapters)||!data.chapters.length||!data.chapters.every(hex)) throw new Error(invalid)
  if (data.workSha256!==current.workSha256||data.format!==current.format) {
    throw new Error('书名、署名或类型与快照不一致。请核对版本，改名后可完整核验并另存新快照。')
  }
  const manifest=manifestName(data.format==='novel',data.format==='video')
  const seen=new Set()
  for (const item of data.files) {
    if (!isObject(item)||typeof item.path!=='string'||seen.has(item.path)||!hex(item.sha256)||
        !Number.isSafeInteger(item.bytes)||item.bytes<1||
        (item.path!==manifest&&!IMG.test(item.path)&&!AUDIO.test(item.path)&&!VIDEO.test(item.path)&&!VTT.test(item.path)&&!(data.format==='novel'&&TEXT.test(item.path)))) throw new Error(invalid)
    seen.add(portable(item.path))
  }
  if (!seen.has(manifest)||(data.format!=='video'&&seen.size<2)) throw new Error(invalid)
  return data
}
function chapterFiles(ch,novel,video) {
  if(video)return mediaFiles([ch])
  if (novel) return [...novelFiles({chapters:[ch]}),...Object.values(ch.audio??{})]
  return ch.pages.flatMap(p=>[p.src,...mediaFiles(p.clips??[]),...Object.values(p.audio??{}),...guidedAssets(p).map(entry=>entry.src),
    ...Object.values(p.translations??{}).flatMap(t=>t.src?[t.src]:[])])
}
function changes(work,snapshot,prior) {
  const old=new Map(prior.files.map(f=>[f.path,f]))
  const added=[],modified=[]
  let transferBytes=0,unchangedBytes=0
  for (const file of snapshot.files) {
    const before=old.get(file.path)
    old.delete(file.path)
    if (before?.sha256===file.sha256&&before.bytes===file.bytes) {unchangedBytes+=file.bytes;continue}
    transferBytes+=file.bytes
    if (before) modified.push(file.path)
    else added.push(file.path)
  }
  const changed=new Set([...added,...modified])
  const chapters=snapshot.chapters.flatMap((hash,i)=>hash!==prior.chapters[i]||
    chapterFiles(work.chapters[i],snapshot.format==='novel',snapshot.format==='video').some(p=>changed.has(p))?[i+1]:[])
  // An old filename is only a review hint. It is never used to read, copy or remove anything.
  return {added,modified,removed:[...old.keys()],unchanged:snapshot.files.length-changed.size,
    transferBytes,unchangedBytes,chapters,previousChapters:prior.chapters.length}
}

export async function prepare(directory,options) {
  const root=realpathSync(directory)
  const {report,comic,novel,video}=inspectDirectory(root,{release:true,strict:options.strict,novel:options.novel,video:options.video,requireTrailer:options.trailer})
  const local={ok:report.ok,summary:report.summary,issues:report.issues,omitted:report.omitted,languages:report.languages,sceneText:report.sceneText,media:report.media}
  if (!report.ok) return {local}
  const work=video??novel??comic
  const format=formatOf(work,!!novel,!!video)
  const files=[]
  const names=[manifestName(novel,video),...assetsOf(work,!!novel,!!video)]
  for (const path of names) files.push(await measure(root,portable(path)))
  const snapshot={version:1,format,workSha256:sha256(JSON.stringify([format,work.title,work.author])),
    chapters:work.chapters.map(c=>sha256(JSON.stringify(c))),files}
  const diff=options.previous?changes(work,snapshot,previous(options.previous,snapshot)):undefined
  Object.assign(local,{format,files:files.length,bytes:files.reduce((n,f)=>n+f.bytes,0),diff})
  return {root,local,snapshot}
}

// Existing parent + exclusive creation. An output folder cannot be used to patch a working tree in place.
function external(root,path) {
  const out=resolve(path)
  const parent=realpathSync(dirname(out))
  const distance=relative(root,parent)
  if (!isAbsolute(distance)&&distance!=='..'&&!distance.startsWith('..'+sep)) {
    throw new Error('请把快照或增量目录另存到发布目录以外。')
  }
  return join(parent,basename(out))
}
export async function writeOutputs({root,local,snapshot},options) {
  const result={}
  const out=options.snapshot&&external(root,options.snapshot)
  const patch=options.delta&&external(root,options.delta)
  if (out&&!/\.json$/i.test(out)) throw new Error('快照请另存为新的 JSON 文件。')
  if (patch) {
    const selected=new Set([...local.diff.added,...local.diff.modified])
    if (selected.size) {
      mkdirSync(patch)
      for (const item of snapshot.files) {
        if (!selected.has(item.path)) continue
        const target=join(patch,item.path)
        mkdirSync(dirname(target),{recursive:true})
        copyFileSync(join(root,item.path),target,constants.COPYFILE_EXCL)
        if ((await measure(patch,item.path)).sha256!==item.sha256) throw new Error('复制时文件发生变化。请勿使用本次增量目录，重新检查后另存。')
      }
    }
    result.deltaFiles=selected.size
  }
  if (out) {
    writeFileSync(out,JSON.stringify(snapshot,null,2)+'\n',{flag:'wx'})
    result.snapshot=true
  }
  return result
}
