import {
  inferComic, isObject, MAX_MANIFEST, parseManifest, parseVolumes, relative, sourceKey,
  type Book, type Edition, type Position, type RepoSource, type Source, type Volume,
} from './model.ts'

export const PROJECT = 'TheMaJunjian/aimanpost'
export const PROJECT_URL = 'https://github.com/' + PROJECT
export const PUBLIC_URL = 'https://themajunjian.github.io/aimanpost/'
export const example = PROJECT_URL + '/tree/main/public/samples/wind'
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
export function repoSource(repo: string, ref = 'HEAD', path = ''): RepoSource {
  checkRepo(repo)
  ref = ref.trim() || 'HEAD'
  if (ref.length > 255 || /[\s\\~^:?*\[#%]|\.{2}|@\{/.test(ref) ||
      ref.split('/').some(s => !s || s.startsWith('.') || s.endsWith('.') || s.endsWith('.lock'))) {
    throw new Error('分支、标签或提交号格式无效。')
  }
  path = path.replace(/^\/+|\/+$/g, '').replace(/(^|\/)comic\.json$/, '')
  if (path) relative(path, '作品目录')
  return { kind: 'github', repo, ref, path }
}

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
      if (action !== 'tree' && !overridePath && !/(^|\/)comic\.json$/.test(path)) {
        throw new Error('请粘贴作品文件夹或 comic.json 的链接，不能直接打开单张图片。')
      }
    }
  }
  return repoSource(repo.replace(/\.git$/i, ''), overrideRef.trim() || ref, overridePath.trim() || path)
}

export function sourceFromQuery(q: URLSearchParams): Source | undefined {
  if (q.has('repo')) return repoSource(q.get('repo')!, q.get('ref') || 'HEAD', q.get('path') || '')
  if (q.has('sample')) return { kind: 'sample', id: q.get('sample')! }
  if (q.has('local')) return { kind: 'local', id: q.get('local')!, title: '本地漫画' }
}
export function readerLink(source: Source, pos?: Position, base = PUBLIC_URL, edition?: Edition, lite=false) {
  const url = new URL(base)
  url.search = url.hash = ''
  const q = url.searchParams
  if (source.kind === 'github') {
    q.set('repo', source.repo)
    if (source.ref !== 'HEAD') q.set('ref', source.ref)
    if (source.path) q.set('path', source.path)
  } else q.set(source.kind, source.id)
  if (pos) {
    q.set('ch', String(pos.chapter + 1))
    q.set('page', String(pos.page + 1))
  }
  if (edition?.language) {
    q.set('lang', edition.language)
    q.set('images', edition.images ? '1' : '0')
  }
  if (lite && source.kind!=='local') q.set('quality','lite')
  return url.href.replaceAll('%2F', '/')
}
export function introductionLink(source:Source,base=PUBLIC_URL) {
  // The built-in example has a static HTML entry for social previews on GitHub Pages.
  if (source.kind==='sample' && source.id==='fog') return new URL('./fog.html',base).href
  return readerLink(source,undefined,base)
}
export function sourcePage(s: RepoSource) {
  return 'https://github.com/' + s.repo +
    (!s.path && s.ref === 'HEAD' ? '' : '/tree/' + encodePath(join(s.ref, s.path)))
}
export function rawUrl(s: RepoSource, file: string) {
  return 'https://raw.githubusercontent.com/' + s.repo + '/' + encodePath(join(s.ref, s.path, relative(file)))
}
export function resolveRemote(s: RepoSource, data: unknown): Book {
  return { key: sourceKey(s), source: s, comic: parseManifest(data), image: path => rawUrl(s, path) }
}

export class PickDirectory extends Error {
  paths: string[]
  constructor(paths: string[]) {
    super('发现多部作品，请选择要打开的目录。')
    this.paths = paths
  }
}

function json(text: string) {
  try { return JSON.parse(text.replace(/^\uFEFF/, '')) as unknown }
  catch { throw new Error('comic.json 格式有误，请检查双引号、逗号和括号。') }
}
export async function requestText(url: string, signal: AbortSignal, optional = false, maxSize = MAX_MANIFEST) {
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
  const tooLarge = '文件索引过大。请把漫画拆分成较小的目录，并在作品目录里放置 comic.json。'
  if (Number(response.headers.get('Content-Length')) > maxSize) throw new Error(tooLarge)
  const reader = response.body?.getReader()
  if (!reader) throw new Error('GitHub 返回了空文件，请检查仓库。')
  const decoder = new TextDecoder()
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
    text += decoder.decode(chunk.value, { stream: true })
  }
  return text + decoder.decode()
}
async function request(url: string, signal: AbortSignal, optional = false, maxSize = MAX_MANIFEST) {
  const text = await requestText(url,signal,optional,maxSize)
  return text === null ? null : json(text)
}
const innerFiles = (paths: string[], dir: string) => dir ?
  paths.filter(p => p.startsWith(dir + '/')).map(p => p.slice(dir.length + 1)) : paths
function nested(paths: string[]) {
  return paths.filter(p => p.endsWith('/comic.json') && !p.split('/').some(dir =>
    dir.startsWith('.') || dir === 'node_modules' || dir === '__MACOSX')).map(p => p.slice(0, -11))
}
export async function listRepository(s: RepoSource, signal: AbortSignal) {
  const tree = await request(`https://api.github.com/repos/${s.repo}/git/trees/${encodeURIComponent(s.ref)}?recursive=1`, signal, false, 28 * 1024 * 1024)
  if (!isObject(tree) || !Array.isArray(tree.tree) || tree.truncated) {
    throw new Error('仓库目录不完整，请在作品目录提供 comic.json，或直接粘贴清单的链接。')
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
export async function loadRepo(s: RepoSource, signal: AbortSignal): Promise<Book> {
  const manifest = await request(rawUrl(s, 'comic.json'), signal, true)
  if (manifest !== null) return resolveRemote(s, manifest)
  const files = [...(await listRepository(s,signal)).keys()]
  const choices = nested(files)
  if (choices.length > 1) throw new PickDirectory(choices)
  if (choices.length === 1) {
    const source = { ...s, path: join(s.path, choices[0]) }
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
  return json(await file.text())
}
export function localIndex(files: File[]) {
  const all = new Map<string, File>()
  for (const file of files) {
    const path = file.webkitRelativePath?.split('/').slice(1).join('/') || file.name
    if (path && !path.split('/').some(p => p.startsWith('.') || p === '__MACOSX')) all.set(path, file)
  }
  return all
}
export async function loadLocal(files: File[], dir = ''): Promise<Book> {
  const root = files[0]?.webkitRelativePath?.split('/')[0] || '本地漫画'
  const all = localIndex(files)
  if (!dir && !all.has('comic.json')) {
    const choices = nested([...all.keys()])
    if (choices.length > 1) throw new PickDirectory(choices)
    dir = choices[0] ?? ''
  }
  const find = (path: string) => all.get(join(dir, path))
  const title = dir.split('/').pop() || root
  const manifest = find('comic.json')
  const volumeFile = find('studio/volumes.json')
  const volumes = !manifest && volumeFile ? await readFile(volumeFile).then(parseVolumes, () => []) : []
  const comic = manifest ? parseManifest(await readFile(manifest)) : inferComic(innerFiles([...all.keys()], dir), title, volumes)
  for (const file of [comic.cover, ...comic.chapters.flatMap(ch => ch.pages.map(p => p.src))]) {
    if (!find(file)) throw new Error(`目录中找不到「${file}」。请检查清单与文件名的大小写。`)
  }
  const source = { kind: 'local' as const, title, id: crypto.randomUUID() }
  const urls = new Map<string, string>()
  return {
    key: sourceKey(source), source, comic, inferred: !manifest, localFile: find,
    image(file) {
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
}
