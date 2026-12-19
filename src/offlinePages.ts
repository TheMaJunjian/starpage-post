import { creditText } from './attribution.ts'
import { trailerLabel } from './trailer.ts'
import { blocksOf } from './novel.ts'
import { contentOf, type OfflineContent } from './offlinePlan.ts'
import type { AudioMap } from './audioFiles.ts'
import { externalVideo, type Clip } from './video.ts'
import type { Page } from './model.ts'
import { parseVtt } from './mediaChecks.ts'

// Static pages work from file://, with no web server, executable script or remote resources.
// Only machine-generated paths are used as attributes. Treat all book text as plain text.
const esc=(text:string)=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  .replaceAll('"','&quot;').replaceAll("'",'&#39;')
const doc=(title:string,body:string)=>'<!doctype html><html lang="zh-Hans"><head><meta charset="utf-8">'+
  '<meta name="viewport" content="width=device-width, initial-scale=1">'+
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src file: \'self\'; media-src file: \'self\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'+
  '<title>'+esc(title)+' · 星页邮局</title><style>'+
  ':root{color-scheme:light dark}body{max-width:46rem;margin:0 auto;padding:1.2rem 1rem 3rem;font:18px/1.86 system-ui,sans-serif;background:#faf8f3;color:#322d28;overflow-wrap:anywhere}'+
  'small,nav,summary{font-size:.9rem}a,summary{color:#82561c;text-underline-offset:.22em}nav{display:flex;gap:2rem;justify-content:center;margin:1rem 0}'+
  'h1,h2{line-height:1.4}h1{font-size:1.65rem}h2{font-size:1.3rem}img,video,audio{display:block;max-width:100%;margin:.5rem auto}video{max-height:84vh}'+
  'ol{padding-left:1.5rem}li{margin:.6rem 0}details{padding:.4rem 0}summary{cursor:pointer}figure{margin:1.4rem 0}p,blockquote{white-space:pre-wrap}'+
  '@media(prefers-color-scheme:dark){body{background:#191c27;color:#e8e7e4}a,summary{color:#efc485}}'+
  '</style></head><body><main>'+body+'</main></body></html>'
const aux=(name:string)=>name.slice('assets/'.length).split('.')[0]+'-text.html'
const chapter=(i:number)=>'ch-'+(i+1)+'.html'
const fold=(title:string,html:string)=>html?'<details><summary>'+esc(title)+'</summary>'+html+'</details>':''
const picture=(name:string,alt='')=>'<img loading="lazy" src="../'+name+'" alt="'+esc(alt)+'">'
const voices=(audio?:AudioMap)=>fold('原作配音',Object.entries(audio??{}).map(([key,name])=>
  '<small>'+esc(key)+'</small><audio controls preload="none" src="../'+name+'"></audio>').join(''))
function movie(m:Clip){
  const range=m.start||m.end?'#t='+(m.start??0)+(m.end?','+m.end:''):''
  const tracks=Object.entries(m.subtitles??{})
  const player=externalVideo(m.src)?'<p>此片源来自外站，需回到星页在线点播。</p>':
    '<video controls playsinline preload="none" src="../'+m.src+range+'">'+tracks.map(([lang,file],i)=>
      '<track kind="subtitles" srclang="'+esc(lang)+'" label="'+esc(lang)+'" src="../'+file+'"'+(i===0?' default':'')+'>').join('')+'</video>'
  return player+tracks.map(([lang,file])=>'<a href="'+aux(file)+'">查看 '+esc(lang)+' 字幕</a>　').join('')
}
function sheet(p:Page,i:number){
  const lines=p.transcript??p.dialogue?.lines??[]
  const text=lines.length?lines.map(l=>[l.speaker,l.text].filter(Boolean).join('　')).join('\n'):p.text
  const translated=Object.entries(p.translations??{}).map(([name,t])=>{
    const words=t.text||lines.map(l=>t.lines?.[l.id]).filter(Boolean).join('\n')
    return fold(name,(t.src?picture(t.src,t.alt):'')+(words?'<p>'+esc(words)+'</p>':''))
  }).join('')
  return '<figure><small>'+esc(p.title||'第 '+(i+1)+' 页')+'</small>'+picture(p.src,p.alt)+
    (text?fold('文字稿','<p>'+esc(text)+'</p>'):'')+translated+voices(p.audio)+
    (p.clips??[]).map(c=>fold(c.title||'播放动画',movie(c))).join('')+'</figure>'
}
function disclosure(content:OfflineContent){
  const t='comic'in content&&content.comic.trailer
  return t?'<p><strong>'+esc(trailerLabel(t))+'</strong></p>'+
    (t.contentNote?'<p>'+esc(t.contentNote)+'</p>':''):''
}
const back='<a href="../index.html">目录</a>'
function nav(i:number,n:number){
  return '<nav>'+(i?'<a href="'+chapter(i-1)+'">上一节</a>':'')+back+
    (i+1<n?'<a href="'+chapter(i+1)+'">下一节</a>':'')+'</nav>'
}
export function offlineIndex(content:OfflineContent,external:number,lite:boolean){
  const w=contentOf(content)
  return doc(w.title,'<small>✦ 星页邮局 · 离线阅读'+(lite?' · 省流版':'')+'</small><h1>'+esc(w.title)+'</h1>'+
    disclosure(content)+(w.author?'<p>'+esc(w.author)+'</p>':'')+
    (creditText(w)?'<p>'+esc(creditText(w))+'</p>':'')+(w.description?'<p>'+esc(w.description)+'</p>':'')+
    (external?'<p>有 '+external+' 个外站视频源需联网点播，包内不含这些视频文件。</p>':'')+
    '<ol>'+w.chapters.map((ch,i)=>'<li><a href="read/'+chapter(i)+'">'+esc(ch.title)+'</a></li>').join('')+'</ol>'+
    '<small>解压整个文件夹后阅读。也可在星页邮局通过「打开仓库」中的本地文件夹入口打开解压目录，使用完整阅读工具。请尊重作者的使用许可。</small>')
}
export function offlinePages(content:OfflineContent){
  const w=contentOf(content)
  const textAt=new Map<string,number>()
  if('novel'in content)content.novel.chapters.forEach((ch,i)=>textAt.set(ch.src,i))
  const translations=new Set('novel'in content?content.novel.chapters.flatMap(ch=>Object.values(ch.translations??{}).map(t=>t.src)):[])
  function page(i:number,body:string){
    const ch=w.chapters[i],links=nav(i,w.chapters.length)
    return {name:'read/'+chapter(i),data:doc(ch.title,links+'<small>'+esc(w.title)+'</small><h1>'+esc(ch.title)+'</h1>'+disclosure(content)+body+links)}
  }
  return {
    *chapters(){
      if('comic'in content)for(const [i,ch] of content.comic.chapters.entries())yield page(i,ch.pages.map(sheet).join(''))
      if('video'in content)for(const [i,ch] of content.video.chapters.entries())yield page(i,movie(ch))
    },
    *text(name:string,text:string){
      if(!('novel'in content))return
      const i=textAt.get(name)
      const part=i===undefined?undefined:content.novel.chapters[i]
      const html=blocksOf(text,name,part?.title).map(b=>{
        const tag=b.kind==='quote'?'blockquote':b.kind==='heading'?'h2':'p'
        return b.kind==='break'?'<hr>':'<'+tag+'>'+esc(b.text)+'</'+tag+'>'
      }).join('')
      if(part&&i!==undefined){
        const links=Object.entries(part.translations??{}).map(([lang,t])=>
          '<a href="'+aux(t.src)+'">'+esc(t.title||lang)+'</a>　').join('')
        yield page(i,links+html+voices(part.audio))
      }
      if(!part||translations.has(name))yield {name:'read/'+aux(name),data:doc(w.title,back+html+back)}
    },
    captions(name:string,text:string){
      const transcript=parseVtt(text).map(c=>'<p><small>'+c.start+' s</small>　'+esc(c.text)+'</p>').join('')
      return {name:'read/'+aux(name),data:doc('字幕',back+transcript+back)}
    }
  }
}
