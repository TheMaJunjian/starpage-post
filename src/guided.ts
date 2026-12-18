import { isObject, label, picture } from './manifest.ts'
import { containsPoint, readShape } from './panelShape.ts'
import type { Page, Position } from './model.ts'

export type Point = [number,number]
export type Rect = [number,number,number,number]
export type ArtPanel = { id:string; rect:Rect; outline?:Point[]; holes?:Point[][] }
export const sceneKinds={sign:'招牌',menu:'菜单',notice:'告示',screen:'屏幕',letter:'信件',ticket:'票据',sound:'拟声词',other:'画内文字'} as const
export type SceneText = ArtPanel & {text:string;kind?:keyof typeof sceneKinds}
export type Line = {
  id:string; text:string; speaker?:string; at?:Point; tail?:Point
  src?:string; follow?:string; panelId?:string
}
export type Layer = {
  id:string; src:string; rect?:Rect; shift?:number; from?:string; to?:string
}
export type Dialogue = { cleanSrc?:string; sheet?:boolean; lines:Line[]; background?:string; layers?:Layer[] }
export type Focus = 'page'|'panels'|'spotlight'|'dialogue'|'linked'
export type PictureMode = 'story'|'still'|'layers'
export const entire:Rect=[0,0,1,1]

const idPattern=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/
function id(value:unknown, where:string) {
  if (typeof value!=='string' || !idPattern.test(value)) {
    throw new Error(where+' 应以字母或数字开头，只含英文字母、数字、短横线和下划线，最长 48 位。')
  }
  return value
}
function row(value:unknown, keys:string[], where:string) {
  if (!isObject(value)) throw new Error(where+' 应为对象。')
  const unknown=Object.keys(value).find(key=>!keys.includes(key))
  if (unknown!==undefined) throw new Error(where+' 包含无法读取的字段 '+unknown.slice(0,64)+'。请核对后移除。')
  return value
}
function items<T>(raw:unknown, where:string, max:number, read:(value:unknown, key:string)=>T) {
  if (!Array.isArray(raw)||!raw.length||raw.length>max) throw new Error(where+' 应包含 1 到 '+max+' 项。')
  return raw.map((value,i)=>read(value,where+'['+i+']'))
}
function distinct(raw:unknown, where:string, names:Set<string>) {
  const value=id(raw,where+'.id')
  if (names.has(value)) throw new Error(where+' 的 id 重复了。')
  names.add(value)
  return value
}
const number=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)
function point(raw:unknown,where:string):Point {
  if (!Array.isArray(raw)||raw.length!==2||!raw.every(n=>number(n)&&n>=0&&n<=1)) {
    throw new Error(where+' 应为两个 0 到 1 之间的坐标 [x,y]。')
  }
  return [raw[0],raw[1]]
}
export function box(raw:unknown,where:string,bleed=false):Rect {
  if (!Array.isArray(raw)||raw.length!==4||!raw.every(number)) throw new Error(where+' 应为 [左,上,宽,高] 四个数字。')
  const [x,y,w,h]=raw
  if (w<=0 || h<=0 || (bleed ?
    x< -1||y< -1||w>3||h>3||x>=1||y>=1||x+w<=0||y+h<=0 :
    x<0||y<0||x>=1||y>=1||w>1||h>1||x+w>1+1e-9||y+h>1+1e-9)) {
    throw new Error(where+(bleed?' 图层必须与画面相交，左上在 [-1,1) 内，宽高大于 0 且不超过 3。':' 选区的宽高必须大于 0，不能超出整页。'))
  }
  return [x,y,w,h]
}
export function readGuides(page:Record<string,unknown>,field:string,reading=false):Pick<Page,'dialogue'|'panels'|'sceneText'> {
  const result:Pick<Page,'dialogue'|'panels'|'sceneText'>={}
  if (page.sceneText!==undefined) {
    const ids=new Set<string>()
    result.sceneText=items<SceneText>(page.sceneText,field+'.sceneText',128,(entry,where)=>{
      const r=row(entry,['id','rect','text','kind'],where)
      const text=label(r.text,where+'.text',2000)
      if (!text) throw new Error(where+'.text 请填写画面上可辨认的原文。')
      const region:SceneText={id:distinct(r.id,where,ids),rect:box(r.rect,where+'.rect'),text}
      if (r.kind!==undefined) {
        if (typeof r.kind!=='string'||!Object.hasOwn(sceneKinds,r.kind)) throw new Error(where+'.kind 请选择 '+Object.keys(sceneKinds).join('、')+'。')
        region.kind=r.kind as keyof typeof sceneKinds
      }
      return region
    })
  }
  if (page.panels!==undefined) {
    const ids=new Set<string>()
    result.panels=items(page.panels,field+'.panels',128,(entry,where)=>{
      const p=row(entry,['id','rect','outline','holes'],where)
      const panel:ArtPanel={id:distinct(p.id,where,ids),rect:box(p.rect,where+'.rect')}
      try {Object.assign(panel,readShape(p,panel.rect,where))}
      catch(e){if(!reading)throw e}
      return panel
    })
  }
  if (page.dialogue===undefined) return result
  const where=field+'.dialogue'
  const d=row(page.dialogue,['cleanSrc','sheet','lines','background','layers'],where)
  const ids=new Set<string>()
  const lines=items<Line>(d.lines,where+'.lines',256,(entry,key)=>{
    const line=row(entry,['id','text','speaker','at','tail','src','follow','panelId'],key)
    const text=label(line.text,key+'.text',600)
    if (!text) throw new Error(key+'.text 不能为空。')
    const speaker=label(line.speaker,key+'.speaker',48)
    const parsed:Line={id:distinct(line.id,key,ids),text}
    if (speaker) parsed.speaker=speaker
    if (line.src!==undefined) parsed.src=picture(line.src,key+'.src')
    if (line.at!==undefined) parsed.at=point(line.at,key+'.at')
    if (line.tail!==undefined) parsed.tail=point(line.tail,key+'.tail')
    if (line.panelId!==undefined&&(!reading||typeof line.panelId==='string'&&idPattern.test(line.panelId))) {
      parsed.panelId=id(line.panelId,key+'.panelId')
    }
    if (line.follow!==undefined) parsed.follow=id(line.follow,key+'.follow')
    return parsed
  })
  const spec:Dialogue={lines}
  if (d.sheet!==undefined&&(!reading||typeof d.sheet==='boolean')) {
    if (typeof d.sheet!=='boolean') throw new Error(where+'.sheet 应为布尔值。')
    spec.sheet=d.sheet
  }
  if (d.cleanSrc!==undefined) spec.cleanSrc=picture(d.cleanSrc,where+'.cleanSrc')
  if (d.background!==undefined) {
    if (d.layers===undefined) throw new Error(where+'.background 需要配合 layers 使用。')
    spec.background=picture(d.background,where+'.background')
  }
  const layerNames=new Set<string>()
  if (d.layers!==undefined) spec.layers=items<Layer>(d.layers,where+'.layers',12,(entry,key)=>{
    const l=row(entry,['id','src','rect','shift','from','to'],key)
    const layer:Layer={id:distinct(l.id,key,layerNames),src:picture(l.src,key+'.src')}
    if (l.rect!==undefined) layer.rect=box(l.rect,key+'.rect',true)
    if (l.shift!==undefined) {
      if (!number(l.shift)||l.shift<0||l.shift>0.12) throw new Error(key+'.shift 的范围是 0 到 0.12。')
      layer.shift=l.shift
    }
    for (const k of ['from','to'] as const) if (l[k]!==undefined) {
      layer[k]=id(l[k],key+'.'+k)
      if (!ids.has(layer[k])) throw new Error(key+'.'+k+' 未指向本页的对白编号。')
    }
    if (layer.from && layer.to && lineNumber(spec,layer.from)>lineNumber(spec,layer.to)) throw new Error(key+' 的 from 不能晚于 to。')
    return layer
  })
  lines.forEach((line,i)=>{
    if (!line.follow) return
    const layer=spec.layers?.find(l=>l.id===line.follow)
    if (!layer || !visibleAt(spec,layer,i+1)) throw new Error(where+'.lines['+i+'].follow 必须指向本句可见的图层。')
  })
  result.dialogue=spec
  return result
}
// Unlike sequential dialogue, a language can cover a subset of the signs on a page.
export function translatedSceneText(raw:unknown,where:string,regions?:SceneText[]) {
  if (raw===undefined) return
  const field=where+'.sceneText'
  if (!regions||!isObject(raw)||!Object.keys(raw).length) throw new Error(field+' 需要本页的 sceneText 选区和按编号填写的译文。')
  const ids=new Set(regions.map(r=>r.id))
  const result:Record<string,string>={}
  for (const [key,value] of Object.entries(raw)) {
    if (!ids.has(key)) throw new Error(field+'.'+key.slice(0,48)+' 没有对应的画内文字编号。')
    const text=label(value,field+'.'+key,2000)
    if (!text) throw new Error(field+'.'+key+' 不能为空。没有译文时请省略该编号。')
    result[key]=text
  }
  return result
}
export function translatedLines(raw:unknown,where:string,dialogue?:Dialogue) {
  if (raw===undefined) return
  if (!dialogue||!isObject(raw)) throw new Error(where+'.lines 应为本页 dialogue 的逐句译文对象。')
  const map:Record<string,string>={}
  for (const line of dialogue.lines) {
    const text=label(Object.hasOwn(raw,line.id)?raw[line.id]:undefined,where+'.lines.'+line.id,600)
    if (!text) throw new Error(where+'.lines 缺少 '+line.id+' 的译文。')
    map[line.id]=text
  }
  if (Object.keys(raw).length!==dialogue.lines.length) throw new Error(where+'.lines 有多余的对白编号。')
  return map
}
export function transcript(dialogue:Dialogue,translated?:Record<string,string>) {
  return dialogue.lines.map(l=>(l.speaker?l.speaker+'　':'')+(translated?.[l.id]??l.text)).join('\n')
}

// Shared by readers, validation, release selection and both compression paths.
export function guidedAssets(page:Page) {
  const d=page.dialogue
  const assets:{src:string; field:string}[]=[]
  if (d?.cleanSrc) assets.push({src:d.cleanSrc,field:'dialogue.cleanSrc'})
  d?.lines.forEach((l,i)=>{if(l.src) assets.push({src:l.src,field:'dialogue.lines['+i+'].src'})})
  if (d?.background) assets.push({src:d.background,field:'dialogue.background'})
  d?.layers?.forEach((l,i)=>assets.push({src:l.src,field:'dialogue.layers['+i+'].src'}))
  return assets
}
export function remapDialogue(d:Dialogue, file:(src:string)=>string, layers=true,panels=true):Dialogue {
  const result:Dialogue={lines:d.lines.map(({src,follow,panelId,...rest})=>({
    ...rest,...(src && {src:file(src)}),...(layers && follow && {follow}),...(panels&&panelId&&{panelId})
  }))}
  if (panels&&d.sheet!==undefined) result.sheet=d.sheet
  if (d.cleanSrc) result.cleanSrc=file(d.cleanSrc)
  if (layers && d.background) result.background=file(d.background)
  if (layers && d.layers) result.layers=d.layers.map(l=>({...l,src:file(l.src)}))
  return result
}

// A panel may have many lines, or none. Only offer the combined order when it
// can preserve BOTH the author's panel order and their complete dialogue.
export type LinkedStep={id:string;panelId:string;line?:Line}
export function linkedSteps(page:Page):LinkedStep[]|undefined {
  const lines=page.dialogue?.lines
  if (!lines||!page.panels) return
  const steps:LinkedStep[]=[]
  let n=0
  for (const panel of page.panels) {
    const start=n
    while (lines[n]?.panelId===panel.id) {
      const line=lines[n++]
      steps.push({id:line.id,panelId:panel.id,line})
    }
    // "~" can't occur in a user-supplied id.
    if (n===start) steps.push({id:'~'+panel.id,panelId:panel.id})
  }
  if (n===lines.length) return steps
}
// A single panel id anchors both the enlarged crop and the full-sheet mask.
export function panelFocus(focus:Focus) {
  return focus==='panels'||focus==='spotlight'
}
export function focusOf(page:Page,pos:Partial<Position>) :Focus {
  if (pos.focus==='spotlight') return page.panels?'spotlight':'page'
  if (pos.focus==='page') return 'page'
  if (pos.focus==='linked'&&linkedSteps(page)) return 'linked'
  if ((pos.focus==='panels'||pos.focus==='linked') && page.panels) return 'panels'
  return page.dialogue?'dialogue':'page'
}
// A cropped panel must not reveal signs or clues belonging to later panels.
// Assign a sign by its centre, so barely overlapping borders cannot leak text.
export function sceneRegions(page:Page,pos:Position) {
  const regions=page.sceneText
  if (!regions || !pos.cue) return regions
  const focus=focusOf(page,pos)
  const id=panelFocus(focus)?pos.cue:focus==='linked'?linkedSteps(page)?.find(s=>s.id===pos.cue)?.panelId:undefined
  const panel=id&&page.panels?.find(p=>p.id===id)
  if (!panel) return regions
  const [x,y,w,h]=panel.rect
  return regions.filter(({rect:[left,top,width,height]})=>{
    const cx=left+width/2,cy=top+height/2
    return cx<x+w&&cy<y+h&&containsPoint(panel,[cx,cy])
  })
}
export function stepsFor(page:Page,focus:Focus) {
  return focus==='linked'?linkedSteps(page):focus==='dialogue'?page.dialogue?.lines:panelFocus(focus)?page.panels:undefined
}
// Positions stay anchored to the author's real line id. Art pauses belong to
// the reader only, so they never change dialogue numbering or translation keys.
type Stop = {cue:string; phase?:Position['phase']}
function artStops(page:Page,focus:Focus):Stop[]|undefined {
  if (!page.dialogue || (focus!=='dialogue'&&focus!=='linked')) return
  const linked=linkedSteps(page)
  // With partial or out-of-order associations, keep the whole page together.
  const items=focus==='linked'?linked:page.dialogue.lines.map(line=>({
    id:line.id,line,panelId:linked?line.panelId:undefined,
  }))
  if (!items) return
  const stops:Stop[]=[]
  items.forEach(({id:cue,line,panelId},i)=>{
    if (line && (!i||items[i-1].panelId!==panelId)) stops.push({cue,phase:'before'})
    stops.push({cue})
    if (line && (i===items.length-1||items[i+1].panelId!==panelId)) stops.push({cue,phase:'after'})
  })
  return stops
}

export function artPoint(page:Page,pos:Position) {
  if (pos.pace!=='art') return
  const stops=artStops(page,focusOf(page,pos))
  if (!stops) return
  const i=Math.max(0,stops.findIndex(s=>s.cue===pos.cue&&s.phase===pos.phase))
  return {previous:stops[i-1],next:stops[i+1]}
}

type Location = Omit<Position,'chapter'|'page'>
export function focusPosition(page:Page,pos?:Partial<Position>):Location {
  const location:Location=pos?.pace==='art'?{pace:'art'}:{}
  if (!pos || (!page.panels&&!page.dialogue)) return location
  const focus=focusOf(page,pos)
  const found=(focus==='page'?page.panels:stepsFor(page,focus))?.find(x=>x.id===pos.cue)?.id
  const cue=found??(focus==='spotlight'?page.panels?.[0].id:undefined)
  const line=(focus==='page'||(panelFocus(focus)&&cue))?
    page.dialogue?.lines.find(l=>l.id===pos.line&&(!cue||l.panelId===cue))?.id:undefined
  if (focus!=='page'||pos.focus==='page') location.focus=focus
  if (cue) location.cue=cue
  if (line) location.line=line
  if (location.pace) {
    const speaking=focus==='linked'||focus==='dialogue'
    const stops=artStops(page,speaking?focus:'dialogue')
    if (speaking&&!cue&&stops) return {...location,...stops[0]}
    const anchor=speaking?cue:line
    if (pos.phase&&stops?.some(s=>s.cue===anchor&&s.phase===pos.phase)) location.phase=pos.phase
  }
  return location
}

export function setArtPace(page:Page,pos:Position,enabled:boolean):Position {
  if (enabled===(pos.pace==='art')) return pos
  // A reader already partway through a conversation keeps their current line.
  const location=focusPosition(page,{...pos,pace:enabled?'art':undefined,phase:enabled?'before':undefined})
  return {chapter:pos.chapter,page:pos.page,...location}
}

// A plain crop can remember the exact line and whether its bubble was visible.
export function switchFocus(page:Page,pos:Position,to:Focus):Position {
  const from=focusOf(page,pos)
  if (from===to) return pos
  const base={chapter:pos.chapter,page:pos.page,focus:to,...(pos.pace&&{pace:pos.pace})}
  const lines=page.dialogue?.lines
  const viaLine=from==='dialogue'||from==='linked'
  const line=lines?.find(l=>l.id===(viaLine?pos.cue:pos.line))
  const panel=viaLine?(line?.panelId??(from==='linked'?linkedSteps(page)?.find(s=>s.id===pos.cue)?.panelId:undefined)):pos.cue
  if (to==='page'||panelFocus(to)) {
    const cue=panel??(panelFocus(to)?page.panels?.[0].id:undefined)
    const remember=line&&(to==='page'||line.panelId===cue)
    return {...base,...(cue&&{cue}),...(remember&&{line:line.id}),...(remember&&pos.phase&&{phase:pos.phase})}
  }
  const cue=to==='linked'?(line?.id??linkedSteps(page)?.find(s=>s.panelId===panel)?.id??linkedSteps(page)?.[0]?.id):
    line?.id??(panel?lines?.find(l=>l.panelId===panel)?.id:undefined)
  if (pos.pace) return {...base,...focusPosition(page,{...base,cue,phase:line?pos.phase:'before'})}
  return {...base,...(cue&&{cue})}
}

export function guidedEdge(page:Page,pos:Position,end:boolean):Position {
  const focus=focusOf(page,pos)
  const base={chapter:pos.chapter,page:pos.page,focus,...(pos.pace&&{pace:pos.pace})}
  const stops=pos.pace&&artStops(page,focus)
  if (stops) return {...base,...(end?stops.at(-1):stops[0])}
  const cue=end?stepsFor(page,focus)?.at(-1)?.id:focus==='spotlight'?page.panels?.[0].id:undefined
  return {...base,...(cue&&{cue})}
}

export function spotlightEntry(page:Page,pos:Position,end=false):Position {
  const base={chapter:pos.chapter,page:pos.page,...(pos.pace&&{pace:pos.pace})}
  if (!page.panels) return {...base,focus:'page'}
  return {...base,focus:'spotlight',cue:page.panels[end?page.panels.length-1:0].id}
}

// Opening a new page should not inherit a cue from the old one. A page with
// unlinked dialogue can still be read in order, without guessing panel ids.
export function artEntry(page:Page,pos:Position,end=false):Position {
  const intent=pos.focus==='linked'&&page.dialogue&&!linkedSteps(page)?'dialogue':pos.focus
  const focus=focusOf(page,{focus:intent})
  const dest:Position={chapter:pos.chapter,page:pos.page,pace:'art'}
  if (focus==='page') return intent==='page'?{...dest,focus}:dest
  if (panelFocus(focus)&&page.panels) return {...dest,focus,cue:page.panels[end?page.panels.length-1:0].id}
  return guidedEdge(page,{...dest,focus},end)
}

export function guidedTurn(page:Page,pos:Position,delta:1|-1,target?:{pos:Position;page:Page}):Position|undefined {
  const focus=focusOf(page,pos)
  const pace=pos.pace?{pace:pos.pace}:{}
  const point=artPoint(page,pos)
  if (point) {
    const stop=delta===1?point.next:point.previous
    if (stop) return {chapter:pos.chapter,page:pos.page,focus,...pace,...stop}
  } else {
    const items=stepsFor(page,focus)
    if (items) {
      const next=items.findIndex(item=>item.id===pos.cue)+1+delta
      // In spotlight, backing up from panel one goes straight to the previous
      // page. A zero step would briefly reveal the entire unmasked sheet.
      if (next>=(focus==='spotlight'?1:0) && next<=items.length) return {chapter:pos.chapter,page:pos.page,focus,...pace,...(next>0&&{cue:items[next-1].id})}
    }
  }
  if (!target) return
  if (focus==='spotlight'||target.pos.focus==='spotlight') {
    return spotlightEntry(target.page,{...target.pos,...pace},delta===-1)
  }
  const intent=pos.focus==='page'?'page':focus==='panels'||focus==='linked'?focus:undefined
  if (pos.pace) return artEntry(target.page,{...target.pos,focus:target.pos.focus??intent},delta===-1)
  const chosen=focusOf(target.page,{focus:intent})
  const steps=stepsFor(target.page,chosen)
  const dest=target.pos
  if (!steps) return {...dest,...(intent==='page'&&{focus:intent})}
  const cue=delta===-1 ? steps.at(-1)?.id : chosen==='panels'||chosen==='linked'?steps[0].id:undefined
  return {...dest,focus:chosen,...(cue&&{cue})}
}
export function atEnd(page:Page,pos:Position) {
  const point=artPoint(page,pos)
  if (point) return !point.next
  const steps=stepsFor(page,focusOf(page,pos))
  return !steps || steps.at(-1)?.id===pos.cue
}
function lineNumber(d:Dialogue,id:string) {
  return d.lines.findIndex(l=>l.id===id)+1
}
export function visibleAt(d:Dialogue,l:Layer,step:number) {
  return (!l.from || step>=lineNumber(d,l.from)) && (!l.to || step<=lineNumber(d,l.to))
}
export function sceneAt(page:Page,step:number,mode:PictureMode,phase?:Position['phase']) {
  const d=page.dialogue
  // Open on the clean base. A later panel may change the whole picture on
  // its first line. Dialogue-triggered overlays wait for that line to appear.
  // Between two lines neither the outgoing line's final layer nor the
  // incoming line's first layer should leak into the next opening.
  const layerStep=phase==='before'?step-.5:step
  if (phase==='before'&&step===1) step=0
  let src=d?.cleanSrc??page.src
  const layers=mode==='layers'&&d?.layers ? d.layers.filter(l=>visibleAt(d,l,layerStep)) : []
  if (mode==='layers' && d?.background) src=d.background
  else if (mode!=='still' && d) {
    // Seeking backwards must not depend on which pictures happened to load.
    for (const line of d.lines.slice(0,step)) if (line.src) src=line.src
  }
  return {src,layers}
}
