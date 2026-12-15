import { openSync, closeSync, readSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { inferComic, parseManifest, parseVolumes, serialize, MAX_MANIFEST } from '../src/model.ts'

export function inventory(root, prefix = '') {
  const files = []
  for (const entry of readdirSync(join(root, prefix), { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.isSymbolicLink()) continue
    const path = prefix ? prefix + '/' + entry.name : entry.name
    if (entry.isFile()) files.push(path)
    if (entry.isDirectory()) files.push(...inventory(root, path))
  }
  return files
}

function readJSON(root, path) {
  const absolute = join(root, path)
  if (statSync(absolute).size > MAX_MANIFEST) throw new Error(path + ' 超过了 4 MiB。')
  return JSON.parse(readFileSync(absolute, 'utf8').replace(/^\uFEFF/, ''))
}

function isImage(path) {
  const file = openSync(path, 'r')
  const header = Buffer.alloc(32)
  try { readSync(file, header, 0, 32, 0) } finally { closeSync(file) }
  const signature = header.toString('ascii')
  if (/\.webp$/i.test(path)) return signature.startsWith('RIFF') && signature.slice(8,12) === 'WEBP'
  if (/\.jpe?g$/i.test(path)) return header.readUIntBE(0,3) === 0xffd8ff
  if (/\.png$/i.test(path)) return header.subarray(0,8).toString('hex') === '89504e470d0a1a0a'
  if (/\.gif$/i.test(path)) return /^GIF8[79]a/.test(signature)
  return /\.avif$/i.test(path) && signature.slice(4,8) === 'ftyp' && /avi[fs]/.test(signature)
}

export function checkComic(root, infer = false) {
  const files = new Set(inventory(root))
  if (!infer && !files.has('comic.json')) throw new Error('当前目录中没有 comic.json，试试加 --infer 预览自动分话结果。')
  const comic = infer ?
    inferComic([...files], basename(root), files.has('studio/volumes.json') ? parseVolumes(readJSON(root, 'studio/volumes.json')) : []) :
    parseManifest(readJSON(root, 'comic.json'))
  const pages = comic.chapters.flatMap(ch => ch.pages.map(page => page.src))
  const errors = []
  for (const path of new Set([comic.cover, ...pages])) {
    if (!files.has(path)) errors.push(`找不到 ${path}，请检查路径和大小写。`)
    else if (!isImage(join(root, path))) errors.push(`${path} 的文件头与扩展名不符，请检查文件内容或 Git LFS 指针。`)
  }
  if (errors.length) throw new Error(errors.join('\n'))
  const duplicates = pages.length - new Set(pages).size
  return { comic, duplicates, count: pages.length }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const args = process.argv.slice(2)
    const infer = args.includes('--infer')
    const dir = resolve(args.find(a => a !== '--infer') || '.')
    const { comic, duplicates, count } = checkComic(dir, infer)
    if (infer) process.stdout.write(serialize(comic))
    else console.log(`✓ ${comic.title} · ${comic.chapters.length} 话 · ${count} 页`)
    if (duplicates) console.warn(`注意：有 ${duplicates} 页重复引用了同一张图片。`)
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  }
}
