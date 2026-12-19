import type { Page, Position } from './model.ts'
import { focusOf, panelFocus, linkedSteps } from './guided.ts'
import { readingSteps } from './transcript.ts'
import type { Clip } from './video.ts'

// A page clip is offered on the whole page only. Never show a future panel's title
// or a later speech on a page where the reader reveals dialogue one line at a time.
export function visibleClips(page:Page,pos:Position):Clip[]{
  const all=page.clips??[]
  if(!all.length)return []
  const focus=focusOf(page,pos)
  if(focus==='page')return all
  if(!pos.cue||pos.phase==='before')return []
  if(panelFocus(focus))return all.filter(clip=>clip.panelId===pos.cue)
  const active=focus==='linked'?linkedSteps(page)?.find(step=>step.id===pos.cue):
    focus==='transcript'?readingSteps(page).find(step=>step.id===pos.cue):
      page.dialogue?.lines.find(line=>line.id===pos.cue)
  if(!active)return []
  return all.filter(clip=>clip.lineId?clip.lineId===pos.cue:!!clip.panelId&&clip.panelId===active.panelId)
}

export function clipCaption(page:Page,clip:Clip,language:string){
  if(!clip.lineId)return
  const line=(page.transcript??page.dialogue?.lines)?.find(l=>l.id===clip.lineId)
  if(!line)return
  const translated=language&&page.translations?.[language]?.lines
  const text=translated&&Object.hasOwn(translated,line.id)?translated[line.id]:line.text
  return (line.speaker?line.speaker+'　':'')+text
}
