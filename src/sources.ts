import {
  inferComic, isObject, MAX_MANIFEST, parseManifest, parseVolumes, relative, sourceKey,
  type Book, type Edition, type Position, type RepoSource, type Source, type Volume,
} from './model.ts'
import { MAX_SINGLE, MAX_TEXT, novelFiles, parseNovel, readChapterFile, splitBook, TEXT, textPath, validText, type NovelBook, type Place } from './novel.ts'

import { allVideoFiles, parseVideo, type LibraryWork, type VideoBook } from './video.ts'

export const PROJECT = 'TheMaJunjian/starpage-post'
export const PROJECT_URL = 'https://github.com/' + PROJECT
export const PUBLIC_URL = 'https://themajunjian.github.io/starpage-post/'
export const example = PROJECT_URL + '/tree/main/public/samples/wind'
export const videoExample = PROJECT_URL + '/blob/main/public/samples/beacon/video.json'
export const novelExample = PROJECT_URL + '/blob/main/public/samples/stars/novel.json'
export const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/')
const join = (...parts: string[]) => parts.filter(Boolean).join('/')
const badAddress = '请填写 GitHub 公开仓库地址，例如 owner/repo，或粘贴作品文件夹的链接。'
function decode(part: string) {
  try { return decodeURIComponent(part) } catch { throw new Error(badAddress) }
}
function checkRepo(repo: string) {
  if (!/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?\/[\w.-]{1,100}$/i.test(repo) || /\/\.{1,2}$/.test(repo)) {
    throw new Error(badAddress)
  }
  return repo
}
export function repoSource(repo: string, ref = 'HEAD', path = '', novel = false, video = false): RepoSource {
  checkRepo(repo)
  ref = ref.trim() || 'HEAD'
  if (ref.length > 255 || /[\s\\~^:?*\[#%]|\.{2}|@\{/.test(ref) ||
      ref.split('/').some(s => !s || s.startsWith('.') || s.endsWith('.') || s.endsWith('.lock'))) {
    throw new Error('分支、标签或提交号格式无效。')
  }
  path = path.replace(/^\/+|\/+$/g, '')
  if (path) relative(path, '作品目录')
  const file=TEXT.test(path) ? textPath(path.split('/').pop()) : ''
  novel=novel || !!file || /(^|\/)novel\.json$/.test(path)
  video=video || /(^|\/)video\.json$/.test(path)
  if(video&&novel)throw new Error('请只选择一种作品形式。')
  path=file ? path.split('/').slice(0,-1).join('/') : path.replace(/(^|\/)(comic|novel|video)\.json$/, '')
  return { kind: 'github', repo, ref, path, ...(video && {video:true}), ...(novel && {novel:true}), ...(file && {file}) }
}
export const sourcePath=(s:RepoSource)=>join(s.path,s.file || (s.video?'video.json':s.novel ? 'novel.json' : ''))

export function parseRepo(value: string, overrideRef = '', overridePath = ''): RepoSource {
  let address = value.trim().replace(/\/+$/, '')
  if (/^(?:www\.)?github\.com\//i.test(address)) address = 'https://' + address
  let repo = address
  let ref = 'HEAD'
  let path = ''
  if (/^https?:\/\//i.test(address)) {
    let url: URL
    try { url = new URL(address) } catch { throw new Error(badAddress) }
    const raw = url.hostname === 'raw.githubusercontent.com'
    if ((!raw && !['github.com', 'www.github.com'].includes(url.hostname)) ||
      url.username || url.password || url.port) throw new Error(badAddress)
    const [owner, name, ...rest] = url.pathname.replace(/^\//, '').replace(/\/+$/, '').split('/').map(decode)
    if (!owner || !name) throw new Error(badAddress)
    repo = owner + '/' + name
    if (rest.length) {
      const action = raw ? 'raw' : rest.shift()
      if (!['tree', 'blob', 'raw'].includes(action ?? '') || !rest.length) throw new Error(badAddress)
      if (rest[0] === 'refs' && ['heads', 'tags'].includes(rest[1])) rest.splice(0, 2)
      const alternative = overrideRef.trim()
      if (alternative && (rest.join('/') + '/').startsWith(alternative + '/')) {
        ref = alternative
        path = rest.join('/').slice(alternative.length + 1)
      } else {
        ref = rest.shift() || 'HEAD'
        path = rest.join('/')
      }
      if (action !== 'tree' && !overridePath && !/(^|\/)(comic|novel|video)\.json$/.test(path) && !TEXT.test(path)) {
        throw new Error('请粘贴作品文件夹、comic.json、novel.json、video.json 或 TXT、Markdown 正文的链接。')
      }
    }
  }
  return repoSource(repo.replace(/\.git$/i, ''), overrideRef.trim() || ref, overridePath.trim() || path)
}

export function sourceFromQuery(q: URLSearchParams): Source | undefined {
  if (q.has('repo')) return repoSource(q.get('repo')!, q.get('ref') || 'HEAD', q.get('path') || '',q.get('format')==='novel',q.get('format')==='video')
  if (q.has('sample')) return { kind: 'sample', id: q.get('sample')! }
  if (q.has('local')) return { kind: 'local', id: q.get('local')!, title: '本地作品' }
}
export function readerLink(source: Source, pos?: Position, base = PUBLIC_URL, edition?: Edition, lite=false, fixed?:string) {
  const url = new URL(base)
  url.search = url.hash = ''
  const q = url.searchParams
  if (source.kind === 'github') {
    q.set('repo', source.repo)
    if (source.ref !== 'HEAD') q.set('ref', source.ref)
    if (source.path || source.file) q.set('path', join(source.path,source.file || ''))
    if (source.video) q.set('format','video')
    if (source.novel) q.set('format','novel')
  } else q.set(source.kind, source.id)
  if (pos) {
    q.set('ch', String(pos.chapter + 1))
    q.set('page', String(pos.page + 1))
    if (pos.focus) q.set('focus', pos.focus)
    if (pos.cue) q.set('cue',pos.cue)
    if (pos.line) q.set('line',pos.line)
    if (pos.pace) q.set('pace',pos.pace)
    if (pos.phase) q.set('phase',pos.phase)
  }
  if (edition?.language) {
    q.set('lang', edition.language)
    q.set('images', edition.images ? '1' : '0')
  }
  if (lite && source.kind!=='local') q.set('quality','lite')
  if (fixed && source.kind==='github' && /^[a-f0-9]{40}$/.test(source.ref)) {
    if(lite&&/^[a-f0-9]{40}$/.test(fixed))q.set('liteRef',fixed)
    else if(!lite&&fixed==='original')q.set('quality','original')
  }
  return url.href.replaceAll('%2F', '/')
}
export function videoLink(book:VideoBook,chapter:number,seconds=0,base=PUBLIC_URL){
  const url=new URL(readerLink(book.source,undefined,base))
  const id=book.video.chapters[chapter]?.id
  url.searchParams.set('ch',String(chapter+1))
  if(id)url.searchParams.set('id',id)
  if(Number.isFinite(seconds)&&seconds>=1)url.searchParams.set('t',String(Math.floor(seconds)))
  return url.href.replaceAll('%2F','/')
}
export function novelLink(book:NovelBook,pos?:Place,base=PUBLIC_URL) {
  const url=new URL(readerLink(book.source,undefined,base))
  if (pos) {
    const q=url.searchParams
    q.set('ch',String(pos.chapter+1))
    if (book.source.kind!=='local') q.set('id',book.novel.chapters[pos.chapter].id)
    if (pos.paragraph>0) q.set('p',String(pos.paragraph+1))
    if (pos.cut) q.set('sel',pos.cut)
    if (pos.language) q.set('lang',pos.language)
  }
  return url.href.replaceAll('%2F','/')
}
export function introductionLink(source:Source,base=PUBLIC_URL) {
  // The built-in example has a static HTML entry for social previews on GitHub Pages.
  if (source.kind==='sample' && source.id==='fog') return new URL('./fog.html',base).href
  return readerLink(source,undefined,base)
}
export function sourcePage(s: RepoSource) {
  return 'https://github.com/' + s.repo +
    (s.file ? '/blob/'+encodePath(join(s.ref,s.path,s.file)) : !s.path && s.ref === 'HEAD' ? '' : '/tree/' + encodePath(join(s.ref, s.path)))
}
export function rawUrl(s: RepoSource, file: string) {
  return 'https://raw.githubusercontent.com/' + s.repo + '/' + encodePath(join(s.ref, s.path, relative(file)))
}
export function resolveRemote(s: RepoSource, data: unknown): Book {
  return { key: sourceKey(s), source: s, comic: parseManifest(data,{reading:true}), image: path => rawUrl(s, path) }
}

export class PickDirectory extends Error {
  paths: string[]
  constructor(paths: string[]) {
    super('发现多部作品，请选择要打开的目录。')
    this.paths = paths
  }
}

function json(text: string, name='comic.json') {
  try { return JSON.parse(text.replace(/^\uFEFF/, '')) as unknown }
  catch { throw new Error(name+' 格式有误，请检查双引号、逗号和括号。') }
}
export async function requestText(url: string, signal: AbortSignal, optional = false, maxSize = MAX_MANIFEST, chapter=false) {
  let response: Response
  try {
    response = await fetch(url, {
      credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
    })
  } catch (e) {
    if (signal.aborted) throw e
    throw new Error('暂时连不上 GitHub，请检查网络后重试。也可以下载作品，选择本地文件夹阅读。')
  }
  if (optional && response.status === 404) return null
  if (response.status === 404 || response.status === 401 || response.status === 409) {
    throw new Error('没有找到可读取的公开仓库。请核对名称、分支和文件，私有作品可以用本地文件夹打开。')
  }
  if (response.status === 403 || response.status === 429) {
    throw new Error('GitHub 暂时限制了请求。请稍后重试，或用本地文件夹打开。')
  }
  if (!response.ok) throw new Error(`GitHub 暂时无法返回文件（${response.status}），请稍后重试。`)
  const tooLarge = chapter ? '正文超过 '+maxSize/1024/1024+' MB，请拆分成多个章节。' : '文件索引过大。请拆分成较小的目录，并在作品目录里放置 comic.json、novel.json 或 video.json。'
  if (Number(response.headers.get('Content-Length')) > maxSize) {
    await response.body?.cancel()
    throw new Error(tooLarge)
  }
  const reader = response.body?.getReader()
  if (!reader) throw new Error('GitHub 返回了空文件，请检查仓库。')
  const decoder = new TextDecoder('utf-8',{fatal:chapter})
  function decodeChunk(data?:Uint8Array) {
    try {return decoder.decode(data,{stream:!!data})}
    catch {throw new Error('正文编码有误，请另存为 UTF-8 的 TXT 或 Markdown 文件。')}
  }
  let total = 0
  let text = ''
  for (;;) {
    const chunk = await reader.read()
    if (chunk.done) break
    total += chunk.value.byteLength
    if (total > maxSize) {
      await reader.cancel()
      throw new Error(tooLarge)
    }
    text += decodeChunk(chunk.value)
  }
  return text + decodeChunk()
}
export async function requestChapter(url:string,signal:AbortSignal,limit=MAX_TEXT) {
  const text=await requestText(url,signal,true,limit,true)
  if (text===null) throw new Error('找不到本章正文，请检查仓库路径、分支和文件名大小写。')
  return validText(text)
}
async function request(url: string, signal: AbortSignal, optional = false, maxSize = MAX_MANIFEST) {
  const text = await requestText(url,signal,optional,maxSize)
  return text === null ? null : json(text)
}
const innerFiles = (paths: string[], dir: string) => dir ?
  paths.filter(p => p.startsWith(dir + '/')).map(p => p.slice(dir.length + 1)) : paths
export function manifestPaths(paths: string[]) {
  return paths.filter(p => /(^|\/)(comic|novel|video)\.json$/.test(p) && !p.split('/').some(dir =>
    dir.startsWith('.') || dir === 'node_modules' || dir === '__MACOSX'))
}
function nested(paths: string[]) {
  return manifestPaths(paths).filter(p=>p.includes('/')).map(p => p.replace(/\/comic\.json$/,''))
}
export async function listRepository(s: RepoSource, signal: AbortSignal) {
  const tree = await request(`https://api.github.com/repos/${s.repo}/git/trees/${encodeURIComponent(s.ref)}?recursive=1`, signal, false, 28 * 1024 * 1024)
  if (!isObject(tree) || !Array.isArray(tree.tree) || tree.truncated) {
    throw new Error('仓库目录不完整，请在作品目录提供 comic.json、novel.json 或 video.json，或直接粘贴清单的链接。')
  }
  const prefix = s.path ? s.path + '/' : ''
  const index = new Map<string,{size?:number;sha?:string}>()
  for (const f of tree.tree) {
    if (f.type !== 'blob' || f.mode === '120000' || typeof f.path !== 'string' || !f.path.startsWith(prefix)) continue
    index.set(f.path.slice(prefix.length),{size:f.size,sha:f.sha})
  }
  if (!index.size) throw new Error('该目录为空或不存在，请检查路径的大小写和分支。')
  return index
}
export async function loadRepo(s: RepoSource, signal: AbortSignal, listed=false): Promise<LibraryWork> {
  if (s.video) {
    const text=await requestText(rawUrl(s,'video.json'),signal)
    return {source:s,key:sourceKey(s),video:parseVideo(json(text!,'video.json')),image:file=>rawUrl(s,file)}
  }
  if (s.file) {
    const body=await requestChapter(rawUrl(s,s.file),signal,MAX_SINGLE)
    return {source:s,key:sourceKey(s),image:()=>'',inferred:true,...splitBook(body,s.file,s.repo.split('/')[0])}
  }
  if (!s.novel) {
    // A missing catalog manuscript is not an invitation to open a different
    // novel or guess a comic from the remaining files in its repository.
    const manifest = await request(rawUrl(s, 'comic.json'), signal, !listed)
    if (manifest !== null) return resolveRemote(s, manifest)
  }
  const novelText=await requestText(rawUrl(s,'novel.json'),signal,true)
  if (novelText!==null) {
    const source={...s,novel:true as const}
    return {source,key:sourceKey(source),novel:parseNovel(json(novelText,'novel.json'),{reading:true}),
      image:file=>rawUrl(source,file),loadText:(path,abort)=>requestChapter(rawUrl(source,path),abort)}
  }
  if (s.novel) throw new Error('没有找到 novel.json。请核对公开仓库、分支和作品目录。')
  const files = [...(await listRepository(s,signal)).keys()]
  if(files.includes('video.json'))return loadRepo({...s,video:true},signal)
  const choices = nested(files)
  if (choices.length > 1) throw new PickDirectory(choices)
  if (choices.length === 1) {
    const source = repoSource(s.repo,s.ref,join(s.path,choices[0]))
    if (source.novel||source.video) return loadRepo(source,signal)
    return resolveRemote(source, await request(rawUrl(source, 'comic.json'), signal))
  }
  let volumes: Volume[] = []
  if (files.includes('studio/volumes.json')) {
    try { volumes = parseVolumes(await request(rawUrl(s, 'studio/volumes.json'), signal, true)) }
    catch (e) { if (signal.aborted) throw e }
  }
  const comic = inferComic(files, (s.path || s.repo).split('/').pop()!, volumes)
  comic.author = s.repo.split('/')[0]
  return { source: s, key: sourceKey(s), comic, image: file => rawUrl(s, file), inferred: true }
}

async function readFile(file: File) {
  if (file.size > MAX_MANIFEST) throw new Error('清单超过 4 MB，请拆分成多部作品。')
  return json(await file.text(),file.name)
}
export function localIndex(files: File[]) {
  const all = new Map<string, File>()
  for (const file of files) {
    const path = file.webkitRelativePath?.split('/').slice(1).join('/') || file.name
    if (path && !path.split('/').some(p => p.startsWith('.') || p === '__MACOSX')) all.set(path, file)
  }
  return all
}
export async function loadLocal(files: File[], dir = ''): Promise<LibraryWork> {
  const root = files[0]?.webkitRelativePath?.split('/')[0] || '本地作品'
  const all = localIndex(files)
  if (!dir && !all.has('comic.json') && !all.has('novel.json') && !all.has('video.json')) {
    const choices = nested([...all.keys()])
    if (choices.length > 1) throw new PickDirectory(choices)
    dir = choices[0] ?? ''
  }
  const explicitVideo=/(^|\/)video\.json$/.test(dir)
  const explicitNovel=/(^|\/)novel\.json$/.test(dir)
  dir=dir.replace(/(^|\/)(novel|comic|video)\.json$/,'')
  const find = (path: string) => all.get(join(dir, path))
  const title = dir.split('/').pop() || root
  const source = { kind: 'local' as const, title, id: crypto.randomUUID() }
  const urls = new Map<string, string>()
  const base = {
    key: sourceKey(source), source, localFile: find,
    image(file:string) {
      const data = find(file)
      if (!data) return 'data:,'
      if (!urls.has(file)) urls.set(file, URL.createObjectURL(data))
      return urls.get(file)!
    },
    release() {
      urls.forEach(url => URL.revokeObjectURL(url))
      urls.clear()
    },
  }
  const requireFile=(file:string)=>{
    const item=find(file)
    if (!item) throw new Error('目录中找不到「'+file+'」。请检查清单与文件名的大小写。')
    return item
  }
  const manifest=find('comic.json')
  const story=find('novel.json')
  const movie=find('video.json')
  if (explicitVideo || (movie&&!manifest&&!story)) {
    const video=parseVideo(await readFile(requireFile('video.json')))
    for(const file of allVideoFiles(video))requireFile(file)
    return {...base,video}
  }
  if (story && (!manifest || explicitNovel)) {
    const novel=parseNovel(await readFile(story))
    if (novel.cover) requireFile(novel.cover)
    for (const path of novelFiles(novel)) requireFile(path)
    return {...base,novel,loadText:path=>readChapterFile(requireFile(path))}
  }
  if (all.size===1 && TEXT.test(files[0].name)) {
    return {...base,inferred:true,...splitBook(await readChapterFile(files[0],MAX_SINGLE),files[0].name)}
  }
  const volumeFile = find('studio/volumes.json')
  const volumes = !manifest && volumeFile ? await readFile(volumeFile).then(parseVolumes, () => []) : []
  const comic = manifest ? parseManifest(await readFile(manifest)) : inferComic(innerFiles([...all.keys()], dir), title, volumes)
  for (const file of [comic.cover, ...comic.chapters.flatMap(ch => ch.pages.map(p => p.src))]) requireFile(file)
  return {...base,comic,inferred:!manifest}
}
