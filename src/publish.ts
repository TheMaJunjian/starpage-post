import { readAttribution, type Attribution } from './attribution.ts'
import { remapClip, VTT, MAX_VIDEO, MAX_VTT } from './video.ts'
import { mediaProblem } from './mediaChecks.ts'
import { audioProblem,maxClip } from './audioFiles.ts'
import { guidedAssets, remapDialogue } from './guided.ts'
import { imagePaths, MAX_MANIFEST, parseManifest, serialize, type Book, type Comic, type Page, type Translation } from './model.ts'
import { readFeedback, type FeedbackChannel } from './feedbackChannel.ts'
import { readSupport, type SupportLinks } from './support.ts'
import { assetName, digest, identity, liteProfile, parseLite, webProfile } from './lite.ts'

export type TranslationSelection = { sceneText?: boolean; text?: boolean; images?: boolean }
export type OutputFormat = 'webp'|'dual'|'original'|'png'
export type ReleaseOptions = {
  ranges?: readonly string[]
  postcards?: Record<number,Record<string,string>>
  cover?: boolean
  chapterTitles?: boolean
  intro?: boolean
  attribution?:Attribution
  trailer?: boolean
  sceneText?: boolean
  transcripts?: boolean
  panels?:boolean
  printed?:boolean
  pageNames?:boolean
  routes?:boolean
  reading?:boolean
  audio?:boolean
  clips?:boolean
  dialogue?:boolean
  layers?:boolean
  descriptions?: boolean
  languages?: Record<string,TranslationSelection>
  format?: OutputFormat
  feedback?: FeedbackChannel | 'issues'
  support?: SupportLinks
}
export type Volume = { data:string; images:Map<string,File>; media:Map<string,File>; audio:Map<string,File>; comic:Comic; format:OutputFormat; bytes:number }

// A blank range means the whole checked chapter. Never silently widen an invalid range.
export function pageIndices(input: string, count:number): number[] {
  if (!input.trim()) return Array.from({length:count},(_,i)=>i)
  const spans=input.normalize('NFKC').replace(/[–—~至]/g,'-').split(/[,、]/)
  const changes=new Int32Array(count+1)
  for (const span of spans) {
    const match=span.match(/^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/)
    if (!match) throw new Error('请填写页码或区间，例如 1-3,5。')
    const first=Number(match[1]), last=Number(match[2]??match[1])
    if (first < 1 || first > last || last > count) throw new Error('页码须在 1 到 '+count+' 之间，起始页不能大于结束页。')
    changes[first-1]++
    changes[last]--
  }
  const result:number[]=[]
  let included=0
  for (let i=0;i<count;i++) {
    included+=changes[i]
    if (included) result.push(i)
  }
  return result
}

// Selection is a positive list. Never spread source metadata into a public release.
export function prepareVolume(book: Book, selected: boolean[], title: string, author: string, options:ReleaseOptions={}):Volume {
  const { comic, localFile } = book
  const format=options.format??'original'
  if (!localFile || book.source.kind !== 'local') throw new Error('仅能导出已选择的本地文件。')
  if (comic.trailer && !options.trailer) throw new Error('请先核对并确认公开漫画预告资料，保留 AI 与广告声明。')
  // Don't publish a private contact or reopen a closed channel by re-exporting.
  const choice=options.feedback ?? (comic.feedback===undefined?'issues':false)
  const feedback=readFeedback(choice==='issues'?undefined:choice)
  if (feedback.problem) throw new Error(feedback.problem)
  const support=readSupport(options.support)
  if (support.problem) throw new Error(support.problem.message)
  const images = new Map<string, File>()
  const audio=new Map<string,File>()
  const media=new Map<string,File>()
  const mediaNames=new Map<string,string>()
  function asset(path:string){
    const prior=mediaNames.get(path)
    if(prior)return prior
    const file=localFile!(path)
    if(!file?.size||file.size>(VTT.test(path)?MAX_VTT:MAX_VIDEO))throw Error('请核对视频或字幕文件及大小 '+path)
    const name='clips/'+String(media.size+1).padStart(5,'0')+path.slice(path.lastIndexOf('.')).toLowerCase()
    mediaNames.set(path,name)
    media.set(name,file)
    return name
  }
  const voiceNames=new Map<string,string>()
  function voice(src:string){
    const prior=voiceNames.get(src)
    if(prior)return prior
    const file=localFile!(src)
    if(!file?.size||file.size>maxClip)throw Error('配音文件缺失、为空或大于 12 MiB，请核对 '+src)
    const name='audio/'+String(audio.size+1).padStart(5,'0')+src.slice(src.lastIndexOf('.')).toLowerCase()
    voiceNames.set(src,name)
    audio.set(name,file)
    return name
  }
  const names = new Map<string, string>()
  const add = (src: string, stem: string) => {
    const previous = names.get(src)
    if (previous) return previous
    const file = localFile(src)
    if (!file) throw new Error(`无法读取 ${src}，请检查是否漏了图片或取消对应选项。`)
    if (!file.size) throw new Error('图片是空文件，请检查 '+src+'。')
    const name = stem + (format==='original' ? src.slice(src.lastIndexOf('.')).toLowerCase():format==='png'?'.png':'.webp')
    names.set(src,name)
    images.set(name, file)
    return name
  }
  const chapters:Comic['chapters']=[]
  for (const [index,ch] of comic.chapters.entries()) {
    if (!selected[index]) continue
    const number=chapters.length+1
    const positions=pageIndices(options.ranges?.[index]||'',ch.pages.length)
    const allowed=new Map<string,Set<number>>()
    for (const [code,range] of Object.entries(options.postcards?.[index]??{})) {
      if (!range.trim()) continue // A blank opt-in never grants the whole chapter.
      if (comic.trailer || !author.trim()) throw new Error('漫画明信片只适用于有公开署名的普通漫画。')
      const original=code==='original'
      const label='第 '+(index+1)+' 话'+(original?'原图':code+' 译图')+'的明信片页码'
      const selectedPages=new Set(positions)
      try {
        const requested=pageIndices(range,ch.pages.length)
        for (const n of requested) {
          if (!selectedPages.has(n) || (!original && (!options.languages?.[code]?.images || !ch.pages[n].translations?.[code]?.src))) {
            throw new Error('第 '+(n+1)+' 页没有选中发布这张图片。')
          }
        }
        allowed.set(code,new Set(requested))
      } catch (e) { throw new Error(label+'有误。'+(e instanceof Error?e.message:'')) }
    }
    const pages=positions.map((pos,j):Page=>{
      const p=ch.pages[pos]
      const stem = `ch${String(number).padStart(2,'0')}/${String(j+1).padStart(3,'0')}`
      const page:Page={src:add(p.src,stem)}
      if (p.sceneText && options.sceneText) page.sceneText=p.sceneText
      if (p.panels && options.panels) page.panels=p.panels
      if (options.pageNames) {
        if (p.title) page.title=p.title
        if (p.episode!==undefined) page.episode=p.episode
      }
      if (p.transcript && options.printed) {
        if (!page.sceneText&&p.transcript.some(t=>t.sceneId)) throw new Error('文字稿引用了画内文字。请确认是否同时公开画内文字与位置。')
        page.transcript=page.panels?p.transcript:p.transcript.map(({panelId,...item})=>item)
      }
      if (p.dialogue && options.dialogue) {
        let serial=0
        page.dialogue=remapDialogue(p.dialogue,path=>add(path,'dialogue/'+stem+'-'+(++serial)),!!options.layers,!!page.panels)
      }
      if(options.clips&&p.clips){
        page.clips=p.clips.map(clip=>{
          if(clip.panelId&&!page.panels)throw Error('动画关联了画格，请同时勾选画格范围与顺序。')
          if(clip.lineId&&!page.transcript&&!page.dialogue)throw Error('动画关联了原句，请同时勾选相应的文字稿或旁读对白。')
          return remapClip(clip,asset)
        })
      }
      if(options.audio&&p.audio&&(page.transcript||page.dialogue)){
        const ids=new Set((page.transcript??page.dialogue!.lines).map(l=>l.id))
        const entries=Object.entries(p.audio).filter(([k])=>ids.has(k))
        if(entries.length)page.audio=Object.fromEntries(entries.map(([k,path])=>[k,voice(path)]))
      }
      if (allowed.get('original')?.has(pos)) page.postcard=true
      if (options.transcripts && p.text) page.text=p.text
      if (options.descriptions && p.alt) page.alt=p.alt
      for (const [code,variant] of Object.entries(p.translations||{})) {
        const choice=options.languages?.[code]
        if (!choice) continue
        const t:Translation={}
        if (choice.sceneText && variant.sceneText && page.sceneText) t.sceneText=variant.sceneText
        if (choice.text && variant.text) t.text=variant.text
        if (choice.text && variant.lines && (p.dialogue||p.transcript)) {
          if (page.dialogue||page.transcript) t.lines=variant.lines
          else if (!t.text) {
            // A selected translation can stand alone. Keep original names, IDs and dialogue private.
            t.text=(p.transcript??p.dialogue!.lines).map(line=>Object.hasOwn(variant.lines!,line.id)?variant.lines![line.id]:'').filter(Boolean).join('\n')
            if (t.text.length>8000) throw new Error('第 '+(index+1)+' 话第 '+(pos+1)+' 页的 '+code+' 逐句译文超过整页译文长度限制。请提供已确认的整页译文，或调整发布选择。')
          }
        }
        if (choice.images && variant.src) {
          t.src=add(variant.src,'translations/'+code+'/'+stem)
          if (allowed.get(code)?.has(pos)) t.postcard=true
          if (options.descriptions && variant.alt) t.alt=variant.alt
        }
        if (t.text || t.lines || t.src || t.sceneText) (page.translations??={})[code]=t
      }
      return page
    })
    chapters.push({title:options.chapterTitles?ch.title:'第 '+number+' 话',pages})
  }
  // Referenced covers must never reintroduce an omitted page or a rejected language.
  const fromPages = comic.chapters.some(ch => ch.pages.some(p => p.src === comic.cover ||
    guidedAssets(p).some(a=>a.src===comic.cover) ||
    Object.values(p.translations ?? {}).some(t => t.src === comic.cover)))
  const cover = options.cover ? (fromPages ? names.get(comic.cover) : add(comic.cover,'cover')) : undefined
  if((options.reading&&comic.reading||options.routes&&comic.routes)&&(chapters.length!==comic.chapters.length||chapters.some((c,i)=>c.pages.length!==comic.chapters[i].pages.length)))
    throw new Error('导读使用原页码。请取消导读和作者路线，或在单独的发布副本中核对所选页的位置。')
  const output=parseManifest({
    title,author,chapters,cover,language:comic.language,mode:comic.mode,direction:comic.direction,support:support.links,
    feedback:feedback.channel,
    ...(options.attribution&&readAttribution(options.attribution)),
    ...options.routes&&comic.routes&&{routes:comic.routes},
    ...options.reading&&comic.reading&&{reading:comic.reading},
    ...(format==='dual' && {lite:true}),
    ...(options.trailer && comic.trailer ? {
      description:comic.description,tags:comic.tags,trailer:comic.trailer,
    } : {description:options.intro?comic.description:'',tags:options.intro?comic.tags:[]}),
  })
  const data = serialize(output)
  if (new Blob([data]).size > MAX_MANIFEST) throw new Error('清单过大，请分卷导出。')
  const paths=imagePaths(output)
  if (paths.length!==images.size || paths.some(p=>!images.has(p))) throw new Error('清单与图片列表不一致，请重新选择。')
  const bytes = [...images.values(),...audio.values(),...media.values()].reduce((n, file) => n + file.size, 0)
  if ((format==='original' && bytes>4_200_000_000) || images.size+audio.size+media.size>=65534) throw new Error('已超出 ZIP 容量，请分卷导出。')
  return {data,images,audio,media,comic:output,format,bytes}
}

// Reuse a local worker on browsers whose canvas silently returns PNG for image/webp.
function encoder(signal:AbortSignal) {
  let worker:Worker|undefined
  async function render(canvas:HTMLCanvasElement, context:CanvasRenderingContext2D, quality:number) {
    const type=quality?'image/webp':'image/png'
    if (!worker || !quality) {
      const blob=await new Promise<Blob|null>(ok=>canvas.toBlob(ok,type,quality/100))
      signal.throwIfAborted()
      if (blob?.size && blob.type===type) return blob
      if (!quality) throw new Error()
    }
    const pixels=context.getImageData(0,0,canvas.width,canvas.height)
    const job=worker??=new Worker(new URL('./encode.worker.ts',import.meta.url),{type:'module'})
    return new Promise<Blob>((resolve,reject)=>{
      const stop=()=>{clean();reject(new Error())}
      const clean=()=>{
        job.onmessage=null
        job.onerror=null
        signal.removeEventListener('abort',stop)
      }
      job.onerror=stop
      job.onmessage=({data})=>{
        clean()
        if (!(data instanceof ArrayBuffer) || !data.byteLength) reject(new Error())
        else resolve(new Blob([data],{type}))
      }
      signal.addEventListener('abort',stop,{once:true})
      job.postMessage({pixels,quality},[pixels.data.buffer])
    })
  }
  async function encode(file:File, path:string, format:OutputFormat):Promise<{main:Blob;lite?:Blob}> {
    if (format==='original') return {main:file}
    const image=new Image()
    const canvas=document.createElement('canvas')
    const url=URL.createObjectURL(file)
    try {
      image.src=url
      await image.decode()
      signal.throwIfAborted()
      const paint=async ({width,quality}:{width:number;quality:number})=>{
        const factor=Math.min(1,width/image.naturalWidth)
        canvas.width=Math.max(1,Math.round(image.naturalWidth*factor))
        canvas.height=Math.max(1,Math.round(image.naturalHeight*factor))
        if (quality && canvas.height>16383) throw new Error()
        const context=canvas.getContext('2d')
        if (!context || !image.naturalWidth || !image.naturalHeight) throw new Error()
        context.imageSmoothingEnabled=true
        context.imageSmoothingQuality='high'
        context.drawImage(image,0,0,canvas.width,canvas.height)
        return render(canvas,context,quality)
      }
      const main=await paint(format==='png'?{width:image.naturalWidth,quality:0}:webProfile)
      signal.throwIfAborted()
      if (format!=='dual') return {main}
      const lite=await paint(liteProfile)
      return {main,lite:main.size<=lite.size && image.naturalWidth<=liteProfile.width?main:lite}
    } catch {
      signal.throwIfAborted()
      throw new Error('无法生成 '+path+' 的静态副本。请检查图片格式或尺寸，超长条漫可先拆页。未导出原文件。')
    } finally {
      canvas.width=canvas.height=0
      image.removeAttribute('src')
      URL.revokeObjectURL(url)
    }
  }
  return {encode,close:()=>worker?.terminate()}
}

// Match the exporter's dual WebP profile. Prepare a single page in memory only on request.
export async function previewLite(book:Book,page:Page,signal:AbortSignal) {
  const names=new Set([page.src,...guidedAssets(page).map(a=>a.src)])
  for (const t of Object.values(page.translations??{})) if (t.src) names.add(t.src)
  const codec=encoder(signal)
  const images=new Map<string,{url:string;bytes:number;original:number}>()
  function dispose() {
    images.forEach(asset=>URL.revokeObjectURL(asset.url))
    images.clear()
    signal.removeEventListener('abort',dispose)
  }
  signal.addEventListener('abort',dispose,{once:true})
  try {
    for (const name of names) {
      signal.throwIfAborted()
      const file=book.localFile?.(name)
      if (!file) throw new Error('本机缺少 '+name)
      const {lite}=await codec.encode(file,name,'dual')
      signal.throwIfAborted()
      images.set(name,{url:URL.createObjectURL(lite!),bytes:lite!.size,original:file.size})
    }
    return images
  } catch(e) { dispose();throw e }
  finally { codec.close() }
}

async function packer(signal:AbortSignal) {
  const {zipWriter}=await import('./zipWriter.ts')
  return zipWriter(signal)
}

// Hold back both downloads until every chosen page and translation has been encoded.
export async function createPackages(volume:Volume, signal:AbortSignal, report:(n:number)=>void) {
  const main=await packer(signal)
  const lite=volume.format==='dual'?await packer(signal):undefined
  const codec=encoder(signal)
  const table:[string,number,number][]=[]
  const originals:string[]=[]
  const seen=new Set<string>()
  let count=0
  try {
    await main.add('comic.json',new Blob([volume.data]))
    for (const path of imagePaths(volume.comic)) {
      signal.throwIfAborted()
      const result=await codec.encode(volume.images.get(path)!,path,volume.format)
      await main.add(path,result.main)
      if (lite && result.lite) {
        const id=(await digest(await result.lite.arrayBuffer())).slice(0,32)
        originals.push((await digest(await result.main.arrayBuffer())).slice(0,32))
        table.push([id,result.main.size,result.lite.size])
        if (!seen.has(id)) await lite.add(assetName(id),result.lite)
        seen.add(id)
      }
      report(++count)
    }
    for(const [path,file] of volume.media){
      signal.throwIfAborted()
      const problem=mediaProblem(path,file.size,new Uint8Array(await file.slice(0,VTT.test(path)?MAX_VTT:128).arrayBuffer()))
      if(problem)throw Error(path+' · '+problem.message)
      await main.add(path,file)
      report(++count)
    }
    for (const [path,file] of volume.audio) {
      signal.throwIfAborted()
      const problem=audioProblem(path,file.size,new Uint8Array(await file.slice(0,80).arrayBuffer()))
      if(problem)throw Error(path+' · '+problem.message)
      await main.add(path,file)
      report(++count)
    }
    if (lite) {
      const index={version:1,source:await digest(identity(volume.comic)),images:table,originals}
      await parseLite(index,volume.comic,name=>name)
      const file=new Blob([JSON.stringify(index)+'\n'])
      if (file.size>MAX_MANIFEST) throw new Error('省流版图片索引过大，请分卷导出。')
      await lite.add('lite.json',file)
    }
    return {main:await main.finish(),lite:await lite?.finish()}
  } catch(e) {
    main.stop()
    lite?.stop()
    throw e
  } finally {
    codec.close()
  }
}

export async function createArchive(volume: Volume, signal: AbortSignal, report: (n:number) => void) {
  return (await createPackages(volume,signal,report)).main
}

// Export the approved volume, never the import directory. Keep clean art,
// support links, work files and non-selected translations out of the archive.
export async function createCbz(volume:Volume,language:string,signal:AbortSignal,report:(n:number)=>void){
  const {comic,images}=volume
  if(comic.trailer)throw Error('漫画预告需保留宣传声明，请使用星页发布包。')
  const {comicMetadata,comicWords,portableFrames}=await import('./portable.ts')
  const zip=await packer(signal),codec=encoder(signal)
  const pages:{name:string;chapter?:string;frames:string}[]=[]
  const text:string[]=[]
  async function add(path:string,n:number,frames?:Page){
    const file=images.get(path)
    if(!file)throw Error('导出范围缺少图片。')
    const name=String(n).padStart(5,'0')+path.slice(path.lastIndexOf('.'))
    const {main}=await codec.encode(file,path,volume.format==='dual'?'webp':volume.format)
    await zip.add(name,main)
    if(!frames?.panels?.length)return {name,frames:''}
    const bitmap=await createImageBitmap(main)
    try{return {name,frames:portableFrames(frames,bitmap.width,bitmap.height)}}
    finally{bitmap.close()}
  }
  try{
    const standalone=!comic.chapters.some(ch=>ch.pages.some(p=>p.src===comic.cover||
      Object.values(p.translations??{}).some(t=>t.src===comic.cover)||guidedAssets(p).some(a=>a.src===comic.cover)))
    const cover=standalone?(await add(comic.cover,0)).name:''
    for(const ch of comic.chapters)for(const [i,p] of ch.pages.entries()){
      signal.throwIfAborted()
      const path=p.translations?.[language]?.src||p.src
      const data=await add(path,pages.length+1,path===p.src?p:undefined)
      pages.push({...data,chapter:i===0?ch.title:undefined})
      const words=comicWords(p,language)
      if(words)text.push('【'+ch.title+' · '+(i+1)+'】\n'+words)
      report(pages.length)
    }
    const {info,acbf}=comicMetadata({...comic,language:language||comic.language},cover||pages[0].name,pages)
    await zip.add('ComicInfo.xml',new Blob([info]))
    await zip.add('Starpage.acbf',new Blob([acbf]))
    if(text.length)await zip.add('transcript.txt',new Blob([text.join('\n\n')]))
    return await zip.finish()
  }catch(e){zip.stop();throw e}finally{codec.close()}
}
