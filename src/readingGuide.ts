import { box, type Rect } from './guided.ts'
import { isObject, label, relative } from './manifest.ts'
import type { Chapter } from './model.ts'
import type { Part } from './novel.ts'

// One-based positions keep a publication readable outside Starpage, too.
// No scripts, fetched fragments, arbitrary URLs or unpublished attachments.
export type Anchor={ch:number; page:number; panel?:string; line?:string; p?:never}|
  {ch:number; p:number; page?:never; panel?:never; line?:never}
export type Detail={rect:Rect; title:string}
export type GuideItem={at:Anchor; title:string}&(
  {kind:'note'|'character'|'description'; text:string}|
  {kind:'behind'; text:string; to?:Anchor}|
  {kind:'echo'|'choice'; to:Anchor}|
  {kind:'companion'; to:string}|
  {kind:'detail'; steps:Detail[]}
)
export const guideNames={note:'旁注',character:'人物',description:'口述',behind:'幕后',echo:'前文呼应',choice:'选择去向',companion:'同一幕',detail:'细看原画'} as const

function check(raw:unknown,keys:string[],where:string){
  if(!isObject(raw))throw new Error(where+' 应为对象。')
  const extra=Object.keys(raw).find(k=>!keys.includes(k))
  if(extra!==undefined)throw new Error(where+' 含有未识别的字段 '+extra.slice(0,40)+'。')
  return raw
}
function positive(n:unknown,max:number,where:string){
  if(typeof n!=='number'||!Number.isSafeInteger(n)||n<1||n>max)throw new Error(where+' 请使用 1 到 '+max+' 的整数。')
  return n
}
function words(raw:unknown,key:string,max=80){
  const value=label(raw,key,max)
  if(!value)throw new Error(key+' 不能为空。')
  return value
}
function anchor(raw:unknown,chapters:Chapter[]|Part[],where:string):Anchor {
  const comic='pages' in chapters[0]
  const a=check(raw,comic?['ch','page','panel','line']:['ch','p'],where)
  const ch=positive(a.ch,chapters.length,where+'.ch')
  const part=chapters[ch-1]
  if(!('pages' in part))return {ch,p:positive(a.p,20000,where+'.p')}
  const page=positive(a.page,part.pages.length,where+'.page')
  const item=part.pages[page-1]
  if(a.panel!==undefined){
    if(a.line!==undefined)throw new Error(where+' 只需填 panel 或 line 其中一项。')
    const panel=words(a.panel,where+'.panel',48)
    if(!item.panels?.some(p=>p.id===panel))throw new Error(where+'.panel 找不到对应的画格。')
    return {ch,page,panel}
  }
  if(a.line!==undefined){
    const line=words(a.line,where+'.line',48)
    if(!(item.transcript??item.dialogue?.lines)?.some(l=>l.id===line))throw new Error(where+'.line 找不到对应的台词。')
    return {ch,page,line}
  }
  return {ch,page}
}
function later(a:Anchor,b:Anchor,chapters:Chapter[]|Part[]){
  if(a.ch!==b.ch)return a.ch>b.ch
  if(a.p&&b.p)return a.p>b.p
  if(!a.page||!b.page)return false
  if(a.page!==b.page)return a.page>b.page
  const page=(chapters[a.ch-1] as Chapter).pages[a.page-1]
  if(a.panel&&b.panel)return page.panels!.findIndex(p=>p.id===a.panel)>page.panels!.findIndex(p=>p.id===b.panel)
  if(a.line&&b.line){
    const lines=page.transcript??page.dialogue!.lines
    return lines.findIndex(l=>l.id===a.line)>lines.findIndex(l=>l.id===b.line)
  }
  return false
}
function otherVersion(raw:unknown,toNovel:boolean,where:string) {
  const bad=()=>new Error(where+' 只接受星页内另一版的 ?repo=… 或 ?sample=… 定位，含 ch 和 '+(toNovel?'p':'page')+'，从 1 开始。')
  if(typeof raw!=='string'||raw.length>2000||!raw.startsWith('?')||/[#\\\s]/.test(raw))throw bad()
  const q=new URLSearchParams(raw)
  const position=toNovel?'p':'page'
  const keys=['sample','repo','ref','path','ch',position,...toNovel?['format']:[]]
  for(const [k,v] of q)if(!keys.includes(k)||q.getAll(k).length!==1||!v||/[\u0000-\u001f\u007f\ufffd]/.test(v))throw bad()
  if(q.has('sample')===q.has('repo'))throw bad()
  if(q.has('sample')){
    if(!/^[\w-]{1,80}$/.test(q.get('sample')!)||q.has('ref')||q.has('path'))throw bad()
  }else{
    const repo=q.get('repo')!
    if(!/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?\/[\w.-]{1,100}$/i.test(repo)||/\/\.{1,2}$/.test(repo))throw bad()
    if(q.has('ref')){
      const ref=q.get('ref')!
      if(ref.length>255||/[\s\\~^:?*\[#%]|\.{2}|@\{/.test(ref)||ref.split('/').some(s=>!s||s.startsWith('.')||s.endsWith('.')||s.endsWith('.lock')))throw bad()
    }
    if(q.has('path')){
      const path=relative(q.get('path'),where+'.path')
      if(!toNovel&&/(^|\/)novel\.json$|\.(txt|md|markdown)$/i.test(path))throw bad()
    }
    if(toNovel&&!q.has('format'))q.set('format','novel')
  }
  if(q.has('format')&&q.get('format')!=='novel')throw bad()
  for(const key of ['ch',position])if(!/^[1-9][0-9]{0,4}$/.test(q.get(key)||'')||Number(q.get(key))>20000)throw bad()
  return '?'+q.toString().replaceAll('%2F','/')
}

function parseItem(raw:unknown,where:string,chapters:Chapter[]|Part[]):GuideItem {
  if(!isObject(raw))throw new Error(where+' 应为对象。')
  const {kind}=raw
  const at=anchor(raw.at,chapters,where+'.at')
  const title=kind==='description'&&raw.title===undefined?'口述':words(raw.title,where+'.title')
  const keys=(...extra:string[])=>check(raw,['kind','at','title',...extra],where)
  switch(kind){
    case 'note':
    case 'character':
    case 'description':
      keys('text')
      if(kind==='description'&&!at.page)throw new Error(where+' 只在漫画中填写口述。')
      return {kind,at,title,text:words(raw.text,where+'.text',2000)}
    case 'behind':
      keys('text','to')
      return {kind,at,title,text:words(raw.text,where+'.text',2000),...raw.to!==undefined&&{to:anchor(raw.to,chapters,where+'.to')}}
    case 'echo':
    case 'choice':{
      keys('to')
      const to=anchor(raw.to,chapters,where+'.to')
      if(kind==='echo'&&!later(at,to,chapters))throw new Error(where+' 呼应只能回到更早的章节、页、段或同级格句。')
      if(kind==='choice'&&JSON.stringify(at)===JSON.stringify(to))throw new Error(where+' 分支不能指向自身。')
      return {kind,at,title,to}
    }
    case 'companion':
      keys('to')
      return {kind,at,title,to:otherVersion(raw.to,!!at.page,where+'.to')}
    case 'detail':{
      keys('steps')
      if(!at.page||at.line||at.panel||!Array.isArray(raw.steps)||!raw.steps.length||raw.steps.length>16)
        throw new Error(where+' 细看原画请定位到整页，steps 含 1 到 16 个局部。')
      const steps=raw.steps.map((r,i)=>{
        const key=where+'.steps['+i+']'
        const v=check(r,['rect','title'],key)
        return {rect:box(v.rect,key+'.rect'),title:v.title===undefined?'':words(v.title,key+'.title')}
      })
      return {kind,at,title,steps}
    }
    default:throw new Error(where+'.kind 请选择 '+Object.keys(guideNames).join('、')+'。')
  }
}
export function guideFields(value:unknown,chapters:Chapter[]|Part[],lenient=false):{reading?:GuideItem[]} {
  if(value===undefined)return {}
  if(!Array.isArray(value)||!value.length||value.length>2000) {
    if(lenient)return {}
    throw new Error('reading 选填，使用时需含 1 到 2000 项。')
  }
  const reading:GuideItem[]=[]
  const seen=new Set<string>()
  for(const [i,v] of value.entries())try {
    const item=parseItem(v,'reading['+i+']',chapters)
    const key=item.kind==='choice'?JSON.stringify([item.at,item.title]):JSON.stringify(item)
    if(seen.has(key))throw new Error('reading['+i+'] 重复条目或同名选项。')
    seen.add(key)
    reading.push(item)
  }catch(e){if(!lenient)throw e}
  return reading.length?{reading}:{}
}
export function destinations(item:GuideItem){
  return 'to' in item&&item.to&&typeof item.to!=='string'?[item.at,item.to]:[item.at]
}
export type AuthorRoute={id:string; title:string; description?:string; revealAt?:Anchor; stops:{at:Anchor;title?:string}[]}
export function routeFields(raw:unknown,chapters:Chapter[],reading=false):{routes?:AuthorRoute[]} {
  if(raw===undefined)return {}
  if(!Array.isArray(raw)||!raw.length||raw.length>128){
    if(reading)return {}
    throw Error('routes 应为 1 至 128 条作者选读路线。')
  }
  const used=new Set<string>(),routes:AuthorRoute[]=[]
  for(const [i,v] of raw.entries())try{
    const field='routes['+i+']'
    const item=check(v,['id','title','description','revealAt','stops'],field)
    const id=words(item.id,field+'.id',48)
    if(!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(id)||used.has(id))throw Error(field+'.id 请使用不重复的字母、数字、短横线或下划线编号。')
    if(!Array.isArray(item.stops)||item.stops.length<2||item.stops.length>64)throw Error(field+'.stops 请提供 2 至 64 个位置。')
    const stops=item.stops.map((row,i)=>{
      const key=field+'.stops['+i+']'
      const s=check(row,['at','title'],key)
      return {at:anchor(s.at,chapters,key+'.at'),...s.title!==undefined&&{title:words(s.title,key+'.title')}}
    })
    routes.push({id,title:words(item.title,field+'.title'),stops,
      ...item.description!==undefined&&{description:words(item.description,field+'.description',1000)},
      ...item.revealAt!==undefined&&{revealAt:anchor(item.revealAt,chapters,field+'.revealAt')}})
    used.add(id)
  }catch(e){if(!reading)throw e}
  return routes.length?{routes}:{}
}
