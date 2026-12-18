import { parseCut, proseText, sentences } from './audioFiles.ts'
import { artStops, focusOf, linkedSteps, type Line } from './guided.ts'
import { itemText, readingSteps, type TranscriptItem } from './transcript.ts'
import { comicSpot, fingerprint, novelSpot, readSpot, type Spot } from './notebook.ts'
import type { Book, Page } from './model.ts'
import type { Block, NovelBook, Work } from './novel.ts'

export type Anchor={at:Spot; stamp:number}
export type Piece=Anchor & {text:string; role?:string; src?:string; ms?:number; panel?:string}
export type ChapterText={blocks:Block[];markdown:boolean;chapter:number;language:string}

export function anchorId({at,stamp}:Anchor){
  return [at.chapter,at.page,at.fingerprint,at.paragraph,at.cut,at.language,at.focus,at.cue,stamp].join('/')
}

export function cutOf(text:string,start:number,end:number){
  return [start,end,fingerprint(text)].join('.')
}
export function validCut(body:string,cut?:string){
  const v=parseCut(cut)
  if(v&&v.end<=body.length&&fingerprint(body)===v.hash&&
    !/[\udc00-\udfff]/.test(body[v.start])&&!/[\udc00-\udfff]/.test(body[v.end]??''))return v
}

export function prosePiece(book:NovelBook,content:ChapterText,p:number,cut?:string):Piece|undefined{
  const row=content.blocks[p]
  if(!row?.text)return
  const {chapter,language}=content
  const body=proseText(row.text,content.markdown)
  const range=validCut(body,cut)
  if(cut&&!range)return
  const at=novelSpot(book,{chapter,paragraph:p,language,cut,offset:0})
  const audio=!language?book.novel.chapters[chapter].audio:undefined
  const i=range&&audio?sentences(body).findIndex(r=>r.start===range.start&&r.end===range.end):-1
  const key=range?p+1+'.'+(i+1):String(p+1)
  return {at,stamp:fingerprint(body),text:range?body.slice(range.start,range.end):body,src:audio?.[key]}
}

export function proseChoices(book:NovelBook,content:ChapterText,p:number,cut?:string){
  const whole=prosePiece(book,content,p)
  if(!whole)return []
  const rows=[whole]
  const selection=cut&&prosePiece(book,content,p,cut)
  if(selection)rows.push(selection)
  const audio=!content.language?book.novel.chapters[content.chapter].audio:undefined
  for(const [i,{start,end}] of sentences(whole.text).entries()){
    const value=[start,end,whole.stamp].join('.')
    if(cut!==value)rows.push({at:{...whole.at,cut:value},stamp:whole.stamp,
      text:whole.text.slice(start,end),src:audio?.[(p+1)+'.'+(i+1)]})
  }
  return rows
}

function pageItem(book:Book,where:Spot,panel?:string):Piece{
  const {chapter,page}=where
  const item=book.comic.chapters[chapter].pages[page]
  const at=comicSpot(book,{chapter,page,focus:panel?'panels':'page',cue:panel},{language:where.language||'',images:false})
  return {at,stamp:fingerprint(item.src+'|'+(panel||'')),text:'',panel}
}

function lineItem(book:Book,where:Spot,item:Page,l:Line|TranscriptItem,linked:boolean):Piece{
  const {chapter,page}=where
  const lang=where.language||''
  const original=('kind'in l?itemText(item,l):l.text)??''
  const translated=lang?('kind'in l?itemText(item,l,lang):item.translations?.[lang]?.lines?.[l.id]):undefined
  const at=comicSpot(book,{chapter,page,focus:item.transcript?'transcript':linked?'linked':'dialogue',cue:l.id},{language:lang,images:false})
  return {at,stamp:fingerprint([l.speaker,original,translated].join('\n')),text:translated||original,role:l.speaker,
    panel:l.panelId,src:item.audio&&Object.hasOwn(item.audio,l.id)?item.audio[l.id]:undefined,
    ms:'kind'in l&&l.kind==='pause'?l.ms??(l.id.startsWith('~')?1400:800):undefined}
}

// One logical id for a line whether reached via a link, dialogue or linked mode.
// A panel is distinct from its contents, even if it contains just one line.
export function comicChoices(book:Book,s:Spot){
  const page=book.comic.chapters[s.chapter].pages[s.page]
  const focus=focusOf(page,s)
  const speaking=focus==='dialogue'||focus==='linked'||focus==='transcript'
  const id=speaking?s.cue:undefined
  const linked=linkedSteps(page)
  const line=id?(page.transcript?readingSteps(page):page.dialogue?.lines)?.find(l=>l.id===id):undefined
  const panel=speaking?line?.panelId??(id?.startsWith('~')?id.slice(1):undefined):
    focus==='page'?undefined:s.cue
  const rows:Piece[]=[]
  if(line&&!s.phase&&('kind'in line?line.kind!=='pause':true))rows.push(lineItem(book,s,page,line,!!linked))
  if(panel&&page.panels?.some(p=>p.id===panel))rows.push(pageItem(book,s,panel))
  rows.push(pageItem(book,s))
  return rows
}

export function comicTrack(book:Book,s:Spot):Piece[]{
  const p=book.comic.chapters[s.chapter].pages[s.page]
  const linked=linkedSteps(p)
  const script=p.transcript?readingSteps(p):p.dialogue?.lines
  if(!script)return p.panels?.map(panel=>pageItem(book,s,panel.id))??[pageItem(book,s)]
  const lines=new Map(script.map(l=>[l.id,l]))
  const stops=s.pace&&!p.transcript?artStops(p,linked?'linked':'dialogue'):undefined
  const keys:{id:string;phase?:Spot['phase']}[]=stops?.map(v=>({id:v.cue,phase:v.phase}))??linked??script
  return keys.map(({id,phase})=>{
    const l=lines.get(id)
    if(!l){
      const panel=id.slice(1)
      return {...pageItem(book,s,panel),at:{chapter:s.chapter,page:s.page,focus:'linked',cue:id,pace:s.pace},ms:1400}
    }
    const part=lineItem(book,s,p,l,!!linked)
    if(!stops)return part
    return {...part,at:{...part.at,pace:s.pace,phase},...(phase&&{src:undefined,ms:phase==='before'?650:450})}
  })
}

export function trackIndex(sequence:Piece[],s:Spot){
  const via=s.focus==='transcript'||s.focus==='dialogue'||s.focus==='linked'
  const id=via?s.cue:s.line
  const exact=id?sequence.findIndex(x=>x.at.cue===id&&x.at.phase===s.phase):-1
  if(exact>=0)return exact
  return Math.max(0,sequence.findIndex(x=>x.panel===s.cue))
}

// Validate the work and real position before resolving any local recording.
// A mismatched revision stays disconnected. No guessed matching by quotation.
export function readAnchor(book:Work,value:unknown):Anchor|undefined{
  if(!value||typeof value!=='object'||!('stamp'in value)||!('at'in value))return
  const {stamp}=value
  if(typeof stamp!=='number'||!Number.isSafeInteger(stamp)||stamp<0||stamp>0xffffffff)return
  const at=readSpot(book,value.at)
  if(!at||!value.at||typeof value.at!=='object'||!('fingerprint'in value.at)||value.at.fingerprint!==at.fingerprint)return
  if('novel'in book){
    if(at.offset)return
    if(at.cut&&parseCut(at.cut)?.hash!==stamp)return
  }else if(!comicChoices(book,at).some(r=>anchorId(r)===anchorId({at,stamp})))return
  return {at,stamp}
}
