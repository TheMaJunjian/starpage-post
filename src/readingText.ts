import { focusOf, linkedSteps, panelFocus, sceneRegions } from './guided.ts'
import type { Book, Page } from './model.ts'
import { blocksOf, type NovelBook } from './novel.ts'
import type { GuideItem } from './readingGuide.ts'
import { hasRead, type Notebook, type Spot } from './notebook.ts'

export type Passage={at:Spot; text:string; original?:string; speaker?:string; language?:string; kind?:'画面'|'画内字'|'动作'|'台词'|'旁白'|'正文'}
const whole=(chapter:number,page:number,language=''):Spot=>({chapter,page,focus:'page',language})
const plain=(text:string)=>text.replace(/\*\*([^*\n]+)\*\*/g,'$1')
export function quote(text:string,q='',max=86) {
  const i=Math.max(0,text.toLocaleLowerCase().indexOf(q.toLocaleLowerCase())-22)
  return (i?'…':'')+text.slice(i,i+max)+(text.length>i+max?'…':'')
}
function pageLines(p:Page,at:Spot,lang:string,onlyHere=false,actions:GuideItem[]=[],index=false):Passage[]{
  const t=p.translations?.[lang]
  const rows:Passage[]=[]
  const f=onlyHere?focusOf(p,at):'page'
  const full=f==='page'
  const base=whole(at.chapter,at.page,lang)
  const push=(text:string|undefined,kind:Passage['kind'],spot=base,speaker?:string,original?:string)=>{
    if(text?.trim())rows.push({at:spot,kind,text:text.trim(),language:lang,speaker,...lang&&original&&{original}})
  }
  const linked=linkedSteps(p)
  const describe=(where:Spot,panel?:string,line?:string)=>{
    if(lang||at.phase&&!full)return
    for(const a of actions)if(a.kind==='description'&&a.at.panel===panel&&a.at.line===line)push(a.text,'动作',where)
  }
  if(full){
    push(lang?t?.alt:p.alt,'画面',base,undefined,p.alt)
    describe(base)
  }
  const lines=p.dialogue?.lines
  const texts=lang?t?.text:p.text
  const say=(l:NonNullable<Page['dialogue']>['lines'][number])=>{
    if(!full&&(at.phase||(panelFocus(f)?!at.cue||l.panelId!==at.cue:l.id!==at.cue)))return
    const s:Spot={...base,focus:linked?'linked':'dialogue',cue:l.id}
    describe(s,undefined,l.id)
    push(lang?t?.lines?.[l.id]:l.text,l.speaker?'台词':'旁白',s,l.speaker,l.text)
  }
  if(p.panels)for(const panel of p.panels){
    if(full||panelFocus(f)&&at.cue===panel.id||f==='linked'&&at.cue==='~'+panel.id)
      describe({...base,focus:'panels',cue:panel.id},panel.id)
    if(linked)for(const l of lines??[])if(l.panelId===panel.id)say(l)
  }
  if(!linked)for(const l of lines??[])say(l)
  if(full&&texts&&(index||!lines||lang&&!t?.lines)){
    const used=new Set(rows.map(row=>row.text))
    for(const row of texts.split('\n'))if(!index||!used.has(row.trim()))push(row,'正文')
  }
  if(full||(panelFocus(f)&&at.cue)){
    for(const r of (full?p.sceneText:sceneRegions(p,at))??[]){
      const s=lang?t?.sceneText?.[r.id]:r.text
      if(s&&!rows.some(l=>l.text===s))push(s,'画内字',full?base:{...at,language:lang},undefined,r.text)
    }
  }
  return rows
}
export function comicPassages(book:Book,s:Spot,lang:string,all:boolean) {
  const page=book.comic.chapters[s.chapter].pages[s.page]
  return pageLines(page,s,lang,!all,book.comic.reading?.filter(it=>it.kind==='description'&&it.at.ch===s.chapter+1&&it.at.page===s.page+1))
}
export function comicSummary(book:Book,s:Spot) {
  const rows=comicPassages(book,s,s.language||'',false)
  const row=rows.find(x=>x.kind==='台词')||rows[0]
  return row?quote((row.speaker?row.speaker+'　':'')+row.text,'',58):''
}
export function comicIndex(book:Book,notes:Notebook,all:boolean,query:string,people=false) {
  const results:Passage[]=[]
  const names=new Map<string,Passage[]>()
  const missing:Spot[]=[]
  const q=query.toLocaleLowerCase()
  const descriptions=new Map<string,GuideItem[]>()
  for(const it of book.comic.reading??[])if(it.kind==='description'){
    const key=(it.at.ch-1)+'/'+(it.at.page!-1)
    const list=descriptions.get(key)??[]
    list.push(it)
    descriptions.set(key,list)
  }
  let total=0,withText=0,truncated=false
  for(const [chapter,ch] of book.comic.chapters.entries())for(const [page,p] of ch.pages.entries()){
    total++
    const actions=descriptions.get(chapter+'/'+page)
    if(actions||p.dialogue||p.text||p.alt||p.sceneText||Object.values(p.translations??{}).some(t=>t.lines||t.text||t.alt||t.sceneText))withText++
    else if(missing.length<100)missing.push(whole(chapter,page))
    if(!people&&!query)continue
    if(people&&!p.dialogue)continue
    const languages=people?['']:['',...Object.keys(p.translations??{})]
    for(const lang of languages)for(const row of pageLines(p,whole(chapter,page),lang,false,actions,true)){
      if(!all&&!hasRead(notes,book,row.at))continue
      if(people){
        if(row.speaker){
          const group=names.get(row.speaker)??[]
          if(group.length>=150)group.shift()
          group.push(row)
          names.set(row.speaker,group)
        }
      }else if(((row.speaker||'')+' '+row.text).toLocaleLowerCase().includes(q)){
        if(results.length<120)results.push(row)
        else truncated=true
      }
    }
  }
  return {results,total,withText,missing,names,truncated}
}
export async function storyText(book:NovelBook,c:number,language:string,signal:AbortSignal) {
  const ch=book.novel.chapters[c],t=ch.translations?.[language]
  const file=t?.src||ch.src
  const text=await book.loadText(file,signal)
  return blocksOf(text,file,t?.title||ch.title).map(b=>/\.txt$/i.test(file)?b.text:plain(b.text))
}
export async function searchStory(book:NovelBook,notes:Notebook,query:string,language:string,all:boolean,signal:AbortSignal,
  report:(n:number,total:number)=>void) {
  const q=query.toLocaleLowerCase(), results:Passage[]=[]
  let failed=0,checked=0,truncated=false
  const chapters=book.novel.chapters
  const seen=new Set(Object.keys(notes.seen).map(k=>Number(k.split('.')[0])))
  const selected=chapters.map((_,i)=>i).filter(i=>all||seen.has(i))
  for(const c of selected){
    signal.throwIfAborted()
    report(checked+failed+1,selected.length)
    const lang=chapters[c].translations?.[language]?language:''
    let text:string[]
    try{ text=await storyText(book,c,lang,signal) }
    catch{ signal.throwIfAborted();failed++;continue }
    checked++
    for(const [paragraph,line] of text.entries()){
      const at:Spot={chapter:c,page:0,paragraph,language:lang}
      if(!all&&!hasRead(notes,book,at))continue
      if(line.toLocaleLowerCase().includes(q)){
        if(results.length>=120){truncated=true;break}
        results.push({at,text:line,language:lang})
      }
    }
    if(truncated)break
  }
  return {results,checked,failed,truncated}
}
