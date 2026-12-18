import { focusOf, linkedSteps, panelFocus } from './guided.ts'
import { comicSpot, hasRead, novelSpot, type Notebook, type Spot } from './notebook.ts'
import type { Work } from './novel.ts'
import type { Anchor, GuideItem } from './readingGuide.ts'

export function anchorSpot(book:Work,a:Anchor,s?:Spot):Spot {
  const chapter=a.ch-1
  if('novel' in book)return novelSpot(book,{chapter,paragraph:a.p!-1,offset:0,language:''})
  const page=a.page!-1
  const focus=a.panel?'panels':a.line?(linkedSteps(book.comic.chapters[chapter].pages[page])?'linked':'dialogue'):'page'
  return comicSpot(book,{chapter,page,focus,cue:a.panel||a.line},{language:s?.language||'',images:!!s?.images})
}
function here(a:Anchor,book:Work,s:Spot,end:number) {
  if(a.ch!==s.chapter+1)return false
  if('novel'in book){
    if(book.novel.chapters[s.chapter].translations?.[s.language||''])return false
    return a.p!==undefined&&a.p-1>=(s.paragraph??0)&&a.p-1<=end
  }
  if(a.page!==s.page+1)return false
  const page=book.comic.chapters[s.chapter].pages[s.page]
  const f=focusOf(page,s)
  if(f==='page')return true
  if(s.phase||!s.cue)return false
  if(panelFocus(f))return a.panel===s.cue
  if(f==='linked'){
    const step=linkedSteps(page)?.find(v=>v.id===s.cue)
    if(step&&!step.line)return a.panel===step.panelId
  }
  return a.line===s.cue
}
export function guideHere(book:Work,data:Notebook,s:Spot,end=s.paragraph??0) {
  const guide=('novel'in book?book.novel:book.comic).reading
  if(!guide)return []
  return guide.filter(item=>{
    if(item.kind==='description'||!here(item.at,book,s,end))return false
    if(item.kind!=='echo')return true
    return hasRead(data,book,anchorSpot(book,item.at))&&hasRead(data,book,anchorSpot(book,item.to))
  })
}
export function knownCharacters(book:Work,data:Notebook) {
  const guide=('novel'in book?book.novel:book.comic).reading
  return guide?.filter((item):item is GuideItem&{kind:'character';text:string}=>
    item.kind==='character'&&hasRead(data,book,anchorSpot(book,item.at)))??[]
}
