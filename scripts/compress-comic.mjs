import {createHash} from 'node:crypto'
import {lstat, mkdir, readFile, readdir, realpath, stat, writeFile} from 'node:fs/promises'
import {dirname, isAbsolute, join, relative, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import sharp from 'sharp'
import {audioFiles,audioProblem,maxClip} from '../src/audioFiles.ts'
import {mediaFiles,clipsOf,remapClip,MAX_VTT,MAX_VIDEO,VTT} from '../src/video.ts'
import {mediaProblem} from '../src/mediaChecks.ts'
import {remapDialogue} from '../src/guided.ts'
import {imagePaths, MAX_MANIFEST, parseManifest, serialize} from '../src/model.ts'
import {assetName, digest, identity, liteProfile, parseLite, webProfile} from '../src/lite.ts'

const idOf=bytes=>createHash('sha256').update(bytes).digest('hex').slice(0,32)
const indexName='lite.json'

async function read(root,name,limit=100*1024*1024) {
  let target=root
  for(const part of name.split('/')) {
    target=join(target,part)
    if ((await lstat(target)).isSymbolicLink()) throw new Error('不能使用符号链接 → '+name)
  }
  const info=await stat(target)
  if (!info.isFile() || info.size>limit) throw new Error('文件不可读或过大 → '+name)
  return readFile(target)
}
async function newOutput(root,destination) {
  const out=resolve(destination)
  const parent=await realpath(dirname(out))
  const rel=relative(root,join(parent,relative(dirname(out),out)))
  if (!rel || (!isAbsolute(rel) && rel.split(/[\\/]/)[0]!=='..')) throw new Error('输出位置必须在作品目录之外。')
  // Never overwrite an existing release, even when resuming after a failure.
  await mkdir(out)
  return out
}
function input(bytes) {
  return sharp(bytes,{limitInputPixels:65_000_000,failOn:'warning'})
}
async function encode(bytes,name,width,quality) {
  const image=input(bytes)
  const meta=await image.metadata()
  if (!['png','jpeg','webp','gif','heif'].includes(meta.format) || (meta.pages??1)>1) {
    throw new Error('只处理静态图片，请检查 → '+name)
  }
  const w=meta.autoOrient?.width??meta.width
  const h=meta.autoOrient?.height??meta.height
  if (h*Math.min(1,width/w)>16383) throw new Error('长条图过高，请先按分镜拆页 → '+name)
  return image.autoOrient().resize({width,withoutEnlargement:true})
    .webp({quality,effort:5,smartSubsample:true}).toBuffer()
}
async function load(root) {
  const json=await read(root,'comic.json',MAX_MANIFEST)
  return parseManifest(JSON.parse(json.toString('utf8').replace(/^\uFEFF/,'')))
}
async function validateOutput(out,images) {
  const expected=new Set(['lite.json','images',...[...images.values()].map(item=>item.url)])
  for(const dir of ['','images']) {
    for(const file of await readdir(join(out,dir),{withFileTypes:true})) {
      if (!dir && file.name==='.git' && file.isDirectory()) continue
      const path=dir?dir+'/'+file.name:file.name
      if (!expected.has(path) || file.isSymbolicLink()) throw new Error('省流目录有多余文件或链接 → '+path)
    }
  }
}
export async function coverPreview(source,destination) {
  const root=await realpath(source)
  const comic=await load(root)
  if (!/\.webp$/i.test(destination)) throw new Error('封面预览的输出文件应使用 .webp 扩展名。')
  const bytes=await read(root,comic.cover)
  const full=await encode(bytes,comic.cover,1120,90)
  const small=await encode(bytes,comic.cover,520,76)
  await writeFile(destination,full,{flag:'wx'})
  await writeFile(destination.replace(/\.webp$/i,'-small.webp'),small,{flag:'wx'})
  return {original:bytes.length,cover:full.length,small:small.length}
}
// A single clean edition is enough for most books. Use a separate empty output directory.
export async function webEdition(source,destination,progress) {
  const root=await realpath(source)
  const book=await load(root)
  const paths=imagePaths(book)
  const out=await newOutput(root,destination)
  await mkdir(join(out,'images'))
  const mapping=new Map()
  let original=0,bytes=0
  for (const [i,name] of paths.entries()) {
    const raw=await read(root,name)
    const data=await encode(raw,name,webProfile.width,webProfile.quality)
    await input(data).raw().toBuffer()
    const clean='images/'+String(i+1).padStart(5,'0')+'.webp'
    await writeFile(join(out,clean),data,{flag:'wx'})
    mapping.set(name,clean)
    original+=raw.length
    bytes+=data.length
    progress?.(i+1,paths.length)
  }
  const audio=audioFiles(book)
  let audioBytes=0
  if(audio.length)await mkdir(join(out,'audio'))
  for(const [i,name] of audio.entries()){
    const raw=await read(root,name,maxClip)
    const problem=audioProblem(name,raw.length,raw)
    if(problem)throw Error(name+' · '+problem.message)
    const path='audio/'+String(i+1).padStart(5,'0')+name.slice(name.lastIndexOf('.')).toLowerCase()
    await writeFile(join(out,path),raw,{flag:'wx'})
    mapping.set(name,path)
    audioBytes+=raw.length
  }
  const media=mediaFiles(clipsOf(book))
  if(media.length)await mkdir(join(out,'clips'))
  let mediaBytes=0
  for(const [i,name] of media.entries()){
    const raw=await read(root,name,VTT.test(name)?MAX_VTT:MAX_VIDEO)
    const problem=mediaProblem(name,raw.length,raw)
    if(problem)throw Error(name+' · '+problem.message)
    const path='clips/'+String(i+1).padStart(5,'0')+name.slice(name.lastIndexOf('.')).toLowerCase()
    await writeFile(join(out,path),raw,{flag:'wx'})
    mapping.set(name,path)
    mediaBytes+=raw.length
  }
  book.cover=mapping.get(book.cover)
  delete book.lite
  for (const chapter of book.chapters) for (const page of chapter.pages) {
    page.src=mapping.get(page.src)
    if(page.clips)page.clips=page.clips.map(c=>remapClip(c,name=>mapping.get(name)))
    if (page.audio) page.audio=Object.fromEntries(Object.entries(page.audio).map(([k,path])=>[k,mapping.get(path)]))
    if (page.dialogue) page.dialogue=remapDialogue(page.dialogue,path=>mapping.get(path))
    for (const t of Object.values(page.translations??{})) if (t.src) t.src=mapping.get(t.src)
  }
  const json=serialize(parseManifest(book))
  if (Buffer.byteLength(json)>MAX_MANIFEST) throw new Error('清单过大，请分卷处理。')
  await writeFile(join(out,'comic.json'),json,{flag:'wx'})
  return {images:paths.length,...(media.length&&{mediaFiles:media.length,mediaBytes}),...(audio.length&&{audioFiles:audio.length,audioBytes}),original,bytes,savedPercent:Math.round((1-bytes/original)*1000)/10}
}
// Reuse only verified, content-addressed files from a previous release the author trusts.
async function previousImages(folder) {
  const root=await realpath(folder)
  const index=JSON.parse(await read(root,indexName,MAX_MANIFEST))
  if (index.version!==1 || !Array.isArray(index.images) || !Array.isArray(index.originals) ||
      index.images.length!==index.originals.length) throw new Error('该旧版缺少原图摘要，请省略 --reuse 完整处理一次。')
  const cache=new Map()
  for (const [i,item] of index.images.entries()) {
    const source=index.originals[i]
    if (Array.isArray(item) && typeof item[0]==='string' && /^[a-f0-9]{32}$/.test(item[0]) &&
        typeof source==='string' && /^[a-f0-9]{32}$/.test(source)) cache.set(source,item)
  }
  return async (hash,originalSize)=>{
    const item=cache.get(hash)
    if (!item || item[1]!==originalSize) return
    const data=await read(root,assetName(item[0])).catch(()=>undefined)
    if (!data || data.length!==item[2] || idOf(data)!==item[0]) return
    const meta=await input(data).metadata().catch(()=>null)
    if (meta?.format==='webp' && meta.width<=liteProfile.width && (meta.pages??1)===1 && !meta.exif && !meta.xmp) return data
  }
}
export async function compress(source,destination,progress,reuse) {
  const root=await realpath(source)
  const comic=await load(root)
  const paths=imagePaths(comic)
  const previous=reuse && await previousImages(reuse)
  const out=await newOutput(root,destination)
  await mkdir(join(out,'images'))
  const images=[],originals=[]
  const seen=new Set()
  let original=0,bytes=0,reused=0
  for (const [i,name] of paths.entries()) {
    const raw=await read(root,name)
    const hash=idOf(raw)
    originals.push(hash)
    const prior=previous && await previous(hash,raw.length)
    if (prior) reused++
    // Small lettering benefits from sharp chroma subsampling. Never enlarge a small source.
    const data=prior || await encode(raw,name,liteProfile.width,liteProfile.quality)
    const id=idOf(data)
    if (!seen.has(id)) await writeFile(join(out,assetName(id)),data,{flag:'wx'})
    seen.add(id)
    images.push([id,raw.length,data.length])
    original+=raw.length
    bytes+=data.length
    progress?.(i+1,paths.length)
  }
  const index={version:1,source:await digest(identity(comic)),images,originals}
  await parseLite(index,comic,assetName=>assetName)
  const json=JSON.stringify(index)+'\n'
  if (Buffer.byteLength(json)>MAX_MANIFEST) throw new Error('图片索引过大，请将作品拆成独立的卷。')
  await writeFile(join(out,indexName),json,{flag:'wx'})
  return {images:images.length,files:seen.size,reused,original,bytes,savedPercent:Math.round((1-bytes/original)*1000)/10}
}
export async function verifyLite(source,destination) {
  const root=await realpath(source)
  const out=await realpath(destination)
  const comic=await load(root)
  const index=JSON.parse(await read(out,indexName,MAX_MANIFEST))
  const images=await parseLite(index,comic,path=>path)
  await validateOutput(out,images)
  let offset=0
  for (const [name,entry] of images) {
    const raw=await read(root,name)
    const bytes=await read(out,entry.url)
    if ((index.originals && index.originals[offset]!==idOf(raw)) || entry.original!==raw.length ||
        entry.bytes!==bytes.length || assetName(idOf(bytes))!==entry.url) {
      throw new Error('省流图片或原文件发生变化 → '+name)
    }
    offset++
    const meta=await input(bytes).metadata()
    if (meta.format!=='webp' || meta.width>liteProfile.width || (meta.pages??1)!==1) throw new Error('省流图片格式错误 → '+name)
    await input(bytes).raw().toBuffer()
  }
  return {verified:images.size}
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const args=process.argv.slice(2)
  const mode=args[0]?.startsWith('--') ? args.shift() : '--web'
  try {
    const reuse=mode==='--lite' && args.length===4 && args[2]==='--reuse' && args[3]
    if ((!reuse && args.length!==2) || !['--web','--lite','--cover','--check'].includes(mode)) {
      throw new Error('用法 node compress-comic.mjs [--web|--lite|--cover|--check] 公开成稿目录 输出位置 [--reuse 旧省流目录]')
    }
    const [source,destination]=args
    const convert=mode==='--web'?webEdition:compress
    const result=mode==='--cover'?await coverPreview(source,destination):mode==='--check'?
      await verifyLite(source,destination):await convert(source,destination,(i,n)=>{
        if (i%25===0 || i===n) console.error('WebP '+i+'/'+n)
      },reuse)
    console.log(JSON.stringify(result))
  } catch(e) {
    console.error(e.message)
    process.exitCode=1
  }
}
