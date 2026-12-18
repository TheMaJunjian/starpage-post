import type { Comic } from './model.ts'
import type { Novel } from './novel.ts'
import { shaped } from './panelShape.ts'
import { guideNames, type GuideItem } from './readingGuide.ts'

export function guideSummary(items:GuideItem[]) {
  const kinds:Partial<Record<GuideItem['kind'],number>>={}
  for(const it of items)kinds[it.kind]=(kinds[it.kind]||0)+1
  return kinds
}

// Used only on explicit request, locally. The plan does not contain excerpts,
// character names, annotations, URLs, assets or instructions from a work.
export function readingPlan(work:Comic|Novel,counts?:Map<string,number>) {
  const guide=work.reading??[]
  const choices=guide.flatMap(item=>item.kind==='choice'?[{at:item.at,to:item.to}]:[])
  const base={
    version:1,optional:true,positionBase:1,guide:guideSummary(guide),
    availableKinds:Object.keys(guideNames),
    choices,
    review:guide.map((item,i)=>({index:i,kind:item.kind,at:item.at})),
  }
  if(!('direction'in work))return {...base,kind:'novel',
    availableKinds:base.availableKinds.filter(k=>k!=='detail'&&k!=='description'),
    chapters:work.chapters.map((part,i)=>({
      ch:i+1,paragraphs:counts?.get(part.src),translations:Object.keys(part.translations??{})
    }))}
  const summary={pages:0,text:0,dialogue:0,speakers:0,alt:0,sceneText:0,panels:0,outlines:0,translations:0}
  const pages=work.chapters.flatMap((ch,i)=>ch.pages.map((page,j)=>{
    summary.pages++
    const {dialogue,sceneText,panels}=page
    const speakers=dialogue?.lines.filter(l=>l.speaker).length||0
    const translations=Object.keys(page.translations??{})
    if(page.text)summary.text++
    if(dialogue)summary.dialogue++
    if(speakers)summary.speakers++
    if(page.alt)summary.alt++
    if(sceneText)summary.sceneText++
    if(panels)summary.panels++
    if(panels?.some(shaped))summary.outlines++
    if(translations.length)summary.translations++
    return {ch:i+1,page:j+1,text:!!page.text,alt:!!page.alt,translations,
      panels:panels?.map(p=>p.id),lines:dialogue?.lines.map(l=>l.id),speakers,sceneText:sceneText?.map(s=>s.id)}
  }))
  return {...base,kind:work.trailer?'preview':'comic',pages,summary}
}
