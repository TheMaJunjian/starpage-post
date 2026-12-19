import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { unzipSync } from 'fflate'
import { adjustments, applyChanges, assess, changeSet, fingerprint, original, parseChanges, templateFor } from '../src/annotations.ts'
import { changesOf, currentPage, openDesk, readPlan, review, withPage } from '../src/annotationDesk.ts'
import { PUBLIC_URL } from '../src/sources.ts'

const read=name=>readFileSync(name,'utf8')
const root='public/samples/ferry'
const text=read(root+'/comic.json')
const source=await original(text)
const first={chapter:1,page:1,src:'dusk.webp'}
const second={chapter:2,page:1,src:'morning.webp'}
const fixture={...first,positions:[{id:'why',at:[.325,.135]}]}
const index=JSON.parse(read('public/ai.json'))
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const asFile=(name,data)=>new File([data],name)
const files=()=>readdirSync(root,{recursive:true}).filter(n=>statSync(join(root,n)).isFile()).map(path=>path.replaceAll('\\','/')).map(n=>asFile(n,readFileSync(join(root,n))))
const sitePath=url=>{
  assert.ok(url.startsWith(PUBLIC_URL))
  const path='public/'+url.slice(PUBLIC_URL.length)
  assert.ok(statSync(path).isFile(),path)
  return path
}
function unpack(t,path) {
  const dir=mkdtempSync(join(tmpdir(),'starpage-ai-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const all=unzipSync(readFileSync(path))
  for(const [file,bytes] of Object.entries(all)) {
    const out=resolve(dir,file)
    assert.ok(out.startsWith(dir+sep))
    mkdirSync(dirname(out),{recursive:true})
    writeFileSync(out,bytes)
  }
  return dir
}
function run(dir,args,status=0) {
  const cmd=spawnSync(process.execPath,args,{cwd:dir,encoding:'utf8'})
  assert.equal(cmd.status,status,cmd.stderr||cmd.stdout)
  return JSON.parse(cmd.stdout)
}

test('the canonical AI URL branches from read-only learning to real, versioned, locally verifiable workflows',()=>{
  assert.equal(index.defaultTask,'learn')
  assert.equal(index.rehearsal.requiresAuthorRequest,true)
  const intro=read(sitePath(index.start))
  assert.ok(intro.indexOf('到这里结束学习')<intro.indexOf('node tools/'))
  assert.match(intro,/不查公告或 Issue，不提醒上架，不改维护记录/)
  for (const url of Object.values(index.workflows)) {
    assert.ok(intro.includes(url),url)
    assert.ok(read(sitePath(url)).length>200)
  }
  for (const url of Object.values(index.schemas)) assert.equal(JSON.parse(read(sitePath(url))).$id,url)
  for (const tool of Object.values(index.tools)) assert.equal(hash(readFileSync(sitePath(tool.url))),tool.sha256)
  for (const word of ['ai.txt','ai.json','GUIDED_PROMPT.txt','annotations.schema.json','mark-comic.mjs']) {
    assert.ok(read('public/llms.txt').includes(word),word)
  }
})

test('every downloadable kit demonstrates the instructions with its own checked tool, never a project install',async t=>{
  for(const [kind,demo] of Object.entries(index.examples)) {
    const dir=unpack(t,sitePath(demo.kit))
    const file=path=>read(join(dir,path))
    assert.equal(file('START_HERE.txt'),read(sitePath(index.start)))
    assert.deepEqual(JSON.parse(file('tools/ai.json')),index)
    const manifest=(kind==='comic'?'':'release/')+(kind==='video'?'video':kind==='novel'?'novel':'comic')+'.json'
    assert.equal(JSON.parse(file(manifest)).title,JSON.parse(read(sitePath(demo.manifest))).title)
    const reports=[]
    for(const args of demo.args) {
      assert.match(args[0],/^tools\/(check-(comic|novel|video)|mark-comic)\.mjs$/)
      const digest=hash(readFileSync(join(dir,args[0])))
      assert.equal(digest,index.tools[args[0].slice(6,-4)].sha256)
      assert.equal(digest,file(args[0]+'.sha256').split(' ')[0])
      const result=run(dir,args)
      assert.equal(result.ok,true,kind)
      assert.equal(result.summary.errors,0)
      assert.equal(result.summary.warnings,0)
      assert.equal(result.summary.checkedFiles,demo.checkedFiles,kind)
      reports.push(result)
    }
    if (kind!=='guided') continue
    assert.equal(file('tools/GUIDED_PROMPT.txt'),read(sitePath(index.workflows.guided)))
    assert.equal(file('tools/annotations.schema.json'),read(sitePath(index.schemas.annotations)))
    const expected=JSON.parse(file(demo.compare))
    const [check,cost,trial]=reports
    for (const [key,n] of Object.entries(expected.summary)) assert.equal(check.summary[key],n)
    assert.deepEqual(check.guided,expected.guided)
    assert.deepEqual(cost.review.estimates,expected.chapter1)
    assert.deepEqual(trial.changes,expected.changes)
    assert.equal(trial.written,false)
    assert.equal(trial.written,expected.written)
    assert.equal(file(manifest),text)
    assert.deepEqual(readdirSync(join(dir,'release')).sort(),readdirSync(root).sort())
    assert.deepEqual(trial.changes,[{...first,fields:['positions'],lineIds:['why']}])
    assert.deepEqual(JSON.parse(file('practice/annotations.json')),await fingerprint(changeSet(source,[fixture]),source.comic,async p=>hash(readFileSync(join(root,p)))))
  }
})

test('shipped CLI writes only to a fresh external JSON and never overwrites the source or an existing review',t=>{
  const dir=unpack(t,sitePath(index.examples.guided.kit))
  const start=['tools/mark-comic.mjs','release']
  const cmd=[...start,'--changes','practice/annotations.json']
  const blank=run(dir,[...start,'--template','--chapter','1'])
  assert.equal(blank.pages.length,1)
  assert.ok(!/speaker|text|author|title|translations|support|layer/.test(JSON.stringify(blank)))
  assert.equal(run(dir,[...cmd,'--output','review.json']).written,true)
  const worked=read(join(dir,'review.json'))
  assert.equal(worked,applyChanges(source,changeSet(source,[fixture])).text)
  assert.equal(run(dir,[...cmd,'--output','review.json'],2).written,false)
  for(const name of ['release/test.json','release/comic.json','review.txt']) {
    assert.equal(run(dir,[...cmd,'--output',name],1).written,false)
  }
  assert.equal(run(dir,[...start,'--output','x.json'],2).written,false)
  assert.equal(run(dir,[...cmd,'--template'],2).written,false)
  assert.equal(run(dir,[...start,'--chapter','0'],1).ok,false)
  assert.equal(read(join(dir,'release/comic.json')),text)
  assert.equal(read(join(dir,'review.json')),worked)
  writeFileSync(join(dir,'release/dusk.webp'),'bad image')
  const invalid=run(dir,[...cmd,'--output','invalid.json'],1)
  assert.equal(invalid.written,false)
  assert.ok(invalid.summary.errors)
  assert.equal(existsSync(join(dir,'invalid.json')),false)
})

test('shipped v2 CLI detects replacement even at the same filename and never writes an unverified plan',t=>{
  const dir=unpack(t,sitePath(index.examples.guided.kit))
  const base=['tools/mark-comic.mjs','release']
  const cmd=[...base,'--changes','practice/annotations.json','--output','stale.json']
  const optional=run(dir,[...base,'--template','--chapter','2','--include','dusk.webp'])
  assert.equal(optional.version,2)
  assert.equal(optional.imageSha256['dusk.webp'],hash(readFileSync(join(root,'dusk.webp'))))
  assert.equal(optional.imageSha256['invite.webp'],undefined)
  assert.equal(run(dir,[...base,'--include','dusk.webp'],2).ok,false)
  const file=join(dir,'release/people.webp')
  writeFileSync(file,readFileSync(join(root,'tickets.webp')))
  const stale=run(dir,cmd,1)
  assert.equal(stale.error.code,'review_artwork')
  assert.equal(stale.written,false)
  assert.deepEqual(stale.artwork.pending,[{...first,changed:['people.webp'],unverified:[]}])
  assert.equal(existsSync(join(dir,'stale.json')),false)
  writeFileSync(join(dir,'legacy.json'),JSON.stringify(changeSet(source,[fixture])))
  const legacy=run(dir,[...base,'--changes','legacy.json','--output','old.json'],1)
  assert.ok(legacy.artwork.pending[0].unverified.includes('dusk.webp'))
  assert.equal(existsSync(join(dir,'old.json')),false)
  assert.equal(read(join(dir,'release/comic.json')),text)
})

test('the file fingerprint tolerates BOM and CRLF only, existing lines cannot be rewritten',async()=>{
  assert.equal((await original('\ufeff'+text.replace(/\r?\n/g,'\r\n'))).hash,source.hash)
  assert.notEqual((await original(text+' ')).hash,source.hash)
  const plan=templateFor(source)
  assert.equal(applyChanges(source,plan).text,text)
  assert.throws(()=>parseChanges('{"id":1,"i\\u0064":2}'),/重复/)
  assert.throws(()=>parseChanges(' '.repeat(16*1024*1024+1)),/16 MiB/)
  for (const invalid of [null,{...plan,version:2},{...plan,extra:true},{...plan,manifestSha256:'0'.repeat(64)},
    ...[[first,first],[{...first,page:0}],[{...first,src:second.src}],[{...first,src:'../dusk.webp'}],
      [{...first,positions:[{id:'why',text:'changed'}]}],[{...first,positions:[{id:'why',tail:[0,-1]}]}],
      [{...first,positions:[{id:'missing'}]}],[{...first,positions:[{id:'why'},{id:'why'}]}],
      [{...first,panels:[{id:'p1',rect:[.7,0,.4,1]}]}],[{...first,dialogue:{lines:[{id:'why',text:'changed'}]}}],
      [{...first,translations:{}}],[{...first,postcard:true}],[{...first,positions:null}]]
      .map(rows=>changeSet(source,rows))
  ]) assert.throws(()=>applyChanges(source,invalid))
})

test('multi-page positions, explicit removals and new dialogue preserve all other fields, artwork and permissions',async()=>{
  const input=JSON.parse(text)
  input.privateNotes='unchanged'
  input.chapters[0].pages[0].postcard=true
  input.chapters[0].pages.push('extra/image.webp')
  const base=await original(JSON.stringify(input))
  const dialogue={cleanSrc:'image.webp',lines:[{id:'one',text:'台词'}]}
  const result=applyChanges(base,changeSet(base,[
    {...fixture,positions:[{id:'why',tail:null}]},
    {chapter:1,page:2,src:'extra/image.webp',dialogue},
    {...second,panels:[{id:'new',rect:[0,0,.8,.7]}]}
  ]))
  const expected=structuredClone(input)
  delete expected.chapters[0].pages[0].dialogue.lines[1].tail
  expected.chapters[0].pages[1]={src:'extra/image.webp',dialogue}
  expected.chapters[1].pages[0].panels=[{id:'new',rect:[0,0,.8,.7]}]
  assert.deepEqual(JSON.parse(result.text),expected)
  assert.deepEqual(JSON.parse(base.text),input)
  assert.deepEqual(result.changes.map(r=>r.fields),[['positions'],['dialogue'],['panels']])
  assert.throws(()=>applyChanges(base,changeSet(base,[{...first,panels:[]}])),/panelId/)
  const positions=base.comic.chapters[0].pages[0].dialogue.lines.map(({id})=>({id,panelId:null}))
  const cleared=applyChanges(base,changeSet(base,[{...first,panels:[],positions}]))
  assert.equal(cleared.comic.chapters[0].pages[0].panels,undefined)
  assert.deepEqual(cleared.changes[0].panelIds,['dusk','hesitate','invite'])
  assert.throws(()=>adjustments(first,base.comic.chapters[0].pages[0],[],[]),/保留/)
})

test('the same file can travel from AI to local editor and back, even with independent layers and nested paths',async()=>{
  const desk=await openDesk(files())
  let opened=await readPlan(desk,asFile('annotations.json',JSON.stringify(changeSet(source,[fixture]))))
  assert.deepEqual(changesOf(opened),[fixture])
  assert.deepEqual(currentPage(opened).dialogue.lines[1].at,[.325,.135])
  opened={...opened,cursor:1}
  opened=withPage(opened,{...currentPage(opened),panels:[{id:'new',rect:[0,0,.8,.7]}]})
  const result=review(opened)
  assert.equal(result.changes.length,2)
  assert.deepEqual(result.comic.chapters[0].pages[0].dialogue.layers,source.comic.chapters[0].pages[0].dialogue.layers)
  const back=await readPlan(desk,asFile('copy.json',JSON.stringify(result.data)))
  assert.equal(review(back).text,result.text)
  await assert.rejects(readPlan(desk,asFile('wrong.json','{}')),/版本/)
  await assert.rejects(openDesk(files().filter(f=>f.name!=='dusk.webp')),/dusk.webp/)
  const data=JSON.parse(text)
  const firstPage=data.chapters[0].pages[0]
  const dialogue=firstPage.dialogue
  delete firstPage.dialogue
  delete firstPage.audio
  firstPage.translations.en={text:'Existing full page translation'}
  const folder=asFile('pier.webp',readFileSync(root+'/pier.webp'))
  Object.defineProperty(folder,'webkitRelativePath',{value:'book/sub/pier.webp'})
  firstPage.src='sub/pier.webp'
  const clean=await openDesk([folder,...files().filter(f=>f.name!=='comic.json'),asFile('comic.json',JSON.stringify(data))])
  const packet=changeSet(clean.base,[{...first,src:'sub/pier.webp',dialogue}])
  const fromAI=await readPlan(clean,asFile('annotations.json',JSON.stringify(packet)))
  assert.deepEqual(review(fromAI).comic.chapters[0].pages[0].dialogue,source.comic.chapters[0].pages[0].dialogue)
  packet.pages[0].dialogue.cleanSrc='missing.webp'
  await assert.rejects(readPlan(clean,asFile('annotations.json',JSON.stringify(packet))),/missing.webp/)
})

test('mode estimates deduplicate files per scope and flag review topics without altering the manuscript',()=>{
  const sample=assess(source.comic,name=>statSync(join(root,name)).size,1)
  assert.deepEqual(sample.estimates,{page:{images:1,bytes:460670},still:{images:1,bytes:166548},
    story:{images:3,bytes:501354},layers:{images:3,bytes:206902}})
  const comic=structuredClone(source.comic)
  const page=comic.chapters[0].pages[0]
  delete page.dialogue.cleanSrc
  page.dialogue.lines[0].tail=page.dialogue.lines[0].at
  page.dialogue.layers[0].rect=[0,0,1,1]
  page.dialogue.layers[0].shift=.04
  page.translations.en.lines.why='A'.repeat(90)
  comic.chapters[0].pages.push(structuredClone(page))
  const result=assess(comic,()=>1,1)
  assert.equal(result.pages,2)
  assert.equal(result.estimates.page.bytes,1)
  assert.deepEqual(new Set(result.notes.map(n=>n.check)),new Set(['check_tail','check_layer_edges','check_plain_page_text','check_bubble_fit','check_panel_bounds']))
  assert.ok(result.notes.some(n=>n.language==='en'&&n.id==='why'))
})
