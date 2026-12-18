import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {copyFileSync,cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {unzipSync} from 'fflate'
import {reviewRelease} from '../scripts/release-review.mjs'
import {assetsOf,sha256} from '../scripts/release-files.mjs'
import {compareListing,destination} from '../scripts/online-review.mjs'
import {PUBLIC_URL,rawUrl,repoSource,readerLink} from '../src/sources.ts'
import {imagePaths,parseManifest} from '../src/model.ts'
import {digest,identity} from '../src/lite.ts'
import {metadata,novelMetadata} from '../src/catalog.ts'
import {parseNovel} from '../src/novel.ts'

const read=name=>readFileSync(name,'utf8')
const data=name=>JSON.parse(read(name))
const kit='public/kit/'
const demo='public/samples/ferry'
const tool=resolve(kit+'release-review.mjs')
function workspace(t) {
  const root=mkdtempSync(join(tmpdir(),'starpage-release-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  return root
}
function unpack(t,kind='dialogue') {
  const dir=workspace(t)
  const files=unzipSync(readFileSync(kit+kind+'-template.zip'))
  for (const [path,bytes] of Object.entries(files)) {
    const file=join(dir,path)
    mkdirSync(dirname(file),{recursive:true})
    writeFileSync(file,bytes)
  }
  return dir
}
function cli(cwd,args,code=0) {
  const result=spawnSync(process.execPath,[tool,...args],{cwd,encoding:'utf8'})
  assert.equal(result.status,code,result.stderr||result.stdout)
  return JSON.parse(result.stdout)
}

test('all templates include a single checked offline reviewer and reject extras even next to an approved manifest',t=>{
  for (const [kind,format] of [['dialogue','comic'],['novel','novel'],['trailer','preview'],['manga','comic']]) {
    const root=unpack(t,kind)
    const local=join(root,'tools/release-review.mjs')
    const index=data(join(root,'tools/ai.json'))
    assert.equal(sha256(readFileSync(local)),index.tools['release-review'].sha256)
    assert.equal(read(local+'.sha256').slice(0,64),index.tools['release-review'].sha256)
    const dir=kind==='manga'?'.':'release'
    const r=cli(root,[dir,'--strict','--json'],kind==='manga'?1:0)
    assert.equal(r.network,false)
    if (kind==='manga') assert.ok(r.local.issues.some(i=>i.code==='extra_files'))
    else assert.equal(r.local.format,format)
  }
})

test('an author AI can rehearse the documented offline workflow from the exact guided archive',t=>{
  const dir=unpack(t)
  const index=data(join(dir,'tools/ai.json'))
  const exercise=index.releaseExercise
  const exec=args=>{
    const [relative,...rest]=args
    assert.ok(['tools/release-review.mjs','tools/mark-comic.mjs'].includes(relative))
    const module=join(dir,relative)
    assert.equal(sha256(readFileSync(module)),index.tools[relative.slice(6,-4)].sha256)
    const result=spawnSync(process.execPath,[module,...rest],{cwd:dir,encoding:'utf8'})
    assert.equal(result.status,0,result.stderr||result.stdout)
    return JSON.parse(result.stdout)
  }
  assert.equal(exercise.requiresAuthorRequest,true)
  assert.equal(exercise.network,false)
  assert.equal(read(join(dir,'tools/RELEASE_PROMPT.txt')),read('public/kit/RELEASE_PROMPT.txt'))
  assert.equal(exec(exercise.baseline).written.snapshot,true)
  assert.deepEqual(exercise.clone,{from:'release',to:'next'})
  cpSync(join(dir,'release'),join(dir,'next'),{recursive:true})
  assert.equal(exec(exercise.annotate).written,true)
  assert.deepEqual(exercise.replaceInClone,{from:'review.json',to:'next/comic.json'})
  copyFileSync(join(dir,'review.json'),join(dir,'next/comic.json'))
  const r=exec(exercise.compare)
  for (const [key,value] of Object.entries(exercise.expect)) {
    assert.deepEqual(key==='deltaFiles'?r.written.deltaFiles:r.local.diff[key],value)
  }
  assert.deepEqual(readdirSync(join(dir,'changed')),['comic.json'])
  assert.equal(read(join(dir,'release/comic.json')),read(demo+'/comic.json'))
})

test('the shipped CLI stages only changed and added files from a pure directory, reports deletions and never overwrites',t=>{
  const dir=unpack(t)
  const original=join(dir,'release'),manifest=join(original,'comic.json')
  const first=cli(dir,['release','--snapshot','previous.json'])
  assert.equal(first.written.snapshot,true)
  const snapshot=read(join(dir,'previous.json'))
  assert.doesNotMatch(snapshot,/阿宁|明早的船|title|speaker|author|description|text|tickets.*follow/)
  const compare=['release','--previous','previous.json']
  const none=cli(dir,[...compare,'--delta','empty'])
  assert.equal(none.local.diff.unchanged,19)
  assert.equal(none.local.diff.transferBytes,0)
  assert.equal(existsSync(join(dir,'empty')),false)
  const changed=join(original,'people.webp')
  writeFileSync(changed,readFileSync(join(original,'pier.webp')))
  const sameName=cli(dir,compare)
  assert.deepEqual(sameName.local.diff.modified,['people.webp'])
  assert.deepEqual(sameName.local.diff.chapters,[1])
  const book=data(manifest)
  const dropped=Object.values(book.chapters.pop().pages[0].audio)
  for(const name of dropped)rmSync(join(original,name))
  book.chapters.push({title:'追加分卷',pages:['next/p.webp']})
  mkdirSync(join(original,'next'))
  writeFileSync(join(original,'next/p.webp'),readFileSync(join(original,'morning.webp')))
  for (const name of ['deck.webp','morning.webp']) rmSync(join(original,name))
  writeFileSync(manifest,JSON.stringify(book))
  const step=[...compare,'--delta','patch']
  const result=cli(dir,step)
  assert.equal(result.network,false)
  assert.deepEqual(result.local.diff.modified,['comic.json','people.webp'])
  assert.deepEqual(result.local.diff.added,['next/p.webp'])
  assert.deepEqual(result.local.diff.removed,['morning.webp','deck.webp',...dropped])
  assert.deepEqual(result.local.diff.chapters,[1,2])
  assert.equal(result.written.deltaFiles,3)
  assert.equal(result.local.diff.transferBytes,['comic.json','people.webp','next/p.webp'].reduce((sum,p)=>sum+statSync(join(original,p)).size,0))
  assert.deepEqual(readdirSync(join(dir,'patch')).sort(),['comic.json','next','people.webp'])
  assert.deepEqual(readFileSync(join(dir,'patch/people.webp')),readFileSync(changed))
  assert.equal(cli(dir,step,2).error.code,'file_error')
  assert.equal(cli(dir,['release','--snapshot','previous.json'],2).ok,false)
  assert.equal(read(join(dir,'previous.json')),snapshot)
  assert.equal(read(manifest),JSON.stringify(book))
})

test('novel changes include translated chapters, while snapshots, hidden files and private extra fields cannot enter a release',t=>{
  const dir=unpack(t,'novel')
  const root=join(dir,'release')
  const book=data(join(root,'novel.json'))
  cli(dir,['release','--snapshot','old.json'])
  const name=book.chapters[1].translations.en.src
  writeFileSync(join(root,name),read(join(root,name))+'\n')
  const args=['release','--previous','old.json','--delta','delta']
  const r=cli(dir,args)
  assert.equal(r.local.format,'novel')
  assert.deepEqual(r.local.diff.chapters,[2])
  assert.deepEqual(r.local.diff.modified,[name])
  assert.equal(r.written.deltaFiles,1)
  assert.equal(existsSync(join(dir,'delta/novel.json')),false)
  for (const privateFile of ['.private','notes.md','annotations.json']) {
    const full=join(root,privateFile)
    writeFileSync(full,'do not copy this')
    const invalid=cli(dir,['release','--snapshot','blocked.json','--published',PUBLIC_URL+'?sample=wind-text'],1)
    assert.equal(invalid.network,false)
    assert.equal(existsSync(join(dir,'blocked.json')),false)
    rmSync(full)
  }
  writeFileSync(join(root,'novel.json'),JSON.stringify({...book,draft:'private'}))
  assert.ok(cli(dir,['release','--snapshot','blocked.json'],1).local.issues.some(i=>i.code==='extra_fields'))
})

test('the release CLI rejects path escapes, unrelated baselines and invalid parameter combinations',t=>{
  const dir=unpack(t)
  for (const flags of [['--delta','out'],['--catalog'],['--lite'],['--all'],['--snapshot'],['--previous','a','--previous','b']]) {
    assert.equal(cli(dir,['release',...flags],2).ok,false)
  }
  cli(dir,['release','--snapshot','old.json'])
  const previous=data(join(dir,'old.json'))
  for (const bad of [{...previous,workSha256:'1'.repeat(64)},{...previous,files:[...previous.files,previous.files[0]]},
    {...previous,files:[...previous.files,{...previous.files[1],path:'../private.webp'}]}]) {
    writeFileSync(join(dir,'bad.json'),JSON.stringify(bad))
    assert.equal(cli(dir,['release','--previous','bad.json','--delta','bad'],1).ok,false)
    assert.equal(existsSync(join(dir,'bad')),false)
  }
  for (const flags of [['--snapshot','release/old.json'],['--previous','old.json','--delta','release/extra']]) {
    assert.equal(cli(dir,['release',...flags],1).ok,false)
  }
})

test('only canonical public locations are read and catalog comparisons distinguish changed metadata, editions and branches',()=>{
  for (const value of ['http://github.com/o/r','file:///book','https://localhost/book','https://example.org/owner/book',
    PUBLIC_URL+'?local=1',PUBLIC_URL+'?sample=../file',PUBLIC_URL+'?sample=ferry&repo=o/r',
    PUBLIC_URL+'?repo=o/r&path=../secret',PUBLIC_URL+'?repo=o/r&path=a.md','https://github.com/o/r?secret=value']) {
    assert.throws(()=>destination(value,false),value)
  }
  const source=repoSource('owner/book','main','可读')
  const expected=metadata(source,parseManifest(data(demo+'/comic.json')))
  const row={...expected,coverPreview:'site.webp',featured:true,edition:'第二版',lite:{ref:'legacy',path:''}}
  const compare=x=>compareListing({version:1,works:[x]},expected)
  assert.equal(compare(row).status,'matched')
  assert.equal(compare({...row,pages:4}).differences[0].field,'pages')
  const other={...row,source:{...source,ref:'release'}}
  assert.deepEqual(compare(other),{status:'unlisted',otherRefs:['release']})
  const n=novelMetadata({...source,novel:true},parseNovel(data('public/samples/wind-text/novel.json')))
  assert.equal(compareListing({version:1,works:[{...n,status:'ongoing',count:33}]},n).differences.some(d=>d.field==='count'),true)
  const trailer=metadata(source,parseManifest(data('public/samples/fog/comic.json')))
  const delta=compareListing({version:1,works:[{...trailer,film:{kind:'authorized',releaseStatus:'released'}}]},trailer)
  assert.deepEqual(delta.differences.map(d=>d.field),['film'])
})

function network(t) {
  const replies=new Map([[PUBLIC_URL,'<html>星页邮局<script type="module"></script><div id="root"></div></html>']])
  const seen=[]
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    seen.push(url)
    assert.equal(options.credentials,'omit')
    assert.equal(options.redirect,'error')
    return replies.has(url)?new Response(replies.get(url)):new Response(null,{status:404})
  })
  return {replies,seen}
}

test('a limited external review reports exact coverage, stale lite hashes, catalog differences and no local-only requests',async t=>{
  const {replies,seen}=network(t)
  const source=repoSource('owner/book','main','comic')
  const raw=p=>rawUrl(source,p)
  const lite=p=>rawUrl({...source,ref:'old-lite',path:'lite'},p)
  const work=parseManifest(data(demo+'/comic.json'))
  const entry={...metadata(source,work),lite:{ref:'old-lite',path:'lite'}}
  const catalog=(row=entry)=>replies.set(PUBLIC_URL+'catalog.json',JSON.stringify({version:1,works:[row]}))
  catalog()
  replies.set(raw('comic.json'),read(demo+'/comic.json'))
  const liteIndex={version:1,source:await digest(identity(work)),images:[],originals:[]}
  for (const path of imagePaths(work)) {
    const bytes=readFileSync(join(demo,path))
    const id=sha256(bytes).slice(0,32)
    liteIndex.originals.push(id)
    liteIndex.images.push([id,bytes.length,bytes.length])
    replies.set(raw(path),bytes)
    replies.set(lite('images/'+id+'.webp'),bytes)
  }
  for (const path of assetsOf(work,false).filter(p=>p.endsWith('.wav')))replies.set(raw(path),readFileSync(join(demo,path)))
  replies.set(lite('lite.json'),JSON.stringify(liteIndex))
  const args=['--published',readerLink(source),'--listed','--lite']
  const deep=readerLink(source,{chapter:0,page:0,focus:'linked',cue:'when'},PUBLIC_URL,{language:'en',images:false})
  const link=await reviewRelease(['--published',deep+'&privateField=ignore'])
  assert.equal(link.published.reader,deep)
  assert.ok(link.published.sample.includes('hesitate.webp'))
  assert.equal(link.published.target.ok,true)
  assert.ok(seen.every(path=>!path.includes('privateField')))
  const pause=readerLink(source,{chapter:0,page:0,focus:'linked',pace:'art',cue:'changed',phase:'before'})
  const still=await reviewRelease(['--published',pause])
  assert.equal(still.published.reader,pause)
  assert.equal(still.published.target.ok,true)
  assert.ok(still.published.sample.includes('hesitate.webp'))
  for (const suffix of ['&ch=2&page=5','&focus=linked&cue=stale','&focus=panels&cue=invite&line=why','&lang=de','&lang=en&images=1',
    '&pace=wrong','&phase=before&cue=boat','&pace=art&focus=linked&cue=why&phase=before','&pace=art&cue=boat&phase=after']) {
    const mismatch=await reviewRelease(['--published',readerLink(source)+suffix])
    assert.equal(mismatch.ok,false)
    assert.equal(mismatch.published.target.ok,false)
  }
  const sample=await reviewRelease(args)
  assert.equal(sample.ok,true)
  assert.equal(sample.published.complete,false)
  assert.equal(sample.published.browserTested,false)
  assert.equal(sample.published.files.checked,3)
  assert.equal(sample.published.lite.files.unverified,6)
  assert.equal(sample.published.lite.index,lite('lite.json'))
  assert.ok(!seen.includes(raw('tickets.webp')))
  const all=await reviewRelease([demo,...args,'--all'])
  assert.equal(all.published.complete,true)
  assert.equal(all.published.manifest.sameBytes,true)
  assert.equal(all.published.lite.originalsChecked,9)
  assert.equal(all.published.files.checked,18)
  assert.equal(all.published.lite.files.checked,9)
  replies.set(raw('tickets.webp'),replies.get(raw('dusk.webp')))
  liteIndex.originals[1]='0'.repeat(32)
  replies.set(lite('lite.json'),JSON.stringify(liteIndex))
  catalog({...entry,pages:34,translations:[]})
  const mismatch=await reviewRelease([demo,...args,'--all'])
  assert.equal(mismatch.ok,false)
  assert.equal(mismatch.published.files.problems[0].path,'tickets.webp')
  assert.equal(mismatch.published.lite.stale.length,1)
  assert.equal(mismatch.published.catalog.status,'changed')
  assert.deepEqual(mismatch.published.catalog.differences.map(x=>x.field),['translations','pages'])
  const dir=unpack(t)
  const release=join(dir,'release')
  const snapshot=join(dir,'before.json')
  await reviewRelease([release,'--snapshot',snapshot])
  const page=data(join(release,'comic.json'))
  page.chapters.push({pages:['not-yet-published.webp']})
  writeFileSync(join(release,'comic.json'),JSON.stringify(page))
  writeFileSync(join(release,'not-yet-published.webp'),readFileSync(join(demo,'pier.webp')))
  const after=join(dir,'after.json')
  const noLeak=await reviewRelease([release,'--previous',snapshot,...args,'--snapshot',after])
  assert.equal(noLeak.published.manifest.sameBytes,false)
  assert.equal(noLeak.ok,false)
  assert.equal(existsSync(after),false)
  assert.ok(!seen.some(path=>path.includes('not-yet-published')))
})

test('public samples, translated novels, missing images and unavailable catalog have distinct results',async t=>{
  const {replies}=network(t)
  const source=PUBLIC_URL+'samples/wind-text/'
  const dir='public/samples/wind-text'
  const novel=parseNovel(data(dir+'/novel.json'))
  for (const path of ['novel.json',...assetsOf(novel,true)]) replies.set(source+path,readFileSync(join(dir,path)))
  const args=['--published',PUBLIC_URL+'?sample=wind-text','--all']
  const address=PUBLIC_URL+'?sample=wind-text&ch=1&id='+encodeURIComponent(novel.chapters[1].id)+'&lang=en'
  const redirected=await reviewRelease(['--published',address])
  assert.equal(redirected.published.target.chapter,2)
  assert.equal(redirected.published.target.relocatedFrom,1)
  assert.ok(redirected.published.sample.includes(novel.chapters[1].translations.en.src))
  assert.equal(redirected.ok,true)
  const over=await reviewRelease(['--published',address+'&p=8888'])
  assert.equal(over.published.target.ok,false)
  assert.match(over.published.files.problems[0].message,/段落/)
  assert.equal((await reviewRelease(['--published',address.replace('id=','id=invalid')])).ok,false)
  const clean=await reviewRelease(args)
  assert.equal(clean.ok,true)
  assert.equal(clean.published.format,'novel')
  assert.equal(clean.published.files.passed,7)
  assert.equal(clean.published.catalog,undefined)
  const down=await reviewRelease([...args,'--catalog'])
  assert.equal(down.published.catalog.status,'unverified')
  assert.equal(down.ok,false)
  replies.set(PUBLIC_URL+'catalog.json',JSON.stringify({version:1,works:[]}))
  assert.equal((await reviewRelease([...args,'--catalog'])).ok,true)
  assert.equal((await reviewRelease([...args,'--listed'])).ok,false)
  replies.delete(source+novel.cover)
  replies.set(source+novel.chapters[0].translations.en.src,'')
  const missing=await reviewRelease(args)
  assert.equal(missing.published.files.problems.length,2)
  assert.equal(missing.published.complete,false)
  assert.equal(missing.ok,false)
})
