import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {unzipSync} from 'fflate'
import {artEntry, atEnd, focusPosition, guidedEdge, guidedTurn, sceneAt, setArtPace, switchFocus} from '../src/guided.ts'
import {adjacent, imagePaths, parseManifest, positionFor, resumePosition, serialize} from '../src/model.ts'
import {readerLink} from '../src/sources.ts'
import {inspectComic} from '../src/checks.ts'
import {publicTarget} from '../scripts/public-target.mjs'
import {verifyLite} from '../scripts/compress-comic.mjs'

const source={kind:'sample',id:'ferry'}
const read=id=>parseManifest(JSON.parse(readFileSync('public/samples/'+id+'/comic.json','utf8')))
const comic=read('ferry'), split=read('ferry-pages')
const first=comic.chapters[0].pages[0], second=comic.chapters[1].pages[0]
const here={chapter:0,page:0}
const start={...here,pace:'art',focus:'linked'}
const expected=['boat:before','boat','why','why:after','changed:before','changed','when','when:after',
  'together:before','together','together:after']
const key=p=>p.cue+(p.phase?':'+p.phase:'')
const current=(book,pos)=>book.chapters[pos.chapter].pages[pos.page]
function walk(book,pos,delta,count) {
  const sequence=[]
  while (pos&&sequence.length<count) {
    const page=current(book,pos)
    sequence.push(pos)
    const dest=adjacent(book,pos,delta)
    pos=guidedTurn(page,pos,delta,dest&&{page:current(book,dest),pos:dest})
  }
  return sequence
}

test('linked and dialogue modes have the same reversible art pauses and no phantom dialogue ids',()=>{
  for (const focus of ['linked','dialogue']) {
    const opening=positionFor(comic,{...start,focus})
    const sequence=walk(comic,opening,1,expected.length)
    assert.deepEqual(sequence.map(key),expected)
    assert.deepEqual(walk(comic,sequence.at(-1),-1,32).reverse(),sequence)
    assert.deepEqual(guidedEdge(first,sequence[5],true),sequence.at(-1))
    assert.deepEqual(guidedEdge(first,sequence[5],false),opening)
    for (const [index,pos] of sequence.entries()) {
      assert.equal(atEnd(first,pos),index===sequence.length-1)
      assert.deepEqual(resumePosition(comic,{...pos,src:first.src}),pos)
      const href=readerLink(source,pos,undefined,{language:'en',images:false},true)
      assert.equal(publicTarget(href,source,comic,false).reader,href)
      for (const via of ['panels','page',focus==='linked'?'dialogue':'linked']) {
        const other=switchFocus(first,pos,via)
        assert.deepEqual(switchFocus(first,positionFor(comic,other),focus),pos)
        const shared=readerLink(source,other)
        assert.equal(publicTarget(shared,source,comic,false).reader,shared)
      }
    }
  }
})

test('an opening is a clean base and a closing retains the final frame and active layers',()=>{
  const page=structuredClone(first)
  page.dialogue.lines[0].src='first-action.webp'
  assert.equal(sceneAt(page,1,'story','before').src,'pier.webp')
  assert.equal(sceneAt(page,1,'story').src,'first-action.webp')
  assert.equal(sceneAt(page,2,'story','after').src,'first-action.webp')
  assert.equal(sceneAt(page,3,'story','before').src,'hesitate.webp')
  assert.equal(sceneAt(page,5,'story','after').src,'invite.webp')
  assert.equal(sceneAt(page,5,'still','after').src,'pier.webp')
  assert.equal(sceneAt(page,5,'layers','before').layers.length,1)
  assert.deepEqual(sceneAt(page,5,'layers','after'),sceneAt(page,5,'layers'))
  assert.equal(sceneAt(page,5,'layers','after').layers.length,2)
  page.dialogue.layers[0].to='when'
  assert.equal(sceneAt(page,4,'layers','after').layers.length,1)
  assert.equal(sceneAt(page,5,'layers','before').layers.length,0)
  const before=readerLink(source,{...start,cue:'boat',phase:'before'})
  assert.deepEqual(publicTarget(before,source,{chapters:[{pages:[page]}]},false).files,[page.src,'pier.webp'])
})

test('silent panels occur once, and inconsistent associations never reorder or skip lines',()=>{
  const page=structuredClone(first)
  page.panels.splice(1,0,{id:'pause',rect:[0,0,.1,.1]})
  const book={chapters:[{pages:[page]}]}
  const seq=walk(book,positionFor(book,start),1,32)
  assert.deepEqual(seq.map(key),[...expected.slice(0,4),'~pause',...expected.slice(4)])
  assert.deepEqual(walk(book,seq.at(-1),-1,32).reverse(),seq)
  assert.equal(focusPosition(page,{...start,cue:'~pause',phase:'after'}).phase,undefined)
  for (const panelId of ['invite',undefined]) {
    page.dialogue.lines[1].panelId=panelId
    const plain=artEntry(page,start)
    assert.equal(plain.focus,'dialogue')
    assert.deepEqual(walk(book,plain,1,20).map(key),['boat:before','boat','why','changed','when','together','together:after'])
  }
})

test('turns go to the actual next page and previous closing, while restarts and updates retain the pace',()=>{
  const seq=walk(split,positionFor(split,{...here,pace:'art'}),1,30)
  assert.deepEqual(seq.map(key),expected)
  assert.deepEqual(seq.map(p=>p.page),[0,0,0,0,1,1,1,1,2,2,2])
  assert.deepEqual(walk(split,seq.at(-1),-1,32).reverse(),seq)
  for (const i of [3,7,10]) assert.equal(atEnd(current(split,seq[i]),seq[i]),true)
  const done={...seq.at(-1),src:current(split,seq.at(-1)).src,finished:true}
  assert.deepEqual(resumePosition(split,done),seq[0])
  const appended={...split,chapters:[...split.chapters,comic.chapters[1]]}
  const opening={chapter:1,page:0,focus:'dialogue',pace:'art',cue:'breeze',phase:'before'}
  assert.deepEqual(resumePosition(appended,done),opening)
  const last=guidedEdge(first,start,true)
  assert.deepEqual(guidedTurn(first,last,1,{page:second,pos:{chapter:1,page:0}}),opening)
  assert.deepEqual(guidedTurn(second,opening,-1,{page:first,pos:{...here,focus:'linked'}}),last)
  const plain={src:'poster.webp'}
  assert.deepEqual(artEntry(plain,start),{...here,pace:'art'})
  assert.deepEqual(artEntry(first,{...start,focus:'page'}),{...here,pace:'art',focus:'page'})
})

test('quick links keep their existing order, stale pauses recover and changing pace keeps the current line',()=>{
  const old={...here,focus:'linked',cue:'boat'}
  const opening=setArtPace(first,old,true)
  assert.deepEqual(opening,{...start,cue:'boat',phase:'before'})
  assert.deepEqual(setArtPace(first,opening,false),old)
  const why=guidedTurn(first,old,1)
  assert.deepEqual(why,{...old,cue:'why'})
  assert.deepEqual(setArtPace(first,why,true),{...why,pace:'art'})
  assert.deepEqual(positionFor(comic,{...why,phase:'after'}),why)
  assert.deepEqual(positionFor(comic,{...start,cue:'why',phase:'before'}),{...why,pace:'art'})
  assert.deepEqual(positionFor(comic,{...start,cue:'removed',phase:'after'}),opening)
  assert.equal(guidedTurn(first,why,1).cue,'changed')
  assert.throws(()=>publicTarget(readerLink(source,opening),source,comic,true),/漫画参数/)
})

import {audioFiles} from '../src/audioFiles.ts'

test('the one-panel-per-page exercise preserves every picture, original line and translation in a clean teaching folder',async()=>{
  const dir='public/samples/ferry-pages'
  const zip=unzipSync(readFileSync('public/kit/dialogue-template.zip'),{filter:e=>e.name.startsWith('practice/one-per-page/')})
  const files=['comic.json',...imagePaths(split),...audioFiles(split)]
  assert.equal(Object.keys(zip).length,files.length)
  for (const path of files) {
    const data=readFileSync(dir+'/'+path)
    assert.ok(data.equals(zip['practice/one-per-page/'+path]))
    if (path!=='comic.json') assert.ok(data.equals(readFileSync('public/samples/ferry/'+path)))
  }
  const checked=inspectComic({text:serialize(split),scope:'local',files:new Set(files),release:true,strict:true,required:[{code:'en',kind:'text'}]}).report
  assert.equal(checked.ok,true)
  assert.equal(checked.guided.lines,5)
  const pages=split.chapters[0].pages
  assert.deepEqual(pages.map(p=>p.src),['pier.webp','hesitate.webp','invite.webp'])
  assert.deepEqual(pages.flatMap(p=>p.dialogue.lines),first.dialogue.lines.map(({panelId,src,follow,...line})=>line))
  assert.deepEqual(Object.assign({},...pages.map(p=>p.translations.en.lines)),first.translations.en.lines)
  assert.equal((await verifyLite(dir,'public/lite/ferry-pages')).verified,3)
  assert.doesNotMatch(readFileSync('catalog/works.json','utf8'),/ferry-pages/)
})
