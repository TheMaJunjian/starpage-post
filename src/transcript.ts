import { box, distinct, id, items, row } from './guideFields.ts'
import { isObject, label } from './manifest.ts'
import { containsPoint, readShape } from './panelShape.ts'
import type { ArtPanel, SceneText } from './guided.ts'
import type { Page } from './model.ts'

// A timeline describes what is already printed. It can never instantiate a
// synthetic bubble, load a different picture, or enable an unlettered view.
export type Region=Omit<ArtPanel,'id'>
export type TranscriptItem={
  id:string; kind:'speech'|'narration'|'action'|'scene'|'pause'
  text?:string; speaker?:string; panelId?:string; regions?:Region[]; sceneId?:string; ms?:number
}
export const kindLabel={speech:'台词',narration:'旁白',action:'动作',scene:'画内字',pause:'停顿'} as const
export const dots=(text:string)=>/^[…。．.⋯\s]+$/u.test(text)&&/[…⋯]|[.。．]{2}/u.test(text)
export function readRegions(input:unknown,where:string) {
  return items<Region>(input,where,16,(value,key)=>{
    const r=row(value,['rect','outline','holes'],key)
    const rect=box(r.rect,key+'.rect')
    return {rect,...readShape(r,rect,key)}
  })
}
type Assets=Pick<Page,'panels'|'sceneText'>
export function readTranscript(raw:unknown,where:string,page:Assets) {
  const names=new Set<string>(),scenes=new Set<string>()
  return items<TranscriptItem>(raw,where,512,(value,key)=>{
    if(!isObject(value))throw Error(key+' 需要一条文字稿。')
    const kind=value.kind===undefined?(value.speaker===undefined?'narration':'speech'):value.kind
    if(kind!=='speech'&&kind!=='narration'&&kind!=='action'&&kind!=='scene'&&kind!=='pause')
      throw Error(key+'.kind 请选择 speech、narration、action、scene 或 pause。')
    const fields=kind==='scene'?['sceneId']:kind==='pause'?['ms']:['text','regions',...kind==='speech'?['speaker']:[]]
    row(value,['id','kind','panelId',...fields],key)
    const line:TranscriptItem={id:distinct(value.id,key,names),kind}
    if(value.panelId!==undefined){
      line.panelId=id(value.panelId,key+'.panelId')
      if(!page.panels?.some(p=>p.id===line.panelId))throw Error(key+'.panelId 请引用同一页已有画格。')
    }
    if(kind==='scene'){
      line.sceneId=id(value.sceneId,key+'.sceneId')
      if(!page.sceneText?.some(r=>r.id===line.sceneId))throw Error(key+'.sceneId 请引用本页的 sceneText。')
      if(scenes.has(line.sceneId))throw Error(key+' 同一处画内文字只需引用一次。')
      scenes.add(line.sceneId)
    }else if(kind==='pause'){
      if(value.ms!==undefined){
        if(typeof value.ms!=='number'||!Number.isInteger(value.ms)||value.ms<100||value.ms>10000)
          throw Error(key+'.ms 停顿须为 100 到 10000 毫秒的整数。')
        line.ms=value.ms
      }
    }else{
      line.text=label(value.text,key+'.text',2000)
      if(!line.text)throw Error(key+'.text 请填写已有文字。')
      if(value.speaker!==undefined){
        line.speaker=label(value.speaker,key+'.speaker',48)
        if(!line.speaker)throw Error(key+'.speaker 只填已确认的署名，未署名请省略。')
      }
      if(value.regions!==undefined)line.regions=readRegions(value.regions,key+'.regions')
    }
    return line
  })
}

export function transcriptTranslations(raw:unknown,where:string,script:TranscriptItem[]) {
  if(raw===undefined)return
  if(!isObject(raw)||!Object.keys(raw).length)throw Error(where+'.lines 请按文字稿编号填写译文。')
  const available=new Set(script.filter(item=>item.text).map(item=>item.id))
  const result:Record<string,string>={}
  for(const [key,value] of Object.entries(raw)){
    const text=label(value,where+'.lines.'+key,2000)
    if(!available.has(key)||!text)throw Error(where+'.lines.'+key+' 需要文字稿中的可译条目。画内文字请使用 sceneText。')
    result[key]=text
  }
  return result
}

// A sign touching multiple panels cannot be assigned by a guessed reading order.
export function scenePanel(page:Pick<Page,'panels'|'sceneText'|'transcript'>,region:SceneText){
  const explicit=page.transcript?.find(s=>s.sceneId===region.id)?.panelId
  if(explicit)return explicit
  const [x,y,w,h]=region.rect
  const owners=page.panels?.filter(p=>containsPoint(p,[x+w/2,y+h/2])&&x+w/2<p.rect[0]+p.rect[2]&&y+h/2<p.rect[1]+p.rect[3])
  return owners?.length===1?owners[0].id:undefined
}

export function itemText(page:Page,line:TranscriptItem,language=''){
  const t=language?page.translations?.[language]:undefined
  if(line.sceneId){
    const r=page.sceneText?.find(r=>r.id===line.sceneId)
    if(!language)return r?.text
    return t?.sceneText&&Object.hasOwn(t.sceneText,line.sceneId)?t.sceneText[line.sceneId]:undefined
  }
  if(!language)return line.text
  return t?.lines&&Object.hasOwn(t.lines,line.id)?t.lines[line.id]:undefined
}
export function itemRegions(page:Page,line:TranscriptItem):Region[]{
  const region=line.sceneId?page.sceneText?.find(r=>r.id===line.sceneId):undefined
  if(region)return [region]
  if(line.regions)return line.regions
  const panel=page.panels?.find(p=>p.id===line.panelId)
  return panel?[panel]:[]
}

// The array is authoritative even if the author revisits a panel. When the
// mapping is complete and monotone, insert unmapped, silent panels in order.
export function readingSteps(page:Page):TranscriptItem[] {
  const rows=page.transcript
  if(!rows)return []
  if(!page.panels)return rows
  const mapped=rows.map(row=>{
    if(!row.sceneId||row.panelId)return row
    const r=page.sceneText?.find(r=>r.id===row.sceneId)
    return r?{...row,panelId:scenePanel(page,r)}:row
  })
  const steps:TranscriptItem[]=[]
  let n=0
  for(const panel of page.panels){
    const first=n
    while(mapped[n]?.panelId===panel.id)steps.push(mapped[n++])
    if(first===n)steps.push({id:'~'+panel.id,panelId:panel.id,kind:'pause'})
  }
  return n===mapped.length?steps:mapped
}
export function printedText(page:Page,language=''){
  return page.transcript?.flatMap(line=>{
    const text=itemText(page,line,language)
    return text?[(line.speaker?line.speaker+'　':'')+text]:[]
  }).join('\n')||''
}
