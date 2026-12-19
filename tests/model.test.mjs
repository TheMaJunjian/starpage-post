import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { adjacent, inferComic, parseManifest, parseVolumes, positionFor, resumePosition, serialize, sourceKey } from '../src/model.ts'
import { loadLocal, loadRepo, parseRepo, PickDirectory, rawUrl, readerLink, repoSource, sourceFromQuery } from '../src/sources.ts'
import { checkComic } from '../scripts/check-comic.mjs'

const wind = JSON.parse(readFileSync('public/samples/wind/comic.json', 'utf8'))
const book = parseManifest(wind)
const stable = { chapter: 0, page: 0 }
test('all demo manifests, covers and page signatures', () => {
  const samples = readdirSync('public/samples').filter(id=>existsSync('public/samples/'+id+'/comic.json'))
  assert.deepEqual(samples.sort(), ['ferry','ferry-pages','fog','mountain','neon','orbit','printed','tanuki','tide','wind'])
  for (const id of samples) {
    const { comic, count, duplicates } = checkComic('public/samples/' + id)
    assert.equal(duplicates, 0)
    if(id==='tide')assert.equal(count,1)
    else assert.ok(count > 1)
    assert.equal(!!comic.trailer,id==='fog')
    const assets = id==='tide'?['sheet']:id==='ferry' ? ['pier','people','tickets','harbor','deck','dusk','morning','hesitate','invite'] :
      id==='printed'?['ch01/001','ch01/002','ch03/002']:id==='ferry-pages'?['pier','hesitate','invite']:comic.trailer?['poster']:['banner','banner-1440','thumb']
    for (const art of assets) {
      assert.equal(readFileSync('public/samples/' + id + '/' + art + '.webp').subarray(8,12).toString(), 'WEBP')
    }
    assert.deepEqual(parseManifest(JSON.parse(serialize(comic))), comic)
  }
})
test('minimal manifest uses the first page as cover and supplies optional defaults', () => {
  const c = parseManifest({title:'  漫画  ', chapters:[{pages:['1.JPG', '2.avif']}]})
  assert.equal(c.cover,'1.JPG')
  assert.equal(c.title, '漫画')
  assert.equal(c.direction,'ltr')
  assert.equal(c.mode, 'paged')
  assert.equal(c.chapters[0].title, '第 1 话')
})
test('reject unsupported versions, empty chapters, malformed tags, oversized page lists, and non-images', () => {
  for (const value of [null, [], {}, {...wind, title:'  '}, {...wind,version:2}, {...wind,tags:'奇幻'},
    {...wind,mode:'strip'}, {...wind,direction:'auto'}, {...wind,chapters:[]}, {...wind,chapters:[{pages:[]}]},
    {...wind,chapters:[{pages:new Array(20001).fill('a.jpg')}]}, {...wind,cover:'abc.txt'}]) {
    assert.throws(() => parseManifest(value))
  }
  for (const src of ['https://test.invalid/img.png','../a.png', '/a.png', 'a/b/../x.gif', 'folder\\a.png',
    'a/./x.jpg', 'a//x.jpg', 'data:image/png', 'a.html', 'logo.svg', 'dir\n/name.png', 'a/../../b.jpg']) {
    assert.throws(()=>parseManifest({...wind,chapters:[{pages:[src]}]}))
  }
})
test('auto-detection sorts by number, retains bonus and excludes drafts and cover', () => {
  const c = inferComic(['logo.png', 'comic/10.jpg','comic/2.jpg', 'bonus/1.png','studio/image.png','README.jpg',
    'comic/.ignored.png','comic/cover.jpg','cover.jpg', 'comic/drafts/6.jpg','comic/001.jpg'], 'test')
  assert.equal(c.cover,'cover.jpg')
  assert.deepEqual(c.chapters.map(ch=>ch.title), ['正篇','番外'])
  assert.deepEqual(c.chapters[0].pages.map(page=>page.src), ['comic/001.jpg','comic/2.jpg','comic/10.jpg'])
  assert.throws(()=>inferComic(['README.md','thumb.png','studio/01.jpg'], 'test'))
})
test('chapter directories and missing page numbers in a volume table', () => {
  const c = inferComic(['comic/009.webp','comic/001.webp','comic/003.webp','comic/005.webp','bonus/02.webp'],
    'book', parseVolumes([[8,'第三卷'],[1,'第一卷'],[4,'第二卷'],[13,'空卷'],['x','oops']]))
  assert.deepEqual(c.chapters.map(ch=>[ch.title,ch.pages.length]), [['第一卷',2],['第二卷',1],['第三卷',1],['番外',1]])
  const other = inferComic(['ch10/1.webp','ch2/3.webp','ch2/2.webp','ch1/1.webp'],'book')
  assert.deepEqual(other.chapters.map(ch=>ch.title),['ch1','ch2','ch10'])
})
test('next, previous, clamping, and progress anchored to a filename after reordering', () => {
  assert.equal(adjacent(book,stable,-1),undefined)
  assert.deepEqual(adjacent(book,{chapter:0,page:1},1),{chapter:1,page:0})
  assert.deepEqual(adjacent(book,{chapter:1,page:0},-1),{chapter:0,page:1})
  assert.equal(adjacent(book,{chapter:2,page:1},1), undefined)
  assert.deepEqual(positionFor(book,{chapter:-1,page:999}),{chapter:0,page:1})
  assert.deepEqual(positionFor(book,{chapter:NaN,page:.6}),stable)
  assert.deepEqual(positionFor(book,{...stable,src:'ch03/002.webp'}),{chapter:2,page:1})
})
test('address and share links round trip, including spaces, Unicode and hash signs', () => {
  const def = repoSource('user/books')
  for (const link of ['user/books','https://github.com/user/books.git', 'github.com/user/books/','https://github.com/user/books?tab=readme']) {
    assert.deepEqual(parseRepo(link),def)
  }
  const expected = repoSource('user/books','main','故事/第 1 卷')
  for (const link of ['https://github.com/user/books/tree/main/故事/第%201%20卷/',
    'https://github.com/user/books/blob/main/故事/第%201%20卷/comic.json?raw=1',
    'https://raw.githubusercontent.com/user/books/refs/heads/main/故事/第%201%20卷/comic.json']) {
    assert.deepEqual(parseRepo(link), expected)
  }
  const advanced = parseRepo('https://github.com/user/books/tree/edit/new/漫画','edit/new')
  assert.equal(advanced.ref,'edit/new')
  assert.equal(advanced.path,'漫画')
  assert.equal(sourceKey(repoSource('USER/books')),sourceKey(def))
  for (const src of [def,expected,advanced,{kind:'sample',id:'wind'},repoSource('user/books','v2','A# &+%')]) {
    const url = new URL(readerLink(src,{chapter:4,page:5}))
    assert.equal(url.searchParams.get('page'),'6')
    assert.equal(url.searchParams.get('ch'),'5')
    assert.deepEqual(sourceFromQuery(url.searchParams),src)
  }
  assert.equal(rawUrl(def,'卷 1/#20?.jpg'), 'https://raw.githubusercontent.com/user/books/HEAD/%E5%8D%B7%201/%2320%3F.jpg')
})
test('a serialized comic continues after the old ending when the creator adds pages', () => {
  const mark = {chapter:0, page:1, src:'ch01/002.webp', finished:true}
  assert.deepEqual(resumePosition(book,mark), {chapter:1, page:0})
  assert.deepEqual(resumePosition({...book,chapters:[book.chapters[0]]},mark),stable)
  assert.deepEqual(resumePosition(book,{...mark,finished:false}), {chapter:0,page:1})
})
test('unrelated hosts and ambiguous addresses are rejected before networking', () => {
  for (const address of ['user/..','https://github.com.evil.invalid/a/b', 'https://a:b@github.com/c/d',
    'https://github.com/user/repo/blob/main/1.jpg','file:///tmp/a/b','https://github.com/a/b/issues',
    'a/b/c','not an address', 'https://github.com/a/b/tree/master/a%2F..%2Fb']) {
    assert.throws(()=>parseRepo(address))
  }
  assert.throws(()=>repoSource('a/b','../main'))
  assert.throws(()=>repoSource('a/b','main','a/../b'))
})
function file(path, data = '') {
  return Object.assign(new File([data],path.split('/').pop()), {webkitRelativePath:'shelf/' + path})
}
test('local selection, single subdirectory, missing files, and exact names', async () => {
  const data = {title:'本地书',chapters:[{pages:['1.jpg']}]}
  const manifest = file('book/comic.json', JSON.stringify(data))
  await assert.rejects(loadLocal([manifest,file('book/1.JPG')]),/找不到/)
  const local = await loadLocal([manifest,file('book/1.jpg')])
  assert.equal(local.comic.title, '本地书')
  const blob = local.image('1.jpg')
  assert.match(blob,/^blob:/)
  assert.equal(blob,local.image('1.jpg'))
  local.release()
  await assert.rejects(loadLocal([manifest,file('second/comic.json')]),PickDirectory)
  const volumes = await loadLocal([file('studio/volumes.json','[[1,"开头"],[4,"尾声"]]'),file('comic/1.png'),file('comic/7.jpg')])
  assert.equal(volumes.comic.chapters[1].title,'尾声')
})
test('remote manifest requires only one metadata request, never credentials', async t => {
  const get = t.mock.method(globalThis,'fetch',async (url,init)=>{
    assert.equal(init.credentials,'omit')
    assert.equal(url,'https://raw.githubusercontent.com/me/work/HEAD/comic.json')
    return Response.json(wind)
  })
  const result = await loadRepo(repoSource('me/work'), new AbortController().signal)
  assert.equal(get.mock.calls.length,1)
  assert.equal(result.comic.title,wind.title)
})
test('missing manifest falls back to tree, supports multiple works, refuses truncated indexes', async t => {
  const source = repoSource('me/books','main','art')
  let paths = ['art/ch1/02.jpg','art/ch1/01.jpg','unrelated/3.jpg']
  let truncated = false
  const load = () => loadRepo(source, new AbortController().signal)
  t.mock.method(globalThis, 'fetch', async url=>{
    if (url.endsWith('art/comic.json') || url.endsWith('art/novel.json')) return new Response('',{status:404})
    if (url.startsWith('https://api.github.com/')) return Response.json({tree:paths.map(path=>({path,type:'blob'})),truncated})
    return Response.json(wind)
  })
  const direct = await load()
  assert.equal(direct.comic.chapters.length, 1)
  assert.equal(direct.comic.cover, 'ch1/01.jpg')
  paths = ['art/one/comic.json']
  assert.equal((await load()).source.path, 'art/one')
  paths.push('art/two/comic.json')
  await assert.rejects(load(), e=>e instanceof PickDirectory && e.paths.join(',')==='one,two')
  truncated = true
  await assert.rejects(load(),/不完整/)
})
test('network and JSON errors have clear recovery messages', async t => {
  const load = () => loadRepo(repoSource('me/book'), new AbortController().signal)
  let code = 429
  t.mock.method(globalThis,'fetch', async ()=>new Response('invalid json',{status:code}))
  await assert.rejects(load(),/限制/)
  code = 404
  await assert.rejects(load(),/私有作品/)
  code = 200
  await assert.rejects(load(),/格式有误/)
})
