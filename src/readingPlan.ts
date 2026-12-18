import { audioFiles } from './audioFiles.ts'
import type { Comic } from './model.ts'
import type { Novel } from './novel.ts'
import { shaped } from './panelShape.ts'
import { dots } from './transcript.ts'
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
  const files=audioFiles(work)
  const countsByPart=work.chapters.flatMap<{ch:number;page?:number;clips:number}>((ch,i)=>'pages'in ch?
    ch.pages.map((p,j)=>({ch:i+1,page:j+1,clips:Object.keys(p.audio??{}).length})):
    [{ch:i+1,page:undefined,clips:Object.keys(ch.audio??{}).length}]).filter(part=>part.clips>0)
  const base={
    ...(files.length&&{dubbing:{files:files.length,clips:countsByPart.reduce((n,r)=>n+r.clips,0),locations:countsByPart}}),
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
  const summary={pages:0,text:0,dialogue:0,transcript:0,speakers:0,alt:0,sceneText:0,panels:0,outlines:0,translations:0,
    searchable:0,wholePageOnly:0,highlight:0,localized:0,cleanSources:0,layers:0,roleVoices:0}
  const roles=new Set<string>()
  const totals={dialogueLines:0,narration:0,signedLines:0,linkedLines:0,panels:0,silentPanels:0,unassignedPanels:0,sceneRegions:0,
    textRegions:0,actions:0,pauses:0,translatable:0,authorRoutes:work.routes?.length??0,routeStops:work.routes?.reduce((n,r)=>n+r.stops.length,0)??0}
  const languages=new Map<string,{lines:number;scenes:number;pages:number}>()
  const checks:{ch:number;page:number;reason:string}[]=[]
  const descriptions=new Map<string,GuideItem[]>()
  for(const it of guide)if(it.kind==='description'){
    const key=it.at.ch+'/'+it.at.page
    const list=descriptions.get(key)??[]
    list.push(it)
    descriptions.set(key,list)
    totals.actions++
  }
  const pages=work.chapters.flatMap((ch,i)=>ch.pages.map((page,j)=>{
    summary.pages++
    const at={ch:i+1,page:j+1}
    const inspect=(reason:string)=>checks.push({...at,reason})
    const {dialogue,sceneText,panels,transcript}=page
    const lines=dialogue?.lines??transcript?.filter(t=>t.kind==='speech')??[]
    const speakers=lines.filter(l=>l.speaker).length
    const linked=lines.filter(l=>l.panelId).length
    const actions=descriptions.get(at.ch+'/'+at.page)??[]
    const translations=Object.keys(page.translations??{})
    const boxes=transcript?.reduce((n,s)=>n+(s.regions?.length??0),0)??0
    const spoken=transcript?.filter(t=>t.kind==='speech'||t.kind==='narration')??lines
    const assigned=new Set(spoken.map(l=>l.panelId))
    const noLines=panels?.filter(p=>!assigned.has(p.id)).map(p=>p.id)??[]
    const missing:string[]=[]
    if(page.text)summary.text++
    if(dialogue)summary.dialogue++
    if(transcript)summary.transcript++
    if(speakers)summary.speakers++
    const voiced=lines.filter(l=>l.speaker&&l.text&&!dots(l.text))
    if(voiced.length)summary.roleVoices++
    for(const l of voiced)roles.add(l.speaker!)
    if(page.alt)summary.alt++
    if(sceneText)summary.sceneText++
    if(panels)summary.panels++
    if(panels?.some(shaped))summary.outlines++
    if(translations.length)summary.translations++
    if(dialogue?.cleanSrc)summary.cleanSources++
    if(dialogue?.layers)summary.layers++
    if(boxes)summary.highlight++
    if(linked)summary.localized++
    const readable=page.text||page.alt||lines.length||sceneText||actions.length||transcript?.some(s=>s.text)||
      Object.values(page.translations??{}).some(t=>t.text||t.lines||t.alt||t.sceneText)
    if(readable)summary.searchable++
    else missing.push('text')
    if(!panels)missing.push('panels')
    if(!transcript&&!dialogue)missing.push('structuredLines')
    if(lines.some(l=>!l.speaker&&(!('kind'in l)||l.kind==='speech')))missing.push('confirmedSpeakers')
    if(linked<lines.length)missing.push('linePanelIds')
    if(transcript?.some(t=>t.kind==='speech'&&!t.regions))missing.push('speechRegions')
    if(page.text&&!transcript&&!dialogue)summary.wholePageOnly++
    if(dialogue)inspect(dialogue.cleanSrc&&dialogue.cleanSrc!==page.src?'verifyCleanArt':'possibleDuplicateBubbles')
    if(page.text&&!transcript&&!dialogue&&(actions.some(a=>a.at.panel)||sceneText))inspect('unplacedPageText')
    if(panels&&lines.length&&linked<lines.length)inspect('partialPanelLinks')
    if(panels&&transcript?.some(t=>!t.panelId&&t.kind!=='speech'&&t.kind!=='scene'))inspect('unplacedSteps')
    const order=(transcript??lines).flatMap(l=>l.panelId?[panels?.findIndex(p=>p.id===l.panelId)??-1]:[])
    if(order.some((v,n)=>n&&v<order[n-1]))inspect('verifyPanelOrder')
    if(sceneText&&transcript&&sceneText.some(s=>!transcript.some(t=>t.sceneId===s.id)))inspect('unplacedSceneText')
    if(transcript&&actions.length)inspect('additionalDescriptions')
    if((dialogue||transcript)&&page.text)inspect('parallelPageText')
    totals.panels+=panels?.length??0
    // We can only count silence in the supplied sequence. No OCR or pixel guesses.
    if((transcript||dialogue)&&spoken.every(t=>t.panelId))totals.silentPanels+=noLines.length
    else totals.unassignedPanels+=noLines.length
    totals.narration+=transcript?.filter(t=>t.kind==='narration').length??0
    totals.dialogueLines+=lines.length
    totals.signedLines+=speakers
    totals.linkedLines+=linked
    totals.translatable+=transcript?.filter(t=>t.text).length??lines.length
    totals.sceneRegions+=sceneText?.length??0
    totals.textRegions+=boxes
    totals.actions+=transcript?.filter(t=>t.kind==='action').length??0
    totals.pauses+=transcript?.filter(t=>t.kind==='pause').length??0
    for(const [code,t] of Object.entries(page.translations??{})){
      const stat=languages.get(code)??{pages:0,lines:0,scenes:0}
      stat.pages++;stat.lines+=Object.keys(t.lines??{}).length;stat.scenes+=Object.keys(t.sceneText??{}).length
      languages.set(code,stat)
    }
    return {...at,text:!!page.text,alt:!!page.alt,translations,panels:panels?.map(p=>p.id),
      lines:lines.length?lines.map(l=>l.id):undefined,speakers,linked,textRegions:boxes,sceneText:sceneText?.map(s=>s.id),
      source:transcript?'transcript':dialogue?'dialogue':page.text?'pageText':'other',imageText:'unverified',optionalInputs:missing,
      withoutLinkedLines:noLines.length?noLines:undefined,
      sequence:transcript?.map(t=>({id:t.id,kind:t.kind,panel:t.panelId,sceneId:t.sceneId,regions:t.regions?.length,ms:t.ms}))}
  }))
  const ratio=(count:number,total:number)=>({count,total,percent:total?Math.round(count*10000/total)/100:null})
  const coverage={
    speaker:ratio(totals.signedLines,totals.dialogueLines),panelLink:ratio(totals.linkedLines,totals.dialogueLines),
    translations:[...languages].map(([code,n])=>({code,pages:ratio(n.pages,summary.pages),
      lines:ratio(n.lines,totals.translatable),sceneText:ratio(n.scenes,totals.sceneRegions)}))
  }
  const features={
    fullPage:summary.pages,loupe:summary.pages,searchAndListen:summary.searchable,people:summary.speakers,roleVoices:summary.roleVoices,
    panelAndSpotlight:summary.panels,printedSubtitles:summary.transcript,printedHighlights:summary.highlight,
    panelSpeech:summary.localized,sceneText:summary.sceneText,dynamicBubbles:summary.dialogue,
    authorRoutes:totals.authorRoutes,translations:summary.translations,guideEntries:guide.length,
    bookmarks:summary.pages,lineBookmarks:summary.transcript+summary.dialogue,privateRoutes:summary.pages,
  }
  return {...base,kind:work.trailer?'preview':'comic',pages,summary,totals:{...totals,voicedSpeakers:roles.size},coverage,
    capabilities:{available:Object.keys(features),direct:Object.entries(features).filter(([,n])=>n>0).map(([key])=>key),
      counts:features,existingSources:{text:summary.text,structured:summary.transcript+summary.dialogue,alt:summary.alt,
        panelGeometry:summary.panels,sceneText:summary.sceneText,actions:totals.actions},
      reuse:[
        {source:'src',pages:summary.pages,canUse:['fullPage','loupe','bookmarks','privateRoutes']},
        {source:'pageText',pages:summary.text,canUse:['searchAndListen'],checkBeforeReuse:['lineOrder','speakers','panelIds']},
        {source:'speaker',pages:summary.roleVoices,canUse:['people','roleVoices'],checkBeforeReuse:['consistentSpeakerNames','deviceVoices']},
        {source:'panels',pages:summary.panels,canUse:['panelAndSpotlight'],checkBeforeReuse:['readingOrder','crossPanelBubbles']},
        {source:'transcript',pages:summary.transcript,canUse:['printedSubtitles','lineBookmarks'],checkBeforeReuse:['speakers','panelIds','regions']},
        {source:'dialogue',pages:summary.dialogue,canUse:['dynamicBubbles','lineBookmarks'],checkBeforeReuse:['unletteredSource']},
        {source:'sceneText',pages:summary.sceneText,canUse:['sceneText','searchAndListen'],checkBeforeReuse:['panelIds','readingOrder']},
      ].filter(s=>s.pages>0),
      needsArtwork:{unletteredView:'verifiedCleanSourceOrUnletteredOriginal',parallax:'separateLayers',frameChange:'alternateImages'},
      imageText:'unverified',optionalInputsOnly:true},
    reviewFlags:checks}
}
