import { focusOf, linkedSteps, panelFocus, type Line } from './guided.ts'
import { dots, itemText, kindLabel, readingSteps, scenePanel, type TranscriptItem } from './transcript.ts'
import type { Book, Page } from './model.ts'
import { blocksOf, type NovelBook } from './novel.ts'
import type { GuideItem } from './readingGuide.ts'
import { hasRead, type Notebook, type Spot } from './notebook.ts'

export type Passage={at:Spot; text:string; original?:string; speaker?:string; language?:string; panelId?:string; sceneId?:string; ms?:number; kind?:'停顿'|'画面'|'画内字'|'动作'|'台词'|'旁白'|'正文'}
const whole=(chapter:number,page:number,language=''):Spot=>({chapter,page,focus:'page',language})
const plain=(text:string)=>text.replace(/\*\*([^*\n]+)\*\*/g,'$1')
export function quote(text:string,q='',max=86) {
  const i=Math.max(0,text.toLocaleLowerCase().indexOf(q.toLocaleLowerCase())-22)
  return (i?'…':'')+text.slice(i,i+max)+(text.length>i+max?'…':'')
}
// The reader, search, history and author preview consume the same sequence.
// Only fallback fields are deduplicated. Two distinct lines can intentionally
// repeat even identical words from the same speaker.
export function pageLines(p:Page,at:Spot,lang:string,onlyHere=false,actions:GuideItem[]=[],index=false):Passage[]{
  const t=lang?p.translations?.[lang]:undefined
  const rows:Passage[]=[]
  const focus=onlyHere?focusOf(p,at):'page'
  const full=focus==='page'
  if(!full&&(!at.cue||at.phase))return []
  const base=whole(at.chapter,at.page,lang)
  const panelAt=(cue?:string):Spot=>cue?{...base,focus:'panels',cue}:base
  const linked=linkedSteps(p)
  const script=p.transcript?readingSteps(p):undefined
  const lines=script??p.dialogue?.lines
  const descriptions=actions.filter(a=>a.kind==='description')
  const emitted=new Set<string>()
  const normalize=(v:string)=>v.replace(/[\s:：]+/gu,'')
  const canonical=new Set<string>()
  for(const line of lines??[]){
    const txt=script?itemText(p,line as TranscriptItem,lang):lang?t?.lines?.[line.id]:line.text
    if(txt){
      canonical.add(normalize(txt))
      if(line.speaker)canonical.add(normalize(line.speaker+txt))
    }
  }
  const clean=(v:string)=>!canonical.has(normalize(v))&&!emitted.has(normalize(v))
  function add(s:Spot,kind:Passage['kind'],value?:string,info:Partial<Passage>={}){
    const text=value?.trim()
    if(!text)return
    if(!full){
      if(panelFocus(focus)){
        if(info.panelId!==at.cue)return
      }else if((s.focus!==focus&&!(s.focus==='linked'&&focus==='dialogue'))||s.cue!==at.cue){
        if(!(at.cue?.startsWith('~')&&s.focus==='panels'&&s.cue===at.cue.slice(1)))return
      }
    }
    rows.push({at:s,language:lang,kind,text,...info,...dots(text)&&{ms:info.ms??800}})
    emitted.add(normalize(text))
  }
  function describe(s:Spot,panelId?:string,line?:string){
    if(lang)return
    for(const a of descriptions){
      if(a.kind!=='description'||a.at.panel!==(line?undefined:panelId)||a.at.line!==line||!clean(a.text))continue
      add(s,'动作',a.text,{panelId})
    }
  }
  const pageText=lang?t?.text:p.text
  const alt=lang?t?.alt:p.alt
  const textRows=(pageText||'').split('\n').map(x=>x.trim()).filter(Boolean)
  const hasScript=!!(lines&&(!lang||t?.lines||script?.some(row=>row.sceneId&&itemText(p,row,lang))))
  // An explicit transcript is authoritative. Whole-page summaries stay
  // searchable, but must not preface the first line with a later reveal.
  if(full&&alt&&(!script||index)&&clean(alt)&&!textRows.includes(alt))add(base,'画面',alt,lang?{original:p.alt}:{})
  if(full&&!script)describe(base)
  const plainText=()=>{
    for(const text of textRows)if(!canonical.has(normalize(text)))add(base,'正文',text)
  }
  if(full&&!hasScript)plainText()
  const mentioned=new Set(script?.map(it=>it.sceneId))
  const signs=p.sceneText?.filter(r=>!mentioned.has(r.id)).map(r=>({r,panel:scenePanel(p,r)}))
  function signsAt(panelId?:string){
    for(const {r,panel} of signs??[]){
      if(panelId!==panel)continue
      const text=lang?(t?.sceneText&&Object.hasOwn(t.sceneText,r.id)?t.sceneText[r.id]:undefined):r.text
      if(text&&clean(text))add(panelAt(panel),'画内字',text,{panelId:panel,sceneId:r.id,...lang&&{original:r.text}})
    }
  }
  const say=(l:Line|TranscriptItem)=>{
    const record='kind'in l
    const panelId=l.panelId
    const s:Spot={...base,focus:record?'transcript':linked?'linked':'dialogue',cue:l.id}
    describe(s,panelId,l.id)
    if(record){
      if(l.kind==='pause'){
        if(!index&&(!lang||!!t?.lines||!!t?.sceneText)&&(!l.id.startsWith('~')||!rows.some(r=>r.panelId===panelId)))
          add(s,'停顿','…',{panelId,ms:l.ms??850})
        return
      }
      const original=itemText(p,l)
      const text=itemText(p,l,lang)
      add(s,kindLabel[l.kind],text,{panelId,speaker:l.speaker,sceneId:l.sceneId,...lang&&{original}})
    }else add(s,l.speaker?'台词':'旁白',lang?t?.lines?.[l.id]:l.text,
      {speaker:l.speaker,panelId,...lang&&{original:l.text}})
  }
  const described=new Set<string>()
  // Legacy page-level text comes first. There is no evidence for interleaving
  // it with panel actions. Numbered lines, in contrast, give us real anchors.
  if(!!linked&&!script||script&&p.panels&&script.every((l,i)=>l.panelId&&
    (!i||p.panels!.findIndex(p=>p.id===l.panelId)>=p.panels!.findIndex(p=>p.id===script[i-1].panelId)))){
    for(const {id} of p.panels!){
      describe(panelAt(id),id)
      for(const l of lines!)if(l.panelId===id)say(l)
      signsAt(id)
    }
  }else{
    for(const l of lines??[]){
      if(l.panelId&&!described.has(l.panelId)){
        described.add(l.panelId)
        describe(panelAt(l.panelId),l.panelId)
      }
      say(l)
    }
    for(const {id} of p.panels??[]){
      if(!described.has(id))describe(panelAt(id),id)
      signsAt(id)
    }
  }
  signsAt()
  if(full&&script)describe(base)
  if(full&&index&&hasScript)for(const text of textRows)if(clean(text))add(base,'正文',text)
  return rows
}
export function comicPassages(book:Pick<Book,'comic'>,s:Spot,lang:string,all:boolean) {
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
  let total=0,withText=0
  for(const [chapter,ch] of book.comic.chapters.entries())for(const [page,p] of ch.pages.entries()){
    total++
    const actions=descriptions.get(chapter+'/'+page)
    if(actions||p.transcript||p.dialogue||p.text||p.alt||p.sceneText||Object.values(p.translations??{}).some(t=>t.lines||t.text||t.alt||t.sceneText))withText++
    else if(missing.length<100)missing.push(whole(chapter,page))
    if(!people&&!query)continue
    if(people&&!p.transcript&&!p.dialogue)continue
    const languages=people?['']:['',...Object.keys(p.translations??{})]
    for(const lang of languages)for(const row of pageLines(p,whole(chapter,page),lang,false,actions,true)){
      if(!all&&!hasRead(notes,book,row.at))continue
      if(people){
        if(row.speaker){
          const group=names.get(row.speaker)??[]
          group.push(row)
          names.set(row.speaker,group)
        }
      }else if(((row.speaker||'')+' '+row.text).toLocaleLowerCase().includes(q)){
        results.push(row)
      }
    }
  }
  return {results,total,withText,missing,names,truncated:false}
}
export async function storyText(book:NovelBook,c:number,language:string,signal:AbortSignal) {
  const ch=book.novel.chapters[c],t=ch.translations?.[language]
  const file=t?.src||ch.src
  const text=await book.loadText(file,signal)
  return blocksOf(text,file,t?.title||ch.title).map(b=>/\.txt$/i.test(file)?b.text:plain(b.text))
}
export async function searchStory(book:NovelBook,notes:Notebook,query:string,language:string,all:boolean,signal:AbortSignal,
  report:(n:number,total:number)=>void,chapter?:number) {
  const q=query.toLocaleLowerCase(), results:Passage[]=[]
  let failed=0,checked=0
  const chapters=book.novel.chapters
  const seen=new Set(Object.keys(notes.seen).map(k=>Number(k.split('.')[0])))
  const selected=chapters.map((_,i)=>i).filter(i=>(chapter===undefined||chapter===i)&&(all||seen.has(i)))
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
        // Keep a small excerpt, never the full chapter, for paginated results.
        results.push({at,text:quote(line,query,145),language:lang})
      }
    }
  }
  return {results,checked,failed,truncated:false}
}
