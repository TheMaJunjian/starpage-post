import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { strFromU8, unzipSync } from 'fflate'
import { createOffline } from '../src/offline.ts'
import { externalCount, offlinePlan, packageName } from '../src/offlinePlan.ts'
import { imagePaths, parseManifest } from '../src/model.ts'
import { parseLite } from '../src/lite.ts'
import { parseNovel, splitBook } from '../src/novel.ts'
import { parseVideo } from '../src/video.ts'
import { loadLocal } from '../src/sources.ts'
import { audioFiles } from '../src/audioFiles.ts'

const parse={comic:parseManifest,novel:parseNovel,video:parseVideo}
const make=(id,kind='comic')=>{
  const dir='public/samples/'+id+'/'
  return {source:{kind:'sample',id},key:'sample/'+id,image:src=>dir+src,
    [kind]:parse[kind](JSON.parse(readFileSync(dir+kind+'.json','utf8')))}
}
const lite=async(book)=>{
  const dir='public/lite/'+book.source.id+'/'
  return parseLite(JSON.parse(readFileSync(dir+'lite.json','utf8')),book.comic,p=>dir+p)
}
const fetchLocal=t=>{
  const urls=[]
  t.mock.method(globalThis,'fetch',async(url,opt)=>{
    assert.equal(opt.redirect,'error')
    assert.equal(opt.credentials,'omit')
    assert.equal(opt.referrerPolicy,'no-referrer')
    assert.match(url,/^public\/(samples|lite)\/[a-z-]+\//)
    urls.push(url)
    return new Response(readFileSync(url))
  })
  return urls
}
const archive=async(book,images)=>{
  const records=[]
  const file=await createOffline(book,images,new AbortController().signal,v=>records.push(v))
  assert.equal(records.at(-1).done,records.at(-1).total)
  const zip=unzipSync(new Uint8Array(await file.arrayBuffer()))
  for(const path of Object.keys(zip))assert.match(path,/^(?:index\.html|(?:novel|comic|video)\.json|assets\/\d+\.[a-z0-9]+|read\/(?:ch-\d+|\d+-text)\.html)$/)
  for(const path in zip)if(path.endsWith('.html')){
    const text=strFromU8(zip[path])
    assert.doesNotMatch(text,/<script|<iframe|<object|(?:href|src)="(?:http|data|javascript)/i)
    for(const [,link] of text.matchAll(/(?:src|href)="([^"#]+)/g)){
      const relative=(path.startsWith('read/')&&!link.startsWith('../')?'read/':'')+link.replace(/^\.\.\//,'')
      assert.ok(zip[relative],path+' points to a file outside this work: '+link)
    }
  }
  return zip
}
const reopen=async entries=>{
  const files=Object.entries(entries).map(([path,data])=>{
    const file=new File([data],path.split('/').at(-1))
    Object.defineProperty(file,'webkitRelativePath',{value:'offline/'+path})
    return file
  })
  return loadLocal(files)
}

test('a lite archive has all artwork, layers and voices, no original image requests, and can be opened locally',async t=>{
  const urls=fetchLocal(t)
  const book=make('ferry')
  const original=JSON.stringify(book.comic)
  const images=await lite(book)
  const zip=await archive(book,images)
  assert.equal(JSON.stringify(book.comic),original)
  assert.equal(urls.length,new Set(urls).size)
  assert.ok(urls.some(p=>p.endsWith('.wav')))
  assert.ok(urls.filter(p=>!p.endsWith('.wav')).every(p=>p.startsWith('public/lite/ferry/')))
  const local=await reopen(zip)
  assert.equal(local.comic.lite,false)
  for(const path of [...imagePaths(local.comic),...audioFiles(local.comic)])assert.ok(local.localFile(path))
  assert.equal(audioFiles(local.comic).length,audioFiles(book.comic).length)
  assert.equal(local.comic.chapters[0].pages[0].dialogue.lines[0].text,book.comic.chapters[0].pages[0].dialogue.lines[0].text)
})
for(const [id,kind] of [['wind','comic'],['fog','comic'],['tide','comic'],['beacon','video'],['stars','novel'],['wind-text','novel']]){
  test('one offline ZIP contains exactly the resources used by '+id+' and local chapter navigation',async t=>{
    const urls=fetchLocal(t)
    const book=make(id,kind)
    const zip=await archive(book)
    const local=await reopen(zip)
    assert.equal(local[kind].title,book[kind].title)
    assert.ok(urls.every(u=>u.startsWith('public/samples/'+id+'/')))
    assert.equal(urls.length,new Set(urls).size)
    for(const file of offlinePlan(book).files)assert.deepEqual(Buffer.from(zip[file.name]),readFileSync(file.url))
    if(id==='beacon'){
      assert.equal(local.video.chapters.length,2)
      assert.equal(Object.keys(local.video.chapters[0].subtitles).length,2)
    }
    if(id==='tide')assert.equal(local.comic.chapters[0].pages[0].clips[0].lineId,'reply')
    if(kind==='novel')assert.match(await local.loadText(local.novel.chapters[0].src),/\S/)
  })
}

test('only work files are included, even if untrusted text and filenames look like paths or HTML',async t=>{
  const malicious='</title><script>alert("test")</script>'
  const example=splitBook('# '+malicious+'\n## 标题\n<img src="https://not.example/">\n\n下面还有一句。','book.md')
  const book={...make('stars','novel'),...example,inferred:true}
  assert.doesNotMatch(packageName(book,false),/[<>:"/\\|?*]/)
  t.mock.method(globalThis,'fetch',()=>{throw Error('no network for virtual chapters')})
  const zip=await archive(book)
  assert.match(strFromU8(zip['index.html']),/&lt;script&gt;/)
  assert.match(strFromU8(zip['read/ch-1.html']),/&lt;img src=/)
  const comic=make('wind')
  comic.comic.cover='../other/hidden.jpg'
  assert.throws(()=>offlinePlan(comic),/相对路径/)
  assert.throws(()=>offlinePlan({...book,source:{kind:'local'}}),/本机作品/)
})

test('a movie on a third-party host is explicitly marked online-only and never fetched by downloads',async t=>{
  const urls=fetchLocal(t)
  const book=make('beacon','video')
  book.video.chapters[0].src='https://cdn.example.test/remote.mp4'
  assert.equal(externalCount(book),1)
  const zip=await archive(book)
  assert.match(strFromU8(zip['index.html']),/1 个外站/)
  assert.match(strFromU8(zip['read/ch-1.html']),/外站/)
  assert.deepEqual(urls.filter(url=>url.endsWith('.mp4')),['public/samples/beacon/dawn.mp4'])
  assert.ok(urls.every(url=>!url.includes('remote.mp4')))
  const local=await reopen(zip)
  assert.equal(local.video.chapters[0].src,book.video.chapters[0].src)
})

test('missing, substituted and oversized resources fail without a ZIP or a fallback to original artwork',async t=>{
  const book=make('wind'),images=await lite(book)
  const urls=[]
  let broken='404'
  t.mock.method(globalThis,'fetch',async url=>{
    urls.push(url)
    if(broken==='404')return new Response('missing',{status:404})
    if(broken==='large')return new Response('file',{headers:{'Content-Length':1e10}})
    const bytes=readFileSync(url)
    bytes[bytes.length-1]^=1
    return new Response(bytes)
  })
  await assert.rejects(archive(book,images),/404/)
  broken='large'
  await assert.rejects(archive(book,images),/超出/)
  broken='hash'
  await assert.rejects(archive(book,images),/摘要/)
  images.delete(book.comic.cover)
  await assert.rejects(archive(book,images),/不完整/)
  assert.ok(urls.every(p=>p.startsWith('public/lite/')))
})

test('direct disk output commits only a complete ZIP, and a cancelled download aborts the stream',async t=>{
  fetchLocal(t)
  const output=[]
  let commits=0,cancels=0
  const target=()=>new WritableStream({write(b){output.push(b)},close(){commits++},abort(){cancels++}}).getWriter()
  const book=make('tide')
  const task=new AbortController()
  await createOffline(book,undefined,task.signal,()=>{},target())
  assert.ok(unzipSync(Buffer.concat(output))['comic.json'])
  assert.equal(commits,1)
  await assert.rejects(createOffline(book,undefined,task.signal,v=>{if(v.done>0)task.abort()},target()),{name:'AbortError'})
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(commits,1)
  assert.equal(cancels,1)
})
