import { chapterPrefix, comicLocation, extraChapter } from './comicLabels.ts'
import { focusOf, switchFocus } from './guided.ts'
import type { Book, Edition, Page, Position } from './model.ts'
import { LETTER, letterRecipient, registrations } from './postman.ts'
import { PROJECT, PUBLIC_URL, readerLink, repoSource } from './sources.ts'
import { snapshotLink, type Revision } from './revision.ts'

export const topics = ['画面问题','文字错漏','翻译问题','剧情疑问','其他建议','阅读器故障'] as const
export type Topic = typeof topics[number]
export type Destination =
  | { kind:'github'; repo:string }
  | { kind:'email'; email:string }
  | { kind:'form'; form:string }
  | { kind:'copy' }

export function destination(book:Book,topic:Topic,proof=false,routes=registrations):Destination|undefined {
  const {source,comic}=book
  const reader=topic==='阅读器故障'
  if (!reader && comic.feedback===false) return
  if (proof || source.kind==='local') return {kind:'copy'}
  if (reader) return {kind:'github',repo:PROJECT}
  if (comic.feedback) return 'form' in comic.feedback ? {kind:'form',form:comic.feedback.form} : {kind:'email',email:comic.feedback.email}
  if (source.kind==='sample' || letterRecipient(book,topic,proof,routes)) return {kind:'github',repo:PROJECT}
  return {kind:'github',repo:repoSource(source.repo).repo}
}

// An ordinary full page can remember a previous panel for mode switching.
// Only report the panel the reader is actually looking at.
export function visiblePanel(page:Page,pos:Position) {
  if (focusOf(page,pos)==='page') return ''
  return switchFocus(page,pos,'page').cue??''
}
export function reportPosition(page:Page,pos:Position,panel:string):Position {
  if (focusOf(page,pos)!=='page' && panel===visiblePanel(page,pos)) return pos
  const {chapter,page:index}=pos
  return panel && page.panels?.some(p=>p.id===panel)
    ? {chapter,page:index,focus:'spotlight',cue:panel} : {chapter,page:index,focus:'page'}
}

// Keep untrusted copy out of GitHub Markdown, mentions and email headers.
const clean=(s:string)=>s.replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]|\p{Surrogate}/gu,'').trim()
const inline=(s:string)=>clean(s).replace(/\s+/g,' ')
const literal=(s:string)=>s.split('\n').map(l=>'    '+l).join('\n')
const modes={transcript:'原图逐句',page:'整页',panels:'逐格',spotlight:'整页聚焦',linked:'逐句跟读',dialogue:'旁读'}

export type FeedbackInput = {
  book:Book; pos:Position; edition:Edition; lite:boolean; proof?:boolean
  topic:Topic; detail:string; message:string
  revision?:Revision
}
export function feedbackDraft({book,pos,edition,lite,proof,topic,detail,message,revision}:FeedbackInput,routes=registrations) {
  const {source,comic}=book
  const chapter=comic.chapters[pos.chapter]
  const page=chapter.pages[pos.page]
  const focus=focusOf(page,pos)
  const anchor=switchFocus(page,pos,'page')
  const panel=page.panels?.findIndex(p=>p.id===anchor.cue)??-1
  const line=(page.transcript??page.dialogue?.lines)?.findIndex(l=>l.id===anchor.line)??-1
  const anonymous=book.inferred && (proof||source.kind==='local')
  const title=anonymous?'本地漫画':inline(comic.title)
  const chapterTitle=anonymous?'':inline(chapter.title)
  const part=chapterPrefix(chapterTitle,pos.chapter)
  const subtitle=chapterTitle.slice(chapterTitle.startsWith(part)?part.length:0).trim().replace(/^[：:·\s-]+/,'')
  const where=part+' · 第 '+(pos.page+1)+' 页'+(panel>=0?' · 第 '+(panel+1)+' 格':'')
  const short=Array.from(title.replaceAll('@','＠')).slice(0,55)
  const recipient=letterRecipient(book,topic,proof,routes)
  const subject=(recipient?LETTER:'')+'【'+topic+'】《'+short.join('')+(Array.from(title).length>55?'…':'')+'》'+where
  const language=edition.language?edition.language+'（'+(edition.images?'优先译图':'文字翻译')+'）':'原版'
  const version=proof?'':snapshotLink(book,pos,edition,lite,revision)
  const info=[
    '作品　《'+title+'》',
    '位置　'+where+(subtitle?' · '+subtitle:''),
    !anonymous&&(page.episode!==undefined||page.title||extraChapter(chapter.title))&&'原作　'+inline(comicLocation(chapterTitle,pos.chapter,page,pos.page)),
    panel>=0&&'画格　'+anchor.cue,
    line>=0&&'关联对白　第 '+(line+1)+' 句 · '+anchor.line,
    inline(detail)&&'补充位置　'+inline(detail),
    '阅读　'+modes[focus]+' · '+language+' · '+(lite?'省流版':'原画质'),
    version&&'核对版本　'+revision!.sha+(revision!.lite?' '+revision!.lite:''),
  ].filter(Boolean).join('\n')
  const origin=recipient && source.kind==='github'?{...source,repo:recipient}:source
  const url=proof||source.kind==='local'?'':readerLink(origin,pos,PUBLIC_URL,edition,lite)
  const text=clean(message)
  // A copied letter must work equally well in a blank Issue and in a form.
  // Keep reader text indented even if the Issue URL exceeds the length limit.
  const links=version?'核对快照　'+version+'\n当前入口\n'+url:url
  const body=[recipient?subject:topic,literal(text),literal(info),links].filter(Boolean).join('\n\n')
  const copy=recipient?body:[subject,text,info,links].filter(Boolean).join('\n\n')
  return {subject,body,copy,where,url,recipient,version}
}

export function draftLink(to:Destination,draft:ReturnType<typeof feedbackDraft>) {
  if (to.kind==='copy') return
  if (to.kind==='form') return {href:to.form,paste:true}
  const github=to.kind==='github'
  const title=github?'https://github.com/'+to.repo+'/issues/new?title=':'mailto:'+to.email+'?subject='
  const base=title+encodeURIComponent(draft.subject)
  const href=base+'&body='+encodeURIComponent(github?draft.body:draft.copy.replaceAll('\n','\r\n'))
  // Keep the complete text available for manual paste when a URL would be too long.
  return href.length>(github?7000:1900)?{href:base,paste:true}:{href,paste:false}
}
