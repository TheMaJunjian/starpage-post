import { resolveEdition } from './editions.ts'
import { feedbackDraft, reportPosition, topics, visiblePanel } from './feedback.ts'
import { positionFor, type Book, type Position } from './model.ts'
import { LETTER, mayExposeDetails, registrationFor, registrations } from './postman.ts'
import { PUBLIC_URL, sourceFromQuery } from './sources.ts'

// The sender controls the entire Issue or form. Never fetch a submitted URL.
// The tail identifies a candidate book only, never an instruction to relay.
export function letterSource(body:string,routes=registrations) {
  if (!body.startsWith(LETTER) || body.length>8192) return
  const url=body.trimEnd().split('\n').at(-1)!
  if (!url.startsWith(PUBLIC_URL+'?')) return
  try {
    const source=sourceFromQuery(new URL(url).searchParams)
    if (source && registrationFor(source,routes)) return source
  } catch { /* Unrecognised drafts require manual inspection. */ }
}

// Rebuild the entire letter from the approved source and its current manifest.
// Matching format does not grant approval. Every result stops before delivery.
export function inspectLetter(book:Book,body:string,routes=registrations) {
  if (!letterSource(body,routes)) return
  const text=body.replaceAll('\r\n','\n').trimEnd()
  const parts=text.split('\n\n')
  const url=parts.pop()!.split('\n').at(-1)!
  const info=parts.pop()
  const subject=parts.shift()
  const topic=topics.find(t=>subject?.startsWith(LETTER+'【'+t+'】'))
  if (!info || !topic || topic==='阅读器故障') return
  const message=parts.join('\n\n').replace(/^    /gm,'')
  const detail=info.match(/^    补充位置　(.*)$/m)?.[1]??''
  if (!message.trim() || message.length>600 || detail.length>60) return
  const q=new URL(url).searchParams
  const location=positionFor(book.comic,{
    chapter:Number(q.get('ch'))-1, page:Number(q.get('page'))-1,
    // Unknown values are dropped by positionFor and fail the exact match below.
    ...Object.fromEntries(['focus','cue','line','pace','phase'].map(k=>[k,q.get(k)??undefined])) as Partial<Position>,
  })
  const page=book.comic.chapters[location.chapter].pages[location.page]
  const pos=reportPosition(page,location,visiblePanel(page,location))
  const edition=resolveEdition(book.comic,{language:q.get('lang')??'',images:q.get('images')==='1'})
  const rev=info.match(/^    核对版本　([a-f0-9]{40})(?: ([a-f0-9]{40}))?$/m)
  const revision=rev?{sha:rev[1],lite:rev[2]}:undefined
  const draft=feedbackDraft({book,pos,edition,lite:q.get('quality')==='lite',topic,message,detail,revision},routes)
  if (!draft.recipient || draft.body!==text) return
  return {
    recipient:draft.recipient, subject:draft.subject, where:draft.where, url:draft.url, topic,
    sensitive:mayExposeDetails(message+'\n'+detail),
  }
}
