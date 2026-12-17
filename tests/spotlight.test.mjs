import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {atEnd,focusPosition,guidedEdge,guidedTurn,sceneRegions,spotlightEntry,switchFocus} from '../src/guided.ts'
import {parseManifest,positionFor,resumePosition} from '../src/model.ts'
import {readerLink} from '../src/sources.ts'
import {publicTarget} from '../scripts/public-target.mjs'

const book=parseManifest(JSON.parse(readFileSync('public/samples/ferry/comic.json','utf8')))
const page=book.chapters[0].pages[0]
const here={chapter:0,page:0}
const source={kind:'sample',id:'ferry'}
const start={...here,focus:'spotlight',cue:'dusk'}

test('spotlight uses panel order without a blank preview, including across pages in both directions',()=>{
  assert.deepEqual(positionFor(book,{...here,focus:'spotlight'}),start)
  assert.deepEqual(positionFor(book,{...start,cue:'removed'}),start)
  assert.equal(guidedTurn(page,start,-1),undefined)
  assert.equal(atEnd(page,start),false)
  const mid=guidedTurn(page,start,1)
  assert.equal(mid.cue,'hesitate')
  const last=guidedTurn(page,mid,1)
  assert.equal(last.cue,'invite')
  assert.equal(atEnd(page,last),true)
  assert.deepEqual(guidedEdge(page,mid,true),last)
  assert.deepEqual(guidedEdge(page,mid,false),start)
  assert.deepEqual(guidedTurn(page,last,-1),mid)
  assert.deepEqual(guidedTurn(page,mid,-1),start)
  const firstNext=guidedTurn(page,last,1,{page,pos:{chapter:0,page:1}})
  assert.deepEqual(firstNext,{...start,page:1})
  assert.deepEqual(guidedTurn(page,firstNext,-1,{page,pos:here}),last)
  assert.deepEqual(guidedTurn(page,last,1,{page:{src:'ordinary.webp'},pos:{chapter:1,page:0}}),
    {chapter:1,page:0,focus:'page'})
  const single={...page,panels:page.panels.slice(1,2)}
  assert.deepEqual(spotlightEntry(single,here),mid)
  assert.equal(atEnd(single,mid),true)
})

test('switching through a spotlight preserves the original panel, exact line and art pause, even on translated links',()=>{
  const original={...here,focus:'linked',cue:'why',phase:'after',pace:'art'}
  const full=switchFocus(page,original,'page')
  const masked=switchFocus(page,full,'spotlight')
  assert.deepEqual(masked,{...start,line:'why',phase:'after',pace:'art'})
  assert.deepEqual(switchFocus(page,masked,'page'),full)
  assert.deepEqual(switchFocus(page,masked,'linked'),original)
  assert.deepEqual(switchFocus(page,masked,'panels'),{...masked,focus:'panels'})
  assert.deepEqual(resumePosition(book,{...masked,src:page.src,finished:false}),masked)
  const link=readerLink(source,masked,undefined,{language:'en',images:false},true)
  const target=publicTarget(link,source,book,false)
  assert.equal(target.reader,link)
  assert.deepEqual(target.files,['dusk.webp'])
  assert.throws(()=>publicTarget(link.replace('cue=dusk','cue=invite'),source,book,false),/line/)
  assert.throws(()=>publicTarget(link.replace('cue=dusk','cue=removed'),source,book,false),/cue/)
  assert.throws(()=>publicTarget(link.replace('ch=1','ch=2'),source,book,false),/focus/)
  const next=guidedTurn(page,masked,1)
  assert.deepEqual(next,{...start,cue:'hesitate',pace:'art'})
  assert.equal(switchFocus(page,next,'linked').cue,'changed')
  assert.equal(switchFocus(page,next,'linked').phase,'before')
})

test('a spotlight is independent of speech and restricts signs to the active panel even on a silent page',()=>{
  const silent={src:'a.webp',panels:page.panels,sceneText:[
    {id:'a',text:'one',rect:[.2,.05,.05,.05]},
    {id:'b',text:'two',rect:[.2,.30,.05,.2]},
    {id:'c',text:'three',rect:[.2,.86,.05,.05]},
  ]}
  const all={chapters:[{pages:[silent]}]}
  assert.deepEqual(sceneRegions(silent,start).map(x=>x.id),['a'])
  assert.deepEqual(sceneRegions(silent,guidedTurn(silent,start,1)).map(x=>x.id),['b'])
  assert.deepEqual(sceneRegions(silent,guidedEdge(silent,start,true)).map(x=>x.id),['c'])
  assert.equal(sceneRegions(silent,{...start,focus:'page'}).length,3)
  assert.deepEqual(focusPosition(silent,{...start,line:'why'}),{focus:'spotlight',cue:'dusk'})
  assert.deepEqual(resumePosition(all,{...start,cue:'invite',src:silent.src,finished:true}),start)
  assert.deepEqual(switchFocus(silent,{...here,focus:'panels'},'spotlight'),start)
})
