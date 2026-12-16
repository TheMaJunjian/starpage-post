import type { Comic, Edition, Page } from './model.ts'

export const ORIGINAL: Edition = {language:'', images:false}
export function languageName(code: string) {
  if (!code) return '原版'
  try { return new Intl.DisplayNames([code], { type:'language' }).of(code) || code }
  catch { return code }
}
export type LanguageInfo = { code: string; name: string; textCount: number; imageCount: number; sceneCount?: number }
export function availableLanguages(comic: Comic) {
  const stats = new Map<string, LanguageInfo>()
  for (const ch of comic.chapters) for (const page of ch.pages) {
    for (const [code, translation] of Object.entries(page.translations || {})) {
      let entry = stats.get(code)
      if (!entry) {
        entry = {code, name: languageName(code), textCount: 0, imageCount: 0}
        stats.set(code,entry)
      }
      if (translation.text || translation.lines) entry.textCount++
      if (translation.src) entry.imageCount++
      if (translation.sceneText) entry.sceneCount=(entry.sceneCount||0)+Object.keys(translation.sceneText).length
    }
  }
  return [...stats.values()]
}
export function resolveEdition(comic: Comic, pref?: { language: string; images?: boolean }): Edition {
  if (!pref || typeof pref.language !== 'string' || !pref.language) return ORIGINAL
  const info = availableLanguages(comic).find(l => l.code.toLowerCase() === pref.language.toLowerCase())
  if (!info) return ORIGINAL
  const useArt = pref.images === undefined ? info.textCount === 0 : pref.images === true
  return { language: info.code, images: info.imageCount > 0 && useArt }
}
export function displayPage(page: Page, edition: Edition, broken: ReadonlySet<string>) {
  const translation = page.translations?.[edition.language]
  const image = translation?.src
  const failed = edition.images && !!image && broken.has(image)
  if (image && !failed && edition.images) return {
    src: image, alt: translation.alt || translation.text || page.alt, translated:true, failed, translation,
  }
  return { src: page.src, alt: page.alt || page.text, translated:false, failed, translation }
}
