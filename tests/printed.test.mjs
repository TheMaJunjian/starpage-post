import test from 'node:test'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {publicTarget} from '../scripts/public-target.mjs'
import {comicLocation,pageLabel} from '../src/comicLabels.ts'
import {PUBLIC_URL} from '../src/sources.ts'
import {readingPlan} from '../src/readingPlan.ts'
import {applyChanges,original,changeSet,templateFor,adjustments} from '../src/annotations.ts'
import {prepareVolume} from '../src/publish.ts'
import {comicWords} from '../src/portable.ts'
import {appendedPages,baseline,additions,withPages,watched} from '../src/subscriptions.ts'
import assert from 'node:assert/strict'
import {sample,longComic} from './printed-fixture.ts'
import {parseManifest,serialize,positionFor} from '../src/model.ts'
import {guidedTurn,focusOf,switchFocus,sceneRegions} from '../src/guided.ts'
import {containsPoint} from '../src/panelShape.ts'
import {identity} from '../src/lite.ts'
import {comicPassages,comicIndex} from '../src/readingText.ts'
import {emptyNotes,noteVisit,hasRead,readNotes,spotId,comicSpot} from '../src/notebook.ts'
import {guideHere,knownCharacters,unlockedRoutes} from '../src/guideAccess.ts'
import {readingSteps} from '../src/transcript.ts'

const comic=parseManifest(sample)
const source={kind:'github',repo:'author/test',ref:'main',path:''}
const book={comic,source,key:'test'}
const [a,b,c,d]=comic.chapters[0].pages
const here=(page,focus='page',cue)=>({chapter:0,page,focus,cue})
const panel=(cue,page=0)=>here(page,'panels',cue)
const line=(cue,page=0)=>here(page,'transcript',cue)
const text=(s,lang='')=>comicPassages(book,s,lang,false).map(r=>r.text)

test('a transcript stays on the original sheet, with one command per semantic line and no extra lite assets',()=>{
  assert.equal(focusOf(a,{}),'page')
  assert.equal(a.dialogue,undefined)
  assert.deepEqual(parseManifest(JSON.parse(serialize(comic))),comic)
  const plain=structuredClone(sample)
  plain.chapters[0].pages=plain.chapters[0].pages.map(p=>p.src)
  delete plain.reading;delete plain.routes
  assert.equal(identity(comic),identity(parseManifest(plain)))
  assert.deepEqual(positionFor(comic,line('second')),line('second'))
  assert.equal(positionFor(comic,line('mistyped')).cue,'first')
  assert.deepEqual(switchFocus(a,panel('b'),'transcript'),line('second'))
  assert.equal(switchFocus(a,line('again'),'spotlight').cue,'b')
  assert.equal(switchFocus(a,line('again'),'page').line,'again')
  assert.deepEqual(guidedTurn(a,line('end'),1,{page:b,pos:here(1,undefined)}),line('first',1))
  assert.equal(positionFor(comic,{...line('second'),pace:'art',phase:'after'}).phase,undefined)
  const pinned=comicSpot(book,line('again'),{language:'',images:false})
  assert.equal(spotId(readNotes(book,{pins:[pinned]}).pins[0]),spotId(pinned))
})

test('A and E. One, two, silent, one retains the order and repeated words, with two highlights for one utterance',()=>{
  const ordered=comicPassages(book,here(0),'',true)
  assert.deepEqual(ordered.map(r=>r.kind),['台词','台词','台词','动作','台词'])
  assert.deepEqual(ordered.map(r=>r.text),['在等谁？','等雨停。','等雨停。','她合上了伞。','明天见。'])
  assert.equal(a.transcript[1].regions.length,2)
  for(const mode of ['panels','spotlight']){
    const at=here(0,mode,'b'),next=guidedTurn(a,at,1)
    assert.equal(next.cue,'c')
    assert.deepEqual(text(at),['等雨停。','等雨停。'])
    assert.deepEqual(text(next),['她合上了伞。'])
    assert.equal(guidedTurn(a,next,1).cue,'d')
  }
  assert.equal(guidedTurn(a,line('again'),1).cue,'silent')
  assert.deepEqual(text(line('second'),'en'),['For the rain to stop.'])
  assert.deepEqual(text(line('silent')),['她合上了伞。'])
  const noAction={...a,transcript:a.transcript.filter(l=>l.id!=='silent')}
  assert.equal(guidedTurn(noAction,line('again'),1).cue,'~c')
  assert.equal(readingSteps(noAction)[3].text,undefined)
  assert.deepEqual(comicPassages(book,here(3),'',true).map(r=>r.ms),[800,450,undefined])
  assert.deepEqual(text(here(2)),['第一行','第二行','第二格的动作','请在雨停后回来'])
})

test('B. A translated handwritten note is read only at its cue, belongs to no character and respects panel visits',()=>{
  const data=emptyNotes()
  for(const id of ['a','b','c']){
    const at=panel(id,1)
    noteVisit(data,book,at)
    assert.deepEqual(sceneRegions(b,at),[])
    assert.ok(!text(at).join('').includes('雨停后'))
    assert.equal(comicIndex(book,data,false,'return').results.length,0)
  }
  const pos=line('post',1)
  assert.deepEqual(text(pos,'en'),['Please return after the rain.'])
  assert.equal(text(here(1)).filter(x=>x.includes('雨停后')).length,1)
  assert.equal(sceneRegions(b,pos)[0].id,'last')
  noteVisit(data,book,panel('d',1))
  const [hit]=comicIndex(book,data,false,'return').results
  assert.equal(hit.at.cue,'post')
  assert.equal(hit.speaker,undefined)
  assert.equal(hit.kind,'画内字')
  assert.ok(![...comicIndex(book,data,true,'',true).names.values()].flat().some(row=>row.at.cue==='post'))
})

test('C. A protruding balloon is excluded from the first panel and included in the second',()=>{
  for(const pt of [[.22,.26],[.23,.33],[.63,.39]]){
    assert.equal(containsPoint(a.panels[0],pt),false)
    assert.equal(containsPoint(a.panels[1],pt),true)
  }
})
test('D. Authors control speaker identity even on consecutive lines',()=>{
  const v={title:'test',chapters:[{pages:[{src:'p.webp',transcript:['A','B','A','B','B'].map((speaker,i)=>({id:'s'+i,speaker,text:'hello'}))}]}]}
  const work={...book,comic:parseManifest(v)}
  assert.deepEqual(comicPassages(work,here(0),'',true).map(r=>r.speaker),['A','B','A','B','B'])
  assert.deepEqual(comicIndex(work,emptyNotes(),true,'',true).names.get('B').map(r=>r.at.cue),['s1','s3','s4'])
})
test('G. Direct links and skipped chapters cannot unlock earlier lines or author routes, visited panels can',()=>{
  const data=emptyNotes()
  noteVisit(data,book,line('end'))
  assert.equal(comicIndex(book,data,false,'等雨停').results.length,0)
  assert.equal(hasRead(data,book,panel('d')),false)
  assert.deepEqual(guideHere(book,data,line('end')),[])
  assert.equal(unlockedRoutes(book,data).length,0)
  noteVisit(data,book,panel('a'))
  assert.equal(hasRead(data,book,line('first')),true)
  assert.equal(guideHere(book,data,line('end'))[0].kind,'echo')
  assert.equal(unlockedRoutes(book,data)[0].id,'rain')
  assert.equal(knownCharacters(book,data).length,0)
  noteVisit(data,book,here(0,'spotlight','b'))
  assert.equal(knownCharacters(book,data).length,1)
  assert.equal(comicIndex(book,data,false,'等雨停').results.length,2)
  assert.equal(hasRead(data,book,here(0)),false)
  noteVisit(data,book,panel('b',2))
  assert.equal(comicIndex(book,data,false,'第一行').results.length,0)
  noteVisit(data,book,here(2,'spotlight','a'))
  assert.equal(comicIndex(book,data,false,'第一行').results.length,1)
  assert.equal(hasRead(data,book,here(1)),false)
})
test('F. The long comic retains all lines in search and both complete speaker histories',()=>{
  const work={...book,comic:parseManifest(longComic())}
  const notes=emptyNotes()
  assert.equal(work.comic.routes.length,36)
  assert.equal(work.comic.routes.flatMap(r=>r.stops).length,227)
  assert.equal(comicIndex(work,notes,false,'风声').results.length,0)
  assert.equal(comicIndex(work,notes,true,'风声').results.length,1773)
  const {names}=comicIndex(work,notes,true,'',true)
  assert.equal(names.get('甲').length,903)
  assert.equal(names.get('乙').length,870)
})
test('bad optional rows and mixed rendering are rejected for publication, never hiding an online page',()=>{
  for(const change of [
    {dialogue:{lines:[{id:'bad',text:'重复'}]}},
    {transcript:[{id:'x',panelId:'missing',text:'错格'}]},
    {transcript:[{id:'x',text:'试读',regions:[{rect:[0,0,2,1]}]}]},
    {transcript:[{id:'x',kind:'scene',sceneId:'no'}]},
    {transcript:[{id:'x',kind:'pause',ms:1}]},
    {transcript:[{id:'x',text:'重复'},{id:'x',text:'重复'}]},
    {transcript:[{id:'x',kind:'action',speaker:'猜测',text:'a'}]},
    {translations:{en:{lines:{misspelled:'a'}}}},
  ]){
    const v=structuredClone(sample)
    Object.assign(v.chapters[0].pages[0],change)
    assert.throws(()=>parseManifest(v))
    const fallback=parseManifest(v,{reading:true}).chapters[0].pages[0]
    assert.equal(fallback.src,'one.webp')
    assert.equal(fallback.dialogue,undefined)
  }
})
test('planner separates narrative, unassigned artwork and actual speaker-linked lines without any excerpts',()=>{
  const stats=readingPlan(parseManifest(longComic()))
  const t=stats.totals
  assert.deepEqual([stats.summary.pages,t.dialogueLines,t.signedLines,t.linkedLines,t.panels,t.textRegions,t.actions,t.authorRoutes,t.routeStops],
    [435,1773,1773,1773,1270,2992,422,36,227])
  assert.equal(stats.guide.description,422)
  assert.equal(stats.coverage.speaker.percent,100)
  assert.equal(stats.capabilities.imageText,'unverified')
  assert.ok(stats.capabilities.direct.includes('people'))
  assert.ok(stats.capabilities.direct.includes('roleVoices'))
  assert.equal(stats.capabilities.counts.roleVoices,435)
  assert.equal(t.voicedSpeakers,2)
  assert.ok(!stats.capabilities.direct.includes('dynamicBubbles'))
  assert.doesNotMatch(JSON.stringify(stats),/风声|窗帘|风向/)
  const plan=readingPlan(comic)
  assert.equal(plan.totals.narration,1)
  assert.equal(plan.totals.sceneRegions,2)
  assert.ok(plan.reviewFlags.some(x=>x.reason==='unplacedPageText'&&x.page===3))
  assert.ok(plan.reviewFlags.some(x=>x.reason==='parallelPageText'&&x.page===1))
  const old=readingPlan(parseManifest({title:'book',chapters:[{pages:[{src:'one.png',panels:a.panels,dialogue:{lines:[{id:'z',text:'Z'}]}}]}]}))
  assert.equal(old.totals.silentPanels,0)
  assert.equal(old.totals.unassignedPanels,4)
  assert.ok(old.reviewFlags.some(x=>x.reason==='possibleDuplicateBubbles'))
})
test('published example and offline preview keep author order, sign references and translated pauses',()=>{
  const dir='public/samples/printed'
  const check=(...args)=>JSON.parse(execFileSync(process.execPath,['public/kit/check-comic.mjs',dir,'--json',...args]))
  const plan=check('--release','--strict','--reading-plan')
  assert.equal(plan.ok,true)
  assert.equal(plan.readingPreview,undefined)
  assert.doesNotMatch(JSON.stringify(plan.readingPlan),/小满|拜托你了|That’s my handwriting/)
  const {coverage,totals}=plan.readingPlan
  assert.deepEqual([totals.dialogueLines,totals.signedLines,totals.narration,totals.panels],[3,3,3,12])
  assert.equal(coverage.speaker.percent,100)
  assert.equal(coverage.translations[0].lines.percent,100)
  assert.equal(coverage.translations[0].sceneText.percent,100)
  const {readingPreview}=check('--reading-preview','1:2:en')
  assert.deepEqual(readingPreview.steps.map(x=>x.kind),['画内字','台词','停顿','旁白'])
  assert.equal(readingPreview.steps[2].pauseMs,1200)
  assert.equal(readingPreview.steps[0].text,'To me, ten years ago')
  const demo=parseManifest(JSON.parse(readFileSync(dir+'/comic.json')))
  for(const page of demo.chapters.flatMap(c=>c.pages)){
    assert.deepEqual(readFileSync(dir+'/'+page.src),readFileSync('public/samples/wind/'+page.src))
    assert.ok(!page.dialogue)
  }
})
test('marking plans may add a new transcript or reposition existing words, never edit or reorder the manuscript',async()=>{
  const base=await original(JSON.stringify(sample))
  const full=templateFor(base)
  assert.equal(applyChanges(base,full).text,base.text)
  assert.doesNotMatch(JSON.stringify(full),/等雨停|在等谁|明天见/)
  const ref={chapter:1,page:1,src:a.src}
  const script=structuredClone(a.transcript)
  delete script[1].regions
  script[2].regions=[{rect:[.5,.35,.24,.15]}]
  const patch=adjustments(ref,a,a.panels,[],undefined,undefined,script)
  assert.equal(patch.textPositions[0].regions,null)
  const result=applyChanges(base,changeSet(base,[patch]))
  assert.deepEqual(result.changes,[{...ref,fields:['textPositions'],lineIds:['second','again']}])
  assert.deepEqual(result.comic.chapters[0].pages[0],{...a,transcript:script})
  assert.equal(identity(base.comic),identity(result.comic))
  const make=fields=>applyChanges(base,changeSet(base,[{...ref,...fields}]))
  for(const change of [{transcript:script},{textPositions:[{id:'again',speaker:'伪造'}]},{textPositions:[{id:'again',panelId:'unknown'}]},
    {textPositions:[{id:'again',regions:[]}]},{textPositions:[{id:'again'},{id:'again'}]}])assert.throws(()=>make(change))
  assert.throws(()=>adjustments(ref,a,a.panels,[],undefined,undefined,script.reverse()))
  const blank=await original(JSON.stringify({title:'test',chapters:[{pages:[a.src]}]}))
  const added=applyChanges(blank,changeSet(blank,[{...ref,panels:a.panels,transcript:a.transcript}]))
  assert.deepEqual(added.changes[0].fields,['panels','transcript'])
  assert.equal(added.comic.chapters[0].pages[0].transcript[0].speaker,'甲')
})
test('release is opt-in, preserves only approved metadata and avoids giving out original words in translation-only exports',()=>{
  const local={...book,source:{kind:'local'},localFile:name=>new File(['webp'],name)}
  const output=(options={},selection=[true,true])=>prepareVolume(local,selection,'作品','作者',options)
  const plain=output()
  assert.doesNotMatch(plain.data,/transcript|routes|明天|等雨|坏天气|episode|寄给海/)
  const langs={languages:{en:{text:true,sceneText:true}}}
  const trans=output(langs)
  assert.match(trans.data,/For the rain to stop/)
  assert.doesNotMatch(trans.data,/second|甲|乙|明天见|等雨|transcript|regions/)
  assert.throws(()=>output({printed:true}),/画内文字/)
  assert.throws(()=>output({routes:true},[true,false]),/导读/)
  const flags={...langs,printed:true,pageNames:true,sceneText:true}
  const noPanels=output(flags)
  assert.doesNotMatch(noPanels.data,/panelId/)
  const complete=output({...flags,panels:true,routes:true,reading:true,chapterTitles:true})
  assert.equal(complete.comic.routes.length,1)
  assert.deepEqual(complete.comic.chapters[0].pages[0].transcript,a.transcript)
  assert.equal(complete.comic.chapters[0].pages[0].episode,256)
  assert.equal(complete.images.size,plain.images.size)
  assert.equal(comicWords(b,'en'),'Please return after the rain.')
  assert.equal(comicWords(b,'').match(/请在雨停后回来/g).length,1)
})
test('opt-in append alerts require every old path in order, and never download artwork or save path names',async()=>{
  const old=await withPages(book)
  assert.equal(watched([{key:'book',baseline:old}]).length,1)
  assert.doesNotMatch(JSON.stringify(old),/\.webp/)
  assert.deepEqual(watched([{key:'book',baseline:{...old,pages:{counts:[1],hash:'x'}}}]),[])
  const copy=()=>structuredClone(book)
  const edited=copy()
  const p=edited.comic.chapters[0].pages[0]
  p.title='新标题';p.episode=14;p.translations={};p.text='修字';p.panels=[];p.transcript=[]
  edited.comic.cover='image.webp';edited.comic.lite=true
  assert.deepEqual(await appendedPages(old,edited),[])
  const [vol,extra]=edited.comic.chapters
  vol.pages.push({src:'another.webp',episode:260,title:'晴天'})
  extra.pages.push({src:'s5.webp'},{src:'s6.webp'})
  assert.deepEqual(additions(old,edited),[])
  assert.deepEqual(await appendedPages(baseline(book),edited),[])
  const news=await appendedPages(old,edited)
  assert.deepEqual(news.map(x=>[x.chapter,x.page,x.count]),[[0,4,1],[1,4,2]])
  assert.match(news[0].title,/第 260 话 晴天/)
  assert.equal(news[1].title,'番外 巴菲特篇 · 第 5 页')
  for(const path of ['s1.webp','one.webp']){
    const repeated=copy()
    repeated.comic.chapters[1].pages.push({src:path})
    assert.equal(await appendedPages(old,repeated),null)
  }
  for(const update of [v=>v.reverse(),v=>v.splice(1,1),v=>v.splice(1,0,{src:'insert.png'}),v=>v[2].src='new.jpg']){
    const work=copy()
    update(work.comic.chapters[1].pages)
    assert.equal(await appendedPages(old,work),null)
  }
})
test('stable transcript and panel IDs prevent reading history unlocking different content after inserts',()=>{
  const data=emptyNotes()
  noteVisit(data,book,line('second'))
  noteVisit(data,book,panel('c'))
  const changed=structuredClone(book)
  const page=changed.comic.chapters[0].pages[0]
  page.transcript.unshift({id:'added',text:'新行',kind:'narration'})
  page.panels.reverse()
  const restored=readNotes(changed,JSON.parse(JSON.stringify(data)))
  assert.ok(hasRead(restored,changed,line('second')))
  assert.ok(hasRead(restored,changed,panel('c')))
  assert.ok(!hasRead(restored,changed,line('first')))
  assert.ok(!hasRead(restored,changed,panel('b')))
  assert.ok(!hasRead(restored,changed,line('added')))
})
test('share checks resolve only the printed artwork and identify a translated cue vs. an original-language fallback',()=>{
  const url=PUBLIC_URL+'?repo=author/test&ref=main&ch=1&page=1&lang=en&focus=transcript&cue='
  const check=id=>publicTarget(url+id,source,comic,false)
  assert.equal(check('second').subtitle,'translation')
  assert.equal(check('again').subtitle,'originalFallback')
  assert.deepEqual(check('first').files,['one.webp'])
  assert.throws(()=>check('no-longer-here'))
  assert.match(check('second').reader,/focus=transcript&cue=second/)
})
test('volume and extra names survive without renumbering or duplicating a complete old page title',()=>{
  assert.equal(comicLocation(comic.chapters[0].title,0,a,0),'第 13 卷 寄给海的七封信 · 第 256 话 坏天气')
  assert.equal(comicLocation('番外 巴菲特篇',22,{},3,true),'番外 巴菲特篇 · 第 4 页')
  assert.equal(pageLabel({title:'第 256 话 坏天气',episode:256},0),'第 256 话 坏天气')
  assert.equal(pageLabel({title:'第 4 页'},3),'第 4 页')
  assert.equal(pageLabel({},0),'第 1 页')
})
