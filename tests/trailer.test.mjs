import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, readFileSync, mkdirSync, rmSync, writeFileSync} from 'node:fs'
import {join, dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {unzipSync} from 'fflate'
import {inspectComic} from '../src/checks.ts'
import {commandFor, repairRequest} from '../src/checkInputs.ts'
import {loadLocal, repoSource, readerLink} from '../src/sources.ts'
import {imagePaths, parseManifest, serialize, describe} from '../src/model.ts'
import {prepareVolume,createArchive} from '../src/publish.ts'
import {destinationName, filmStatus, releaseText, trailerLabel, trailerPitch} from '../src/trailer.ts'

const root='public/samples/fog/'
const raw=JSON.parse(readFileSync(root+'comic.json','utf8'))
const comic=parseManifest(raw)
const t=comic.trailer
const reportFor=(object,settings={})=>inspectComic({scope:'manifest',text:JSON.stringify(object),...settings}).report

test('the static film share entry gives readers and social previews the same spoiler-free introduction',()=>{
  const html=readFileSync('fog.html','utf8')
  const summary='虚构电影 · AI 生成 · 暂无正片。'+raw.description
  for(const tag of ['name="description"','property="og:description"']){
    assert.ok(html.includes(tag+' content="'+summary+'"'))
  }
  assert.ok(!html.includes('samples/wind') && !html.includes('下一站，白鹭湾'))
})

test('trailer metadata and the three translated pages round-trip without affecting ordinary comics',()=>{
  assert.equal(trailerLabel(t),'虚构电影 · AI 生成 · 暂无正片')
  assert.equal(comic.chapters[0].pages.length,3)
  assert.ok(comic.chapters[0].pages.every(p=>p.text && p.alt && p.translations.en.text))
  assert.deepEqual(parseManifest(JSON.parse(serialize(comic))),comic)
  assert.equal(reportFor(raw,{requireTrailer:true}).ok,true)
  const {trailer,...regular}=raw
  assert.equal(reportFor(regular).ok,true)
  assert.equal(parseManifest(regular).trailer,undefined)
  const report=reportFor(regular,{requireTrailer:true})
  assert.equal(report.issues[0].code,'missing_trailer')
  assert.match(commandFor(report),/--require-trailer/)
  assert.match(repairRequest(report),/TRAILER_PROMPT\.txt/)
  assert.ok(!repairRequest(report).includes(comic.chapters[0].pages[2].text))
  assert.equal(readerLink(repoSource('author/film','main','movie 1')),'https://themajunjian.github.io/starpage-post/?repo=author/film&ref=main&path=movie+1')
})

test('trailer checks identify disclosures, empty or oversized lines, unexpected notes and missing context',()=>{
  for (const [key,bad] of Object.entries({
    ad:'false',kind:'toString',ai:'__proto__',hook:'   ',audience:'a'.repeat(161),tone:'可看\n结局',
    contentNote:'\u202Etest',runtimeMinutes:-2,link:'https://movie.douban.com/subject/123/',
  })) {
    const report=reportFor({...raw,trailer:{...t,[key]:bad}})
    assert.equal(report.ok,false,key)
    assert.equal(report.issues[0].code,'invalid_trailer')
    assert.equal(report.issues[0].field,'trailer.'+key)
  }
  for(const [key,bad] of Object.entries({tags:[' ',''],description:'',author:'   '})){
    assert.equal(reportFor({...raw,[key]:bad}).issues[0].field,key)
  }
  for(const missing of ['kind','ai','ad','hook','audience','tone']){
    const v={...t}; delete v[missing]
    assert.equal(reportFor({...raw,trailer:v}).issues[0].field,'trailer.'+missing)
  }
  for(const invalid of [null,[],false,'yes',{...t,ending:'private-notes'}]) {
    const r=reportFor({...raw,trailer:invalid})
    assert.equal(r.issues[0].code,'invalid_trailer')
    assert.ok(!JSON.stringify(r).includes('private-notes'))
  }
})

test('film release status, region and date survive checking, serialization and sharing independently of ads',()=>{
  assert.equal(filmStatus(t),'concept')
  assert.equal(filmStatus(),'unknown')
  assert.equal(filmStatus({kind:'independent'}),'unknown')
  assert.equal(releaseText({kind:'original'}),'上映状态待确认')
  const upcoming={kind:'original',releaseStatus:'upcoming',releaseDate:'2096-02-29',releaseRegion:'中国大陆'}
  assert.equal(filmStatus(upcoming,new Date(2096,1,29)),'upcoming')
  assert.equal(filmStatus(upcoming,new Date(2096,2,1)),'unknown')
  assert.equal(filmStatus({...upcoming,releaseStatus:'released'},new Date(2096,2,1)),'released')
  const released={...upcoming,releaseStatus:'released',releaseDate:'2020-02-29'}
  for(const ad of [true,false]) for(const film of [upcoming,released]) {
    const sample={...raw,trailer:{...t,...film,ad}}
    const parsed=parseManifest(sample)
    const source=repoSource('author/test','main','')
    const card=describe({key:'demo',source,comic:parsed})
    assert.deepEqual(card.film,film)
    assert.equal(card.ad,ad)
    assert.deepEqual(parseManifest(JSON.parse(serialize(parsed))),parsed)
    const report=reportFor(sample,{requireTrailer:true,strict:true})
    assert.ok(report.ok)
    const label=film===upcoming?'未上映 · 中国大陆 · 预计 2096-02-29':'已上映 · 中国大陆 · 2020-02-29'
    assert.ok(report.trailer.includes(label))
    const pitch=trailerPitch(parsed)
    assert.ok(pitch.includes(label))
    assert.equal(pitch.includes('广告'),ad)
    assert.ok(!pitch.includes(parsed.chapters[0].pages[2].text))
  }
  const late=reportFor({...raw,trailer:{...t,...upcoming,releaseDate:'2000-01-01'}})
  assert.match(late.trailer,/上映状态待确认.*原定 2000-01-01/)
  assert.equal(late.issues[0].code,'verify_release_date')
  assert.equal(late.issues[0].field,'trailer.releaseDate')
  const early=reportFor({...raw,trailer:{...t,...released,releaseDate:'2099-12-31'}},{strict:true})
  assert.equal(early.ok,false)
  assert.equal(early.issues[0].code,'verify_release_date')
})

test('invalid or contradictory film declarations give a field-specific error',()=>{
  const real={...t,kind:'independent'}
  for(const [key,value] of Object.entries({releaseStatus:'upcoming',releaseDate:'2027-01-01',releaseRegion:'中国大陆'})) {
    const r=reportFor({...raw,trailer:{...t,[key]:value}})
    assert.equal(r.issues[0].field,'trailer.'+key)
    if (key!=='releaseStatus') assert.equal(reportFor({...raw,trailer:{...real,[key]:value}}).issues[0].field,'trailer.'+key)
  }
  for (const [key,values] of Object.entries({
    releaseStatus:['concept','unknown','__proto__',true,'soon',null],
    releaseDate:['2023-02-29','2026-02-30','2026-13-01','2026-5-3','2026-01-01T12:00:00Z',20260101,'',null],
    releaseRegion:['',42,'地区\n剧透','x'.repeat(41),'  '],
  })) for (const value of values) {
    const r=reportFor({...raw,trailer:{...real,releaseStatus:'released',[key]:value}})
    assert.equal(r.ok,false)
    assert.equal(r.issues[0].field,'trailer.'+key)
    assert.equal(r.issues[0].code,'invalid_trailer')
  }
})

test('film destinations accept only known title and video pages without unrelated redirects',()=>{
  const real={...t,kind:'original',ad:true,runtimeMinutes:103}
  for(const url of ['https://movie.douban.com/subject/123456/','https://www.imdb.com/title/tt0123456/',
    'https://www.bilibili.com/video/BV1abcdefgh2','https://www.youtube.com/watch?v=01234a-8_xy']){
    assert.ok(destinationName(url))
    const result=reportFor({...raw,trailer:{...real,link:url}})
    assert.equal(result.ok,true)
    assert.match(result.trailer,/广告 · 自制电影/)
  }
  for (const url of ['https://movie.douban.com.evil.test/subject/123/','https://movie.douban.com/subject/123/?foo=test',
    'https://www.imdb.com@invalid.test/title/tt1234567/','http://www.imdb.com/title/tt1234567/',
    'https://www.youtube.com/watch?v=01234a-8_xy&x=1','https://www.youtube.com/watch?v=01234a-8_xy\n',
    'https://www.bilibili.com/video/BV1abcdefgh2#ref','data:text/html,alert(1)','javascript:void(0)','',0,null,{}]){
    assert.equal(reportFor({...raw,trailer:{...real,link:url}}).issues[0].field,'trailer.link')
  }
})

test('export requires explicit trailer review and a public credit, keeps declarations and drops unselected materials',async()=>{
  const content={...raw,studio:'private-notes',trailer:{...t,kind:'authorized',ad:true,link:'https://www.imdb.com/title/tt0123456/'}}
  const file=(name,data)=>Object.assign(new File([data],name),{webkitRelativePath:'folder/'+name})
  const book=await loadLocal([file('comic.json',JSON.stringify(content)),...imagePaths(comic).map(n=>file(n,readFileSync(root+n)))])
  assert.equal(describe(book).ad,true)
  assert.throws(()=>prepareVolume(book,[true],'片名','署名',{intro:true}),/确认公开/)
  assert.throws(()=>prepareVolume(book,[true],'片名','',{trailer:true}),/署名/)
  const volume=prepareVolume(book,[true],'片名','署名',{trailer:true,cover:true,ranges:['1-2'],languages:{en:{text:true}}})
  assert.deepEqual(volume.comic.trailer,content.trailer)
  assert.equal(volume.comic.author,'署名')
  assert.equal(volume.comic.description,content.description)
  assert.ok(!volume.data.includes('private-notes'))
  const zip=await createArchive(volume,new AbortController().signal,()=>{})
  const files=unzipSync(new Uint8Array(await zip.arrayBuffer()))
  assert.deepEqual(Object.keys(files).sort(),['ch01/001.webp','ch01/002.webp','comic.json','cover.webp'])
  assert.equal(inspectComic({scope:'local',text:volume.data,files:new Set(Object.keys(files)),strict:true,release:true,requireTrailer:true}).report.ok,true)
})

test('the offline kit, prompt and downloadable CLI agree on the release folder and English coverage',context=>{
  const dir=mkdtempSync(join(tmpdir(),'starpage-post-trailer-'))
  context.after(()=>rmSync(dir,{recursive:true,force:true}))
  const z=unzipSync(readFileSync('public/kit/trailer-template.zip'))
  for (const [name,bytes] of Object.entries(z)) {
    assert.match(name,/^(README\.md|START_HERE\.txt|(?:release|tools)\/[a-z0-9_.\/-]+)$/i)
    assert.ok(!name.includes('..'))
    const path=join(dir,name)
    mkdirSync(dirname(path),{recursive:true});writeFileSync(path,bytes)
  }
  const prompt=Buffer.from(z['tools/TRAILER_PROMPT.txt']).toString('utf8')
  assert.equal(prompt,readFileSync('public/kit/TRAILER_PROMPT.txt','utf8'))
  assert.match(prompt,/--require-trailer/)
  assert.match(prompt,/只负责发布/)
  assert.match(prompt,/篇幅、分镜、叙事顺序、对白和画风由作者决定/)
  assert.doesNotMatch(prompt,/默认 3 页|先写分镜表|若可用绘图工具|每页的绘制提示|交付分镜与预告文案/)
  assert.ok(!Object.keys(z).some(name=>name.includes('art-prompts')))
  assert.deepEqual(JSON.parse(prompt.match(/^\{\r?\n[\s\S]*?^\}/m)[0]),raw)
  const digest=createHash('sha256').update(z['tools/check-comic.mjs']).digest('hex')
  assert.equal(digest,Buffer.from(z['tools/check-comic.mjs.sha256']).toString('utf8').split(' ')[0])
  const cli=()=>spawnSync(process.execPath,['tools/check-comic.mjs','release','--release','--strict','--require-trailer','--require-text','en','--json'],{cwd:dir,encoding:'utf8'})
  const ok=cli()
  assert.equal(ok.status,0,ok.stdout+ok.stderr)
  assert.equal(JSON.parse(ok.stdout).summary.checkedFiles,4)
  const withStatus=trailer=>{
    writeFileSync(join(dir,'release/comic.json'),JSON.stringify({...raw,trailer}))
    const result=cli()
    return {status:result.status,report:JSON.parse(result.stdout)}
  }
  const real={...t,kind:'original',releaseStatus:'upcoming',releaseRegion:'中国大陆',releaseDate:'2096-02-29'}
  const planned=withStatus(real)
  assert.equal(planned.status,0)
  assert.match(planned.report.trailer,/未上映 · 中国大陆 · 预计 2096-02-29/)
  assert.equal(withStatus({...real,releaseDate:'2021-02-29'}).report.issues[0].field,'trailer.releaseDate')
  const expired=withStatus({...real,releaseDate:'2020-01-01'})
  assert.equal(expired.status,1)
  assert.equal(expired.report.issues[0].code,'verify_release_date')
  assert.equal(withStatus({...t,releaseStatus:'released'}).report.issues[0].field,'trailer.releaseStatus')
  const regular={...raw};delete regular.trailer
  writeFileSync(join(dir,'release/comic.json'),JSON.stringify(regular))
  const invalid=cli()
  assert.equal(invalid.status,1)
  assert.equal(JSON.parse(invalid.stdout).issues[0].code,'missing_trailer')
})
