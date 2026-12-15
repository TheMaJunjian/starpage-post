import { MAX_MANIFEST, parseManifest, serialize, type Book } from './model.ts'

export function prepareVolume(book: Book, selected: boolean[], title: string, author: string, includeTranslations = true) {
  const { comic, localFile } = book
  if (!localFile || book.source.kind !== 'local') throw new Error('仅能导出已选择的本地文件。')
  const images = new Map<string, File>()
  const names = new Map<string, string>()
  const add = (src: string, stem: string) => {
    const previous = names.get(src)
    if (previous) return previous
    const file = localFile(src)
    if (!file) throw new Error(`无法读取 ${src}，请重新选择文件夹。`)
    const name = stem + src.slice(src.lastIndexOf('.')).toLowerCase()
    names.set(src,name)
    images.set(name, file)
    return name
  }
  const chapters = comic.chapters.filter((_,i) => selected[i]).map((ch, i) => ({
    title: ch.title, pages: ch.pages.map(({ translations, ...p }, j) => {
      const stem = `ch${String(i+1).padStart(2, '0')}/${String(j+1).padStart(3, '0')}`
      const page = { ...p, src: add(p.src, stem) }
      if (!translations || !includeTranslations) return page
      return { ...page, translations: Object.fromEntries(Object.entries(translations).map(([code,variant]) => [
        code, variant.src ? {...variant, src: add(variant.src, 'translations/' + code + '/' + stem)} : variant,
      ])) }
    }),
  }))
  // A page used as a cover must not bring an excluded chapter back into the archive.
  const fromPages = comic.chapters.some(ch => ch.pages.some(p => p.src === comic.cover ||
    Object.values(p.translations ?? {}).some(t => t.src === comic.cover)))
  const cover = fromPages ? names.get(comic.cover) : add(comic.cover, 'cover')
  const data = serialize(parseManifest({ ...comic, title, author, chapters, cover }))
  if (new Blob([data]).size > MAX_MANIFEST) throw new Error('清单过大，请分卷导出。')
  const bytes = Array.from(images.values()).reduce((n, file) => n + file.size, 0)
  if (bytes > 4_200_000_000) throw new Error('已超出 ZIP 容量，请分卷导出。')
  return {data, images}
}

export async function createArchive(volume: ReturnType<typeof prepareVolume>, signal: AbortSignal, report: (n: number) => void) {
  const { Zip, ZipPassThrough } = await import('fflate')
  const parts: Blob[] = []
  let complete = false
  const zip = new Zip((error, bytes, final) => {
    if (error) throw error
    if (bytes.length) parts.push(new Blob([bytes]))
    if (final) complete = true
  })
  const json = new ZipPassThrough('comic.json')
  zip.add(json)
  json.push(new TextEncoder().encode(volume.data), true)
  const chunkSize = 1024 * 1024
  let count = 0
  try {
    for (const [path, file] of volume.images) {
      signal.throwIfAborted()
      if (!file.size) throw new Error(`${file.name} 是空文件。`)
      const entry = new ZipPassThrough(path)
      zip.add(entry)
      for (let offset = 0; offset < file.size; offset += chunkSize) {
        const chunk = await file.slice(offset, offset + chunkSize).arrayBuffer()
        signal.throwIfAborted()
        entry.push(new Uint8Array(chunk), offset + chunkSize >= file.size)
      }
      report(++count)
    }
    zip.end()
    if (!complete) throw new Error('未能生成完整的发布包，请分卷重试。')
    return new Blob(parts, {type:'application/zip'})
  } catch (e) {
    zip.terminate()
    throw e
  }
}
