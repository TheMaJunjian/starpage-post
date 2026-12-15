import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import sharp from 'sharp'
import {compress,coverPreview,verifyLite} from '../scripts/compress-comic.mjs'
import {assetName,identity,digest,parseLite} from '../src/lite.ts'
import {parseManifest, imagePaths} from '../src/model.ts'
import {buildCatalog} from '../scripts/catalog.mjs'

function temp(t) {
  const dir=mkdtempSync(join(tmpdir(),'starpage-post-webp-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}
async function setup(t) {
  const root=temp(t)
  const src=join(root,'release'),target=join(root,'output')
  mkdirSync(src)
  const image=await sharp({create:{width:1120,height:1500,channels:3,background:'#892948'}})
    .withExif({IFD0:{Copyright:'unpublished'}}).png().toBuffer()
  writeFileSync(join(src,'page.png'),image)
  const translated=await sharp({create:{width:128,height:96,channels:3,background:'#202929'}}).png().toBuffer()
  writeFileSync(join(src,'translation.png'),translated)
  writeFileSync(join(src,'private.txt'),'not a release file')
  const data={title:'雪夜',cover:'page.png',chapters:[{title:'点灯',pages:[
    {src:'page.png',translations:{en:{src:'translation.png',text:'Approved line'}}},'page.png']}]}
  writeFileSync(join(src,'comic.json'),JSON.stringify(data))
  return {root,src,target,comic:parseManifest(data),image}
}
test('the web download converts only referenced files, deduplicates pages and never enlarges or rewrites originals',async t=>{
  const {src,target,comic,image}=await setup(t)
  const tool='public/kit/compress-comic.mjs'
  const run=(...args)=>JSON.parse(execFileSync(process.execPath,[tool,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}))
  assert.equal(createHash('sha256').update(readFileSync(tool)).digest('hex'),readFileSync(tool+'.sha256','utf8').split(' ')[0])
  assert.equal(run('--lite',src,target).images,2)
  assert.equal(run('--check',src,target).verified,2)
  assert.deepEqual(readdirSync(target).sort(),['images','lite.json'])
  const json=readFileSync(join(target,'lite.json'),'utf8')
  assert.doesNotMatch(json,/private|Approved|雪夜|page.png|translation.png/)
  const paths=await parseLite(JSON.parse(json),comic,file=>join(target,file))
  assert.deepEqual([...paths.keys()],imagePaths(comic))
  const meta=await sharp(readFileSync(paths.get('page.png').url)).metadata()
  assert.equal(meta.format,'webp')
  assert.equal(meta.width,840)
  assert.equal(meta.exif,undefined)
  assert.equal((await sharp(readFileSync(paths.get('translation.png').url)).metadata()).width,128)
  assert.deepEqual(readFileSync(join(src,'page.png')),image)
  await assert.rejects(()=>compress(src,target),/EEXIST/)
  await assert.rejects(()=>compress(src,join(src,'lite')),/目录之外/)
})
test('checks catch stale page orders, invalid names, extra files and modified bytes',async t=>{
  const {src,target,comic}=await setup(t)
  await compress(src,target)
  const index=JSON.parse(readFileSync(join(target,'lite.json'),'utf8'))
  assert.equal(index.source,await digest(identity(comic)))
  for(const invalid of [{...index,version:2},{...index,source:'stale'},{...index,images:[]},
    {...index,images:[['../a',34,22],index.images[1]]},{...index,images:[index.images[0],[index.images[1][0],0,3]]}]) {
    await assert.rejects(()=>parseLite(invalid,comic,file=>file),/省流版/)
  }
  const other=structuredClone(comic)
  other.chapters[0].pages.push({src:'another.png'})
  await assert.rejects(()=>parseLite(index,other,file=>file),/不一致/)
  writeFileSync(join(target,'other.txt'),'private notes')
  await assert.rejects(()=>verifyLite(src,target),/多余/)
  rmSync(join(target,'other.txt'))
  const name=join(target,assetName(index.images[1][0]))
  const bytes=readFileSync(name)
  bytes[19]^=1
  writeFileSync(name,bytes)
  await assert.rejects(()=>verifyLite(src,target),/发生变化/)
})
test('cover previews are optional, size-specific and never overwrite existing assets',async t=>{
  const {src,root}=await setup(t)
  const path=join(root,'book.webp')
  await coverPreview(src,path)
  assert.equal((await sharp(readFileSync(path)).metadata()).width,1120)
  assert.equal((await sharp(readFileSync(join(root,'book-small.webp'))).metadata()).width,520)
  await assert.rejects(()=>coverPreview(src,path),/EEXIST/)
  await assert.rejects(()=>coverPreview(src,join(root,'bad.png')),/webp/)
})
test('all advertised local lightweight editions including translated art decode and match the public manifests',async()=>{
  const demos=buildCatalog().works.filter(b=>b.source.kind==='sample' && !b.novel)
  assert.equal(demos.length,6)
  for(const {source,lite} of demos) {
    assert.ok(lite)
    const root='public/samples/'+source.id
    const {verified}=await verifyLite(root,'public/lite/'+source.id)
    assert.equal(verified,imagePaths(parseManifest(JSON.parse(readFileSync(root+'/comic.json','utf8')))).length)
  }
})

test('the default CLI writes only one standalone WebP edition and maps the cover, duplicate pages and translations',async t=>{
  const {src,target,root}=await setup(t)
  const file=join(src,'comic.json')
  const original=JSON.parse(readFileSync(file,'utf8'))
  original.lite=true
  writeFileSync(file,JSON.stringify(original))
  const tool='public/kit/compress-comic.mjs'
  const summary=JSON.parse(execFileSync(process.execPath,[tool,src,target],{encoding:'utf8',stdio:['ignore','pipe','pipe']}))
  assert.equal(summary.images,2)
  assert.deepEqual(readdirSync(target).sort(),['comic.json','images'])
  const comic=parseManifest(JSON.parse(readFileSync(join(target,'comic.json'))))
  assert.equal(comic.lite,undefined)
  assert.equal(comic.cover,'images/00001.webp')
  assert.equal(comic.chapters[0].pages[1].src,comic.cover)
  assert.deepEqual(comic.chapters[0].pages[0].translations.en,{src:'images/00002.webp',text:'Approved line'})
  assert.equal((await sharp(readFileSync(join(target,comic.cover))).metadata()).exif,undefined)
  const report=JSON.parse(execFileSync(process.execPath,['public/kit/check-comic.mjs',target,'--release','--json'],{encoding:'utf8'}))
  assert.equal(report.ok,true)
  const small=join(root,'smaller')
  await compress(target,small)
  assert.equal((await verifyLite(target,small)).verified,2)
  assert.throws(()=>parseManifest({...original,lite:'yes'}),/lite/)
})

test('incremental publishing reuses unmodified images, detects same-size edits and repairs damaged output',async t=>{
  const {src,root,target}=await setup(t)
  await compress(src,target)
  const next=join(root,'next')
  const cli=['public/kit/compress-comic.mjs','--lite',src,next,'--reuse',target]
  const execute=()=>JSON.parse(execFileSync(process.execPath,cli,{encoding:'utf8',stdio:['ignore','pipe','pipe']}))
  assert.equal(execute().reused,2)
  const location=join(src,'translation.png')
  const old=readFileSync(location)
  const updated=Buffer.from(old)
  updated[updated.length-1]^=1
  writeFileSync(location,updated)
  await assert.rejects(()=>verifyLite(src,target),/发生变化/)
  writeFileSync(location,await sharp(old).negate().png().toBuffer())
  const changed=join(root,'changed')
  const summary=await compress(src,changed,undefined,next)
  assert.equal(summary.reused,1)
  assert.equal((await verifyLite(src,changed)).verified,2)
  const index=JSON.parse(readFileSync(join(changed,'lite.json')))
  writeFileSync(join(changed,assetName(index.images[0][0])),'broken')
  const fixed=join(root,'fixed')
  const result=await compress(src,fixed,undefined,changed)
  assert.equal(result.reused,1)
  assert.equal((await verifyLite(src,fixed)).verified,2)
})
