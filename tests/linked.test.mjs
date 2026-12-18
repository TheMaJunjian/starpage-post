import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { parsePage } from '../src/model.ts'
import { atEnd, focusPosition, guidedTurn, linkedSteps, remapDialogue, switchFocus } from '../src/guided.ts'
import { applyChanges, assess, changeSet, checkImages, fingerprint, original } from '../src/annotations.ts'
import { openDesk, readPlan, outstanding, savePlan, currentPage, withPage } from '../src/annotationDesk.ts'

const dir='public/samples/ferry'
const bytes=name=>readFileSync(join(dir,name))
const source=await original(bytes('comic.json').toString())
const first=source.comic.chapters[0].pages[0]
const second=source.comic.chapters[1].pages[0]
const here={chapter:0,page:0}
const hash=async name=>createHash('sha256').update(bytes(name)).digest('hex')
const asFile=data=>new File([JSON.stringify(data)],'annotations.json')
const patches=[{chapter:1,page:1,src:first.src,positions:[{id:'why',at:[.3,.5]}]},
  {chapter:2,page:1,src:second.src,positions:[{id:'sure',tail:[.2,.7]}]}]

test('a panel remembers its exact line across modes and discards a stale cue',()=>{
  assert.deepEqual(linkedSteps(first).map(x=>x.id),['boat','why','changed','when','together'])
  const why={...here,focus:'dialogue',cue:'why'}
  const panel=switchFocus(first,why,'panels')
  assert.deepEqual(panel,{...here,focus:'panels',cue:'dusk',line:'why'})
  assert.deepEqual(switchFocus(first,panel,'dialogue'),why)
  const page=switchFocus(first,panel,'page')
  assert.deepEqual(switchFocus(first,page,'linked'),{...why,focus:'linked'})
  assert.deepEqual(switchFocus(first,{...panel,cue:'invite',line:undefined},'dialogue'),{...why,cue:'together'})
  assert.deepEqual(focusPosition(first,{...panel,cue:'invite'}),{focus:'panels',cue:'invite'})
  assert.deepEqual(focusPosition(first,{...panel,cue:'unlisted'}),{focus:'panels'})
  const next=guidedTurn(first,{...why,focus:'linked'},1)
  assert.equal(next.cue,'changed')
  assert.equal(switchFocus(first,next,'panels').cue,'hesitate')
  assert.equal(atEnd(first,{...next,cue:'together'}),true)
  assert.deepEqual(guidedTurn(first,{...next,cue:'together'},1,{pos:{chapter:1,page:0},page:second}),
    {chapter:1,page:0,focus:'dialogue'})
})

test('silent panels get a full step, partial or reordered mappings retain the two author orders',()=>{
  const page=structuredClone(first)
  page.panels.splice(1,0,{id:'still',rect:[0,0,.1,.1]})
  const pause=guidedTurn(page,{...here,focus:'linked',cue:'why'},1)
  assert.equal(pause.cue,'~still')
  assert.equal(guidedTurn(page,pause,1).cue,'changed')
  assert.equal(guidedTurn(page,pause,-1).cue,'why')
  assert.equal(switchFocus(page,pause,'panels').cue,'still')
  assert.deepEqual(switchFocus(page,{...here,focus:'panels',cue:'still'},'linked'),pause)
  page.dialogue.lines[1].panelId='invite'
  assert.equal(linkedSteps(page),undefined)
  assert.equal(focusPosition(page,{focus:'linked'}).focus,'panels')
  assert.equal(switchFocus(page,{...here,focus:'dialogue',cue:'why'},'panels').cue,'invite')
  delete page.dialogue.lines[1].panelId
  assert.equal(linkedSteps(page),undefined)
  assert.ok(assess({...source.comic,chapters:[{pages:[page]}]},()=>1).notes.some(n=>n.check==='check_panel_order'))
  assert.deepEqual(first.dialogue.lines.map(l=>l.panelId),['dusk','dusk','hesitate','hesitate','invite'])
})

test('reading recovers missing links, strict checks catch them, dialogue-only export never references private panels',()=>{
  const page=structuredClone(first)
  page.dialogue.sheet=true
  page.dialogue.lines[1].panelId='unknown'
  assert.throws(()=>parsePage(page,'test'),/panelId/)
  const repaired=parsePage(page,'test',true)
  assert.equal(repaired.dialogue.lines[1].panelId,undefined)
  assert.equal(repaired.dialogue.lines[2].panelId,'hesitate')
  assert.equal(repaired.dialogue.lines.length,5)
  assert.deepEqual(repaired.translations,page.translations)
  const clean=remapDialogue(page.dialogue,p=>p,false,false)
  assert.ok(!clean.sheet&&clean.lines.every(l=>!l.panelId&&!l.follow))
  parsePage({src:page.src,dialogue:clean},'test')
  assert.throws(()=>parsePage({...page,dialogue:{...page.dialogue,sheet:'true'}},'test'),/sheet/)
  assert.deepEqual(remapDialogue(first.dialogue,p=>p),first.dialogue)
  page.dialogue.sheet='broken'
  page.dialogue.lines[1].panelId='bad key'
  const fallback=parsePage(page,'test',true)
  assert.equal(fallback.dialogue.sheet,undefined)
  assert.equal(fallback.dialogue.lines[1].panelId,undefined)
  assert.deepEqual(fallback.translations,first.translations)
})

test('crop hints flag out-of-frame anchors only on aligned full sheets',()=>{
  const comic=structuredClone(source.comic)
  const active=comic.chapters[0].pages[0]
  const notes=()=>assess(comic,()=>1).notes.filter(n=>n.check==='check_panel_bounds')
  assert.deepEqual(notes(),[])
  active.dialogue.sheet=true
  assert.ok(notes().some(n=>n.id==='why'))
  active.dialogue.lines[1].at=[.2,.1]
  active.dialogue.lines[1].tail=[.3,.2]
  assert.ok(!notes().some(n=>n.id==='why'))
})

test('hash only edited pages, never follow untrusted digest keys, and distinguish missing from replaced artwork',async()=>{
  const data=changeSet(source,patches)
  const v2=await fingerprint(data,source.comic,hash)
  const result=applyChanges(source,v2)
  assert.deepEqual(await checkImages(result,v2,hash),{checked:9,pending:[]})
  delete v2.imageSha256['pier.webp']
  v2.imageSha256['dusk.webp']='0'.repeat(64)
  v2.imageSha256['unused.webp']='1'.repeat(64)
  const audit=await checkImages(result,v2,hash)
  assert.deepEqual(audit.pending,[{chapter:1,page:1,src:first.src,changed:['dusk.webp'],unverified:['pier.webp']}])
  v2.pages=v2.pages.slice(1)
  const justSecond=await checkImages(applyChanges(source,v2),v2,hash)
  assert.deepEqual(justSecond,{checked:2,pending:[]})
  for (const entry of [{'../file.webp':'f'.repeat(64)},{'file.webp':'bad'}]) {
    assert.throws(()=>applyChanges(source,{...v2,imageSha256:entry}))
  }
})

test('browser editor can recover legacy edits only after review or dropping the affected pages',async()=>{
  const desk=await openDesk(readdirSync(dir,{recursive:true}).filter(n=>statSync(join(dir,n)).isFile()).map(path=>path.replaceAll('\\','/')).map(name=>new File([bytes(name)],name)))
  const loaded=await readPlan(desk,asFile(changeSet(source,patches)))
  assert.deepEqual(outstanding(loaded),[0,1])
  await assert.rejects(savePlan(loaded),/核对/)
  const reset=withPage(loaded,first)
  assert.deepEqual(outstanding(reset),[1])
  assert.deepEqual(outstanding(withPage(reset,currentPage(loaded))),[0,1])
  const refreshed=await savePlan({...reset,pending:new Map()})
  assert.equal(refreshed.version,2)
  assert.deepEqual(Object.keys(refreshed.imageSha256),['morning.webp','deck.webp'])
  assert.deepEqual(outstanding(await readPlan(desk,asFile(refreshed))),[])
})
