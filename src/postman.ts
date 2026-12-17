import type { Book, Source } from './model.ts'
import { PROJECT, PROJECT_URL } from './sources.ts'

// Explicit opt-in is per work. Catalog listings and maintenance subscriptions
// never grant permission to collect or forward reader feedback.
export const DRAGON = 'TheMaJunjian/astra-after-hours-comic'
export const INBOX_ID = 1497298956
export const LETTER = '【星页来信】'
export const inboxUrl = PROJECT_URL+'/issues?q='+encodeURIComponent('is:issue is:open in:title "星页来信"')

export function pilotRepo(source:Source) {
  if (source.kind==='sample' && (source.id==='ferry'||source.id==='ferry-pages')) return PROJECT
  if (source.kind==='github' && source.repo.toLowerCase()===DRAGON.toLowerCase() &&
      source.ref==='main' && source.path==='' && !source.novel && !source.file) return DRAGON
}

export function letterRecipient(book:Book,topic:string,proof=false) {
  if (proof || book.inferred || book.comic.feedback!==undefined || topic==='阅读器故障') return
  return pilotRepo(book.source)
}

// Shared by local previews, offline rehearsals and read-only triage.
// Passing this preliminary warning never replaces human review.
export function mayExposeDetails(text:string) {
  const normalized=text.normalize('NFKC').replace(/\p{Cf}/gu,'')
  return /(?:https?:|www\.|@|(?:\d[\s-]*){11}|github_pat_|gh[pousr]_|BEGIN [\w ]*PRIVATE KEY)/i.test(normalized)
}
