import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync,existsSync,readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { unzipSync } from 'fflate'
import { blocksOf, describeWork, initialPlace, MAX_TEXT, novelFiles, novelLanguages, parseNovel, readChapterFile, splitBook } from '../src/novel.ts'
import { loadLocal, loadRepo, novelLink, parseRepo, PickDirectory, rawUrl, readerLink, repoSource, sourceFromQuery, sourcePage } from '../src/sources.ts'
import { sourceKey } from '../src/model.ts'
import { inspectNovel, looksLikeNovel } from '../src/novelChecks.ts'
import { checkTarget, folderTarget, repairRequest, roots, sourceFor } from '../src/checkInputs.ts'
import { inspectDirectory } from '../scripts/check-comic.mjs'
import { catalogEntry, buildCatalog } from '../scripts/catalog.mjs'
import { arrange, novelPackage, packNovel } from '../src/novelExport.ts'

const minimal={title:'夜航',chapters:['第一章.txt']}
const text=JSON.stringify(minimal)
const source=repoSource('author/books','writing/v2','书/夜雨/novel.json')
const fixture={title:'星图',author:'柳',description:'城市里的星光',status:'ongoing',tags:['奇幻'],language:'zh-Hans',
  chapters:[{id:'ship',title:'远行',src:'第一章.md',translations:{en:{src:'en/01.txt',title:'Journey'}}},{id:'sea',src:'第二章.txt'}]}
const novel=parseNovel(fixture)
const query=s=>new URLSearchParams(s)
const signal=()=>new AbortController().signal
function file(name,body='开头\n正文') {
  return Object.assign(new File([body],name.split('/').pop()),{webkitRelativePath:'root/'+name})
}
const settings=()=>({decode:false,signal:signal(),progress(){}})
test('novel v1 handles short forms, stable IDs, author support and chapter translations',()=>{
  const parsed=parseNovel(minimal)
  assert.equal(parsed.chapters[0].id,'第一章.txt')
  assert.equal(parsed.cover,'')
  assert.equal(parsed.chapters[0].title,'第 1 章')
  assert.deepEqual(novelFiles(novel),['第一章.md','en/01.txt','第二章.txt'])
  assert.deepEqual(novelLanguages(novel),['en'])
  assert.equal(novel.chapters[0].translations.en.title,'Journey')
  assert.deepEqual(parseNovel({...fixture,support:{kofi:'https://ko-fi.com/user'}}).support,{kofi:'https://ko-fi.com/user'})
  assert.equal(parseNovel({...fixture,support:{kofi:'https://invalid.example/user'}}).support,undefined)
  assert.equal(looksLikeNovel(text),true)
  assert.equal(looksLikeNovel('{"chapters":[{"pages":["01.png"]}]}'),false)
  assert.equal(looksLikeNovel('{'),false)
})
test('untrusted manifests cannot escape their folder or inject a fetch URL',()=>{
  for(const src of ['../a.txt','/a.txt','https://e.invalid/book.md','folder//text.txt','bad.svg','a\\b.md','a/../b.md','a\u202e.txt','a\u0000.md','a.html']) {
    assert.throws(()=>parseNovel({...minimal,chapters:[src]}))
    assert.throws(()=>parseNovel({...minimal,chapters:[{src:'safe.md',translations:{en:src}}]}))
  }
  for(const patch of [{version:2},{status:'out'},{title:''},{chapters:[]},{cover:'https://e.invalid/a.jpg'},
    {language:'bad_lang'},{tags:[1]},{chapters:['a.md','a.md']},{chapters:[{id:'x',src:'a.txt'},{id:'x',src:'b.txt'}]},
    {chapters:[{src:'a.txt',translations:{en:'b.txt',EN:'c.txt'}}]},
    {chapters:[{src:'a.txt',translations:{'zh-hans':'b.txt'}}]}]) assert.throws(()=>parseNovel({...fixture,...patch}))
  assert.ok(rawUrl(source,'%2e%2e/a.md').endsWith('/%252e%252e/a.md'))
})
test('novel links survive branch names, spaces, UTF-8, a single blob, root and mixed-format repositories',()=>{
  assert.deepEqual(source,{kind:'github',repo:'author/books',ref:'writing/v2',path:'书/夜雨',novel:true})
  assert.notEqual(sourceKey(source),sourceKey(repoSource(source.repo,source.ref,source.path)))
  const single=parseRepo('https://github.com/author/books/blob/main/docs/夜%20雨%2B%23.md')
  assert.equal(single.file,'夜 雨+#.md')
  assert.equal(single.path,'docs')
  assert.match(sourcePage(single),/blob\/main\/docs\/.*%2B%23\.md/)
  for (const s of [source,single,parseRepo('https://raw.githubusercontent.com/author/story/HEAD/novel.json'),repoSource('author/story','main','book.txt')]) {
    assert.equal(s.novel,true)
    const url=new URL(readerLink(s))
    assert.deepEqual(sourceFromQuery(url.searchParams),s)
    assert.equal(url.searchParams.get('format'),'novel')
  }
  const position={chapter:0,paragraph:17,offset:0,language:'en'}
  const url=new URL(novelLink({source,novel},position))
  assert.equal(url.searchParams.get('id'),'ship')
  assert.equal(url.searchParams.get('p'),'18')
  assert.equal(url.searchParams.has('page'),false)
  assert.deepEqual(initialPlace(novel,url.searchParams),position)
  assert.deepEqual(initialPlace({...novel,chapters:novel.chapters.toReversed()},url.searchParams),{...position,chapter:1})
  const mark={src:'sea',chapter:0,paragraph:12,offset:0.3,edition:{language:'en'}}
  assert.deepEqual(initialPlace(novel,query(''),mark),{chapter:1,paragraph:12,offset:0.3,language:'en'})
  assert.deepEqual(initialPlace(novel,query('ch=1&lang=bogus&p=-2'),mark),{chapter:0,paragraph:0,offset:0,language:''})
})
test('a new release resumes after the last completed chapter and never skips a newly shared link',()=>{
  const finished={src:'sea',chapter:1,paragraph:122,offset:0.9,edition:{language:'en'},finished:true}
  const updated=parseNovel({...fixture,chapters:['序章.txt',...fixture.chapters,'第三章.txt']})
  assert.deepEqual(initialPlace(updated,query(''),finished),{chapter:3,paragraph:0,offset:0,language:'en'})
  assert.equal(initialPlace(updated,query('ch=2&id=ship'),finished).chapter,1)
  assert.equal(initialPlace(novel,query(''),finished).chapter,1)
  assert.equal(initialPlace({...novel,status:'completed'},query(''),finished).chapter,0)
  const local=novelLink({source:{kind:'local',id:'123'},novel},{chapter:1,paragraph:2,language:''})
  assert.doesNotMatch(local,/sea|id=/)
})
test('read-only GitHub imports fetch only the manifest then requested text and omit all credentials',async t=>{
  const urls=[]
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(options.credentials,'omit')
    assert.equal(options.referrerPolicy,'no-referrer')
    assert.ok(options.signal)
    urls.push(url)
    if(url.endsWith('/comic.json'))return new Response('',{status:404})
    if(url.endsWith('/novel.json'))return Response.json(fixture)
    if(url.endsWith('/en/01.txt'))return new Response('A boat sets out.')
    return new Response('',{status:404})
  })
  const work=await loadRepo(source,signal())
  assert.equal(urls.length,1)
  assert.equal(work.novel.title,'星图')
  assert.equal(describeWork(work).count,2)
  assert.equal(describeWork(work).novel,true)
  assert.equal(await work.loadText('en/01.txt',signal()),'A boat sets out.')
  assert.equal(urls.length,2)
  await assert.rejects(work.loadText('missing.txt',signal()),/找不到本章/)
  const generic=await loadRepo(repoSource(source.repo,source.ref,source.path),signal())
  assert.equal(generic.key,work.key)
  assert.ok(urls.every(u=>u.startsWith('https://raw.githubusercontent.com/author/books/')))
})
test('a lone public markdown or text file opens directly without archive or repository listing',async t=>{
  const get=t.mock.method(globalThis,'fetch',async url=>{
    assert.ok(url.endsWith('/main/book.md'))
    return new Response('# 星图\n## 第一章\n甲\n## 第二章\n乙')
  })
  const book=await loadRepo(repoSource('a/b','main','book.md'),signal())
  assert.equal(book.novel.title,'星图')
  assert.equal(book.novel.chapters.length,2)
  assert.equal(await book.loadText(book.novel.chapters[1].src,signal()),'乙')
  assert.equal(get.mock.calls.length,1)
})
test('a repository can contain several comics and novels without cross-reading them',async t=>{
  t.mock.method(globalThis,'fetch',async url=>url.includes('api.github.com')?
    Response.json({tree:['风/comic.json','信/novel.json','.private/novel.json'].map(path=>({path,type:'blob'}))}):
    new Response('',{status:404}))
  await assert.rejects(loadRepo(repoSource('a/b'),signal()),e=>e instanceof PickDirectory && e.paths.join(',')==='风,信/novel.json')
  const files=[file('风/comic.json','{}'),file('信/novel.json',text),file('信/第一章.txt')]
  await assert.rejects(loadLocal(files),PickDirectory)
  const book=await loadLocal(files,'信/novel.json')
  assert.equal(book.novel.title,'夜航')
  assert.deepEqual(roots(folderTarget(files)),['信','风'])
  const target={kind:'repository',source:repoSource('a/b'),index:folderTarget(files).index}
  assert.equal(sourceFor(target,'信').novel,true)
  assert.equal((await loadLocal([file('story.txt','第一章 甲\n风\n第二章 乙\n雨')])).novel.chapters.length,2)
})
test('Markdown is text-only, preserves literal HTML, safely splits headings and rejects bad encodings',async()=>{
  const blocks=blocksOf('# 远行\n\n## 一\n正文\n> 信纸\n***\n<img src="https://example.invalid">','x.md','远行')
  assert.deepEqual(blocks.map(b=>b.kind),['heading','text','quote','break','text'])
  assert.equal(blocks.at(-1).text,'<img src="https://example.invalid">')
  assert.equal(blocksOf('> 引文','x.txt')[0].kind,'text')
  assert.throws(()=>blocksOf(' \r\n ','x.md'),/空/)
  assert.throws(()=>blocksOf('version https://git-lfs.github.com/spec/v1','x.txt'),/LFS/)
  assert.throws(()=>blocksOf('\u0000foo','x.txt'),/二进制/)
  await assert.rejects(readChapterFile(file('text.txt',Uint8Array.of(255,255))),/UTF-8/)
  await assert.rejects(readChapterFile(file('big.md','x'.repeat(MAX_TEXT+1))),/2 MB/)
  const double=splitBook('# 书名\n## 第一卷\n## 初次见面\n天亮了。\n## 单独一行','book.md')
  assert.match(await double.loadText('1.md'),/第一卷.*\n天亮了。.*\n## 单独一行/)
  assert.equal(double.novel.chapters[0].title,'初次见面')
  const prose=splitBook('第一章 阳光\r\n有一封信。\r\n第二章 月亮\r\n船到了。','我的故事.txt')
  assert.equal(prose.novel.title,'我的故事')
  assert.equal(prose.novel.chapters.length,2)
  assert.equal(await prose.loadText('2.txt'),'船到了。')
})
test('checker validates paths, Unicode case, unknown fields, support, translation gaps and private extras',async()=>{
  const rules={scope:'manifest',text:JSON.stringify(fixture)}
  const partial=inspectNovel(rules).report
  assert.equal(partial.ok,true)
  assert.equal(partial.languages[0].missing,1)
  assert.equal(inspectNovel({...rules,strict:true}).report.ok,false)
  assert.equal(inspectNovel({...rules,required:[{code:'en',kind:'text'}]}).report.ok,false)
  assert.equal(inspectNovel({...rules,requireTrailer:true}).report.ok,false)
  assert.equal(inspectNovel({...rules,text:'{"title":"x","title":"y"}'}).report.issues[0].code,'duplicate_key')
  assert.equal(inspectNovel({...rules,text:JSON.stringify({...minimal,support:{kofi:'https://evil.invalid'}})}).report.ok,false)
  const report=await checkTarget(folderTarget([
    file('novel.json',JSON.stringify({...fixture,draft:'私稿内容'})),file('第一章.md',' '),file('en/01.TXT'),file('私稿.txt','未公开')]),'',
    {...settings(),release:true})
  for (const code of ['invalid_text','path_case','missing_text_file','extra_files','extra_fields','translation_gap']) {
    assert.ok(report.issues.some(i=>i.code===code),code)
  }
  assert.match(repairRequest(report),/NOVEL_PROMPT.txt/)
  assert.match(repairRequest(report),/check-novel.mjs/)
  assert.doesNotMatch(repairRequest(report),/私稿内容|未公开|私稿.txt/)
  assert.equal((await checkTarget(folderTarget([file('Novel.json',text)]),'',settings())).issues[0].suggestion,'novel.json')
})
test('novel starter and catalog contain no manuscript in public metadata, and the extracted starter passes release checks',async()=>{
  const ids=readdirSync('public/samples').filter(id=>existsSync('public/samples/'+id+'/novel.json'))
  assert.deepEqual(ids.sort(),['stars','wind-text'])
  for (const id of ids) {
    const {novel,report}=inspectDirectory('public/samples/'+id,{strict:true})
    assert.equal(report.ok,true)
    assert.equal(novel.chapters.length,3)
    assert.ok(novel.cover)
    assert.equal(novel.status,'completed')
  }
  const entry=catalogEntry(source,JSON.stringify(fixture),'2026-12-16')
  assert.equal(entry.novel,true)
  assert.deepEqual(entry.translations,['en'])
  assert.ok(!('chapters' in entry))
  const catalog=buildCatalog({version:1,works:[{...entry,featured:true}]})
  assert.equal(catalog.works[0].source.novel,true)
  const files=unzipSync(readFileSync('public/kit/novel-template.zip'))
  const checker=files['tools/check-novel.mjs']
  const digest=createHash('sha256').update(checker).digest('hex')
  assert.equal(Buffer.from(files['tools/check-novel.mjs.sha256']).toString().split(' ')[0],digest)
  const released=Object.entries(files).filter(([name])=>name.startsWith('release/')).map(([name,data])=>file(name.slice(8),data))
  const result=await checkTarget(folderTarget(released),'',{...settings(),strict:true,release:true,required:[{code:'en',kind:'text'}]})
  assert.equal(result.ok,true)
  assert.equal(result.summary.checkedFiles,7)
})
test('the local author tool can build a private preview and a clean ZIP without including source filenames',async()=>{
  const {chapters}=await arrange([file('第10章.txt','晚安。'),file('第2章.md','# 早晨\n起床。')],true)
  assert.equal(chapters[0].title,'早晨')
  const book=await novelPackage({title:'小城',author:'夏',status:'completed',description:'测试',tags:'治愈，奇幻',language:'zh-Hans'},chapters)
  const release=unzipSync(new Uint8Array(await (await packNovel(book.files)).arrayBuffer()))
  assert.deepEqual(Object.keys(release).sort(),['release/chapters/ch-0001.md','release/chapters/ch-0002.txt','release/novel.json'])
  const work=await loadLocal(book.files)
  assert.deepEqual(work.novel.tags,['治愈','奇幻'])
  assert.equal(work.novel.title,'小城')
  assert.equal(work.novel.chapters[0].title,'早晨')
  assert.ok((await work.loadText(work.novel.chapters[1].src,signal())).includes('晚安'))
})
