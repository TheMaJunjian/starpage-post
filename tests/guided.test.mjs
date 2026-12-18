import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {unzipSync} from 'fflate'
import sharp from 'sharp'
import {atEnd, focusOf, guidedTurn, sceneAt} from '../src/guided.ts'
import {imagePaths, parseManifest, parsePage, positionFor, resumePosition, serialize} from '../src/model.ts'
import {availableLanguages} from '../src/editions.ts'
import {readerLink, repoSource, resolveRemote} from '../src/sources.ts'
import {prepareVolume} from '../src/publish.ts'
import {inspectComic} from '../src/checks.ts'
import {verifyLite, webEdition} from '../scripts/compress-comic.mjs'

import { audioFiles } from '../src/audioFiles.ts'
const root='public/samples/ferry'
const raw=JSON.parse(readFileSync(root+'/comic.json','utf8'))
const comic=parseManifest(raw)
const page=comic.chapters[0].pages[0], deck=comic.chapters[1].pages[0]
const entry={chapter:0,page:0,focus:'dialogue'}
const next={chapter:1,page:0,focus:'dialogue'}
const stats={panels:3,dialoguePages:2,lines:9,frames:2,layers:2}
const check=(files,book=comic)=>inspectComic({text:serialize(book),scope:'local',files:new Set(['comic.json',...files]),
  release:true,strict:true,required:[{code:'en',kind:'text'}]}).report

test('the minimal wordless page needs no extra assets, IDs survive links and only the final line finishes reading',()=>{
  const minimal=parsePage({src:'a.webp',dialogue:{lines:[{id:'a',text:'夏天'}]}},'p')
  assert.equal(sceneAt(minimal,1,'story').src,'a.webp')
  assert.equal(atEnd(minimal,entry),false)
  assert.equal(atEnd(minimal,{...entry,cue:'a'}),true)
  assert.equal(focusOf({src:'a.webp'},entry),'page')
  assert.equal(focusOf({src:'a.webp',panels:page.panels},{}),'page')
  assert.equal(focusOf(page,{}),'dialogue')
  const last={...entry,cue:'together'}
  assert.deepEqual(guidedTurn(page,entry,1),{...entry,cue:'boat'})
  assert.deepEqual(guidedTurn(page,{...entry,cue:'boat'},-1),entry)
  assert.deepEqual(guidedTurn(page,last,1,{pos:{chapter:1,page:0},page:deck}),next)
  assert.deepEqual(guidedTurn(deck,next,-1,{pos:{chapter:0,page:0},page}),last)
  assert.deepEqual(guidedTurn(page,{...entry,focus:'page'},1,{pos:{chapter:1,page:0},page:deck}),{...next,focus:'page'})
  const lastPanel={...entry,focus:'panels',cue:'invite'}
  assert.equal(atEnd(page,lastPanel),true)
  assert.equal(guidedTurn(page,lastPanel,-1).cue,'hesitate')
  assert.deepEqual(positionFor(comic,{...entry,cue:'deleted'}),entry)
  assert.deepEqual(positionFor(comic,{...last,chapter:1,src:page.src}),last)
  const mark={...next,src:deck.src,cue:'sure',finished:false}
  assert.deepEqual(resumePosition(comic,mark),{...next,cue:'sure'})
  assert.deepEqual(resumePosition(comic,{...mark,cue:'goodbye',finished:true}),{chapter:0,page:0})
  const url=new URL(readerLink({kind:'sample',id:'ferry'},last,undefined,{language:'en',images:false},true))
  assert.deepEqual(Object.fromEntries(url.searchParams),{sample:'ferry',ch:'1',page:'1',focus:'dialogue',cue:'together',lang:'en',images:'0',quality:'lite'})
})

test('seeking in either direction recomputes the right whole frame and inclusive overlay lifetimes',()=>{
  assert.equal(sceneAt(page,0,'story').src,'pier.webp')
  assert.equal(sceneAt(page,5,'story').src,'invite.webp')
  assert.equal(sceneAt(page,4,'story').src,'hesitate.webp')
  assert.equal(sceneAt(page,2,'story').src,'pier.webp')
  assert.deepEqual(sceneAt(page,5,'still'),{src:'pier.webp',layers:[]})
  assert.deepEqual(sceneAt(page,5,'layers').layers.map(l=>l.id),['pair','tickets'])
  assert.equal(sceneAt(page,4,'layers').src,'harbor.webp')
  assert.deepEqual(sceneAt(page,4,'layers').layers.map(l=>l.id),['pair'])
  const p=structuredClone(page)
  delete p.dialogue.background
  p.dialogue.layers[1].from='why'
  p.dialogue.layers[1].to='changed'
  assert.equal(sceneAt(p,3,'layers').src,'hesitate.webp')
  assert.deepEqual([1,2,3,4].map(n=>sceneAt(p,n,'layers').layers.length),[1,2,2,1])
})

test('invalid coordinates, paths, cue references, unrecognized properties and incomplete line maps fail before publication',()=>{
  for (const edit of [
    p=>p.panels.push(p.panels[0]), p=>p.panels[0].rect=[.8,.8,.3,.1],
    p=>p.panels[0].rect=[0,0,0,1], p=>p.panels[0].rect=[0,0,1,Infinity],
    p=>p.dialogue.lines[0].text=' ', p=>p.dialogue.lines[1].speaker='x'.repeat(49),
    p=>p.dialogue.lines[2].id='why', p=>p.dialogue.lines[0].tail=[-1,0],
    p=>p.dialogue.lines[0].at=[0,NaN], p=>p.dialogue.lines[1].follow='tickets',
    p=>p.dialogue.lines[0].src='https://example.org/a.png', p=>p.dialogue.cleanSrc='../hidden.webp',
    p=>p.dialogue.lines[0].id='__proto__', p=>p.dialogue.layers[1].src='x.svg',
    p=>p.dialogue.layers[0].shift=.13, p=>p.dialogue.layers[0].rect=[-.5,0,.4,1],
    p=>p.dialogue.layers[0].to='absent', p=>p.dialogue.layers[1].to='boat',
    p=>delete p.dialogue.layers, p=>p.dialogue.layers[1].notes='private',
    p=>p.dialogue.lines[0].prompt='private', p=>p.translations.en.lines.plus='unknown',
    p=>delete p.translations.en.lines.why, p=>delete p.dialogue,
    p=>p.dialogue.lines=Array(257).fill({text:'a',id:'a'}),
  ]) {
    const p=structuredClone(page)
    edit(p)
    assert.throws(()=>parsePage(p,'test'),/test/,String(edit))
  }
})

test('bad optional metadata in a public book leaves the original, unaffected panels and page translation intact',()=>{
  const source=repoSource('owner/story','main','book')
  const data=structuredClone(raw)
  const first=data.chapters[0].pages[0]
  first.dialogue.background='../outside.webp'
  first.translations.en.text='Page translation'
  assert.throws(()=>parseManifest(data),/background/)
  const remote=resolveRemote(source,data).comic
  const p=remote.chapters[0].pages[0]
  assert.equal(p.src,page.src)
  assert.equal(p.dialogue,undefined)
  assert.deepEqual(p.panels,page.panels)
  assert.deepEqual(p.translations.en,{text:'Page translation'})
  assert.deepEqual(remote.chapters[1],comic.chapters[1])
  first.src='../outside.webp'
  assert.throws(()=>resolveRemote(source,data),/相对路径/)
})

test('the release checker accounts for every reference and locates missing layer files',()=>{
  assert.deepEqual(parseManifest(JSON.parse(serialize(comic))),comic)
  const paths=imagePaths(comic)
  assert.equal(paths.length,9)
  const audio=audioFiles(comic)
  assert.equal(audio.length,9)
  assert.ok(check(paths).issues.some(i=>i.code==='missing_audio'))
  const report=check([...paths,...audio])
  assert.equal(report.ok,true)
  assert.deepEqual(report.guided,stats)
  assert.equal(availableLanguages(comic)[0].textCount,2)
  assert.deepEqual(report.languages[0],{code:'en',textPages:2,imagePages:0,covered:2,missing:0})
  const missing=check([...paths.filter(path=>path!=='tickets.webp'),...audio])
  assert.equal(missing.ok,false)
  assert.match(missing.issues.find(i=>i.code==='missing_image').field,/dialogue\.layers\[1\]\.src/)
  assert.equal(check([...paths,...audio,'prompt.txt']).ok,false)
})

test('export is opt-in, including when the omitted wordless picture is also the requested cover',()=>{
  const book={comic,source:{kind:'local',id:'private',title:'local'},localFile:path=>new File([path],path)}
  const exportOne=options=>prepareVolume(book,[true,false],'试读','',options)
  const plain=exportOne({cover:true,layers:true})
  assert.deepEqual([...plain.images.values()].map(f=>f.name),['dusk.webp'])
  assert.doesNotMatch(plain.data,/dialogue|panels|林舟|阿宁|translations|follow|postcard/)
  const englishOnly=exportOne({panels:true,languages:{en:{text:true}}})
  assert.match(englishOnly.data,/Come with me/)
  assert.doesNotMatch(englishOnly.data,/dialogue|lines|林舟|阿宁|together|follow/)
  assert.equal(englishOnly.comic.chapters[0].pages[0].panels.length,3)
  const story=exportOne({dialogue:true})
  assert.equal(story.images.size,4)
  assert.doesNotMatch(story.data,/layers|background|follow|translations|panels|早上/)
  assert.match(story.data,/林舟/)
  const layers=exportOne({dialogue:true,layers:true,panels:true,cover:true,languages:{en:{text:true}}})
  assert.equal(layers.images.size,7)
  assert.equal(layers.images.get(layers.comic.cover).name,'pier.webp')
  const p=layers.comic.chapters[0].pages[0]
  assert.equal(p.dialogue.lines[1].follow,'pair')
  assert.deepEqual(p.translations,page.translations)
  assert.equal(layers.images.get(p.dialogue.layers[1].src).name,'tickets.webp')
  assert.doesNotMatch(layers.data,/goodbye|甲板|deck\.webp|postcard/)
  assert.equal(check(layers.images.keys(),layers.comic).ok,true)
})

function directory(t) {
  const folder=resolve('test-results')
  mkdirSync(folder,{recursive:true})
  const dir=mkdtempSync(join(folder,'unit-guided-'))
  t.after(()=>{if (dirname(dir)===folder) rmSync(dir,{recursive:true,force:true,maxRetries:3})})
  return dir
}
test('the guide-only title ships the same artwork, a standalone offline checker and separate preparation notes',t=>{
  const dir=directory(t)
  assert.doesNotMatch(readFileSync('catalog/works.json','utf8'),/ferry|明早的船/)
  const zip=unzipSync(readFileSync('public/kit/dialogue-template.zip'))
  const files=Object.keys(zip).filter(k=>k.startsWith('release/'))
  assert.deepEqual(files.sort(),['comic.json',...imagePaths(comic),...audioFiles(comic)].map(path=>'release/'+path).sort())
  for (const k of ['creation/ART_PREP_PROMPT.txt','creation/ferry-art-prompts.json','tools/AI_PROMPT.txt','tools/AGENTS.example.md']) assert.ok(zip[k])
  for (const k of ['README.md','creation/art-prep.md']) {
    for (const [,link] of new TextDecoder().decode(zip[k]).matchAll(/\]\(([^)]+)\)/g)) {
      if (!link.startsWith('https://')) assert.ok(zip[new URL(link,'https://demo/'+k).pathname.slice(1)],link)
    }
  }
  for (const k of [...files,'tools/check-comic.mjs']) {
    if (k.startsWith('release/')) assert.ok(readFileSync(join(root,k.slice(8))).equals(zip[k]))
    mkdirSync(dirname(join(dir,k)),{recursive:true})
    writeFileSync(join(dir,k),zip[k])
  }
  const report=JSON.parse(execFileSync(process.execPath,['tools/check-comic.mjs','release','--strict','--release','--require-text','en','--json'],{cwd:dir,encoding:'utf8'}))
  assert.equal(report.ok,true)
  assert.deepEqual(report.guided,stats)
})

test('the shipped lite index and offline WebP compressor include all referenced pictures and preserve alpha',async t=>{
  assert.equal((await verifyLite(root,'public/lite/ferry')).verified,9)
  const out=join(directory(t),'webp')
  assert.equal((await webEdition(root,out)).images,9)
  const converted=parseManifest(JSON.parse(readFileSync(join(out,'comic.json'),'utf8')))
  const copied=audioFiles(converted)
  assert.equal(copied.length,9)
  copied.forEach((name,i)=>assert.deepEqual(readFileSync(join(out,name)),readFileSync(join(root,audioFiles(comic)[i]))))
  const report=check([...imagePaths(converted),...copied],converted)
  assert.equal(report.ok,true)
  assert.deepEqual(report.guided,stats)
  assert.ok(imagePaths(converted).every(name=>/^images\/\d+\.webp$/.test(name)))
  const layers=converted.chapters[0].pages[0].dialogue.layers
  for (const l of layers) assert.equal((await sharp(readFileSync(join(out,l.src))).metadata()).hasAlpha,true)
})
