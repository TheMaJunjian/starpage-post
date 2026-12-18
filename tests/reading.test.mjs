import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {unzipSync,strFromU8} from 'fflate'
import {parseManifest,serialize} from '../src/model.ts'
import {parseNovel} from '../src/novel.ts'
import {chapterLimits,chapterProblem} from '../src/novelChecks.ts'
import {emptyNotes,noteVisit,hasRead,readNotes,encodeRoute,decodeRoute,spotId,readSpot,comicSpot} from '../src/notebook.ts'
import {anchorSpot,guideHere,knownCharacters} from '../src/guideAccess.ts'
import {comicIndex,comicPassages,searchStory} from '../src/readingText.ts'
import {readShape,containsPoint,panelClip,resizePanel} from '../src/panelShape.ts'
import {sceneRegions} from '../src/guided.ts'
import {additions,baseline,watched} from '../src/subscriptions.ts'
import {snapshotLink} from '../src/revision.ts'
import {portableNovel,portableFrames,comicMetadata} from '../src/portable.ts'
import {prepareVolume} from '../src/publish.ts'

const source={kind:'github',repo:'author/work',ref:'main',path:'books/风'}
const page={ch:1,page:1},later={ch:1,page:2},first={...page,line:'why'},second={...page,line:'changed'}
const file=f=>JSON.parse(readFileSync('public/samples/'+f,'utf8'))
const ferry=file('ferry/comic.json')
const raw={...ferry,reading:[
  {kind:'note',at:first,title:'这句话',text:'只在第一句'},
  {kind:'character',at:second,title:'另一人',text:'后面才出现的名字'},
  {kind:'description',at:first,text:'看向岸边。'},
  {kind:'echo',at:second,to:first,title:'前文'},
]}
const book={source,comic:parseManifest(raw)}
const wind={source,comic:parseManifest(file('wind/comic.json'))}
const story={source:{...source,novel:true},novel:parseNovel(file('wind-text/novel.json'))}
const spot=a=>anchorSpot(book,a)
const bad=(kind,extra={})=>({kind,title:'不应通过',at:page,...extra})
const manifest=reading=>({...ferry,reading})
test('guide links are local locators only, bounded and explicit, and a bad optional card never breaks remote reading',()=>{
  const item=to=>bad('companion',{to})
  for(const to of ['//outside.tld','https://outside.tld/','?local=x&ch=1&p=2','?repo=bad&ch=1&p=2',
    '?sample=wind-text&ch=0&p=2','?sample=a&repo=a/b&ch=1&p=1','?repo=a/b&path=../book&ch=1&p=2',
    '?sample=abc&ch=1&p=3&p=4','?sample=abc&ch=1&p=2#route=anything','?repo=a/b&ch=1&p=2&token=BAD',
    '?repo=a/b&ch=1&p=2&ref=../bad','?repo=a/b&ch=3&page=1','?sample=wind-text&ch=1&p=1%0a']){
    assert.throws(()=>parseManifest(manifest([item(to)])),/reading/)
  }
  const good=item('?repo=aaa/bbb&path=story&ch=1&p=2')
  assert.match(parseManifest(manifest([good])).reading[0].to,/format=novel/)
  assert.equal(parseManifest(manifest([item('bad'),good]),{reading:true}).reading.length,1)
  assert.equal(parseNovel({...story.novel,cover:'a.png',reading:[item('bad')]},{reading:true}).reading,undefined)
})
test('structural checks reject dangling panels, choices, ambiguous forward hints, private fields and invalid crops',()=>{
  for(const it of [
    bad('behind',{text:'公开批注',secret:'草稿'}),bad('echo',{at:first,to:second}),bad('echo',{at:first,to:first}),
    bad('choice',{to:page}),bad('choice',{to:{...page,page:99}}),bad('choice',{to:{...first,panel:'x'}}),
    bad('note',{text:'a',at:{...page,panel:'absent'}}),bad('description',{text:'a',at:{...page,line:'absent'}}),
    bad('detail',{steps:[{rect:[.8,0,.6,.5]}]}),bad('detail',{at:first,steps:[{rect:[0,0,.6,.5]}]}),
    bad('character',{text:'  '}),bad('unknown')]){
    assert.throws(()=>parseManifest(manifest([it])),/reading/)
  }
  const choice=bad('choice',{at:first,to:second})
  assert.throws(()=>parseManifest(manifest([choice,choice])),/重复/)
  assert.deepEqual(parseManifest(JSON.parse(serialize(wind.comic))).reading,wind.comic.reading)
})
test('only viewed dialogue can unlock characters, prior lines and echoes, never clean-art pauses or jumps',()=>{
  const data=emptyNotes(),a=spot(first),b=spot(second)
  noteVisit(data,book,{...a,phase:'before',pace:'art'})
  assert.equal(hasRead(data,book,a),false)
  assert.deepEqual(guideHere(book,data,{...a,phase:'after'}),[])
  assert.deepEqual(knownCharacters(book,data),[])
  noteVisit(data,book,b)
  assert.equal(knownCharacters(book,data).length,1)
  assert.equal(guideHere(book,data,b).some(it=>it.kind==='echo'),false)
  assert.equal(guideHere(book,data,a).length,1)
  noteVisit(data,book,a)
  assert.equal(guideHere(book,data,b).some(it=>it.kind==='echo'),true)
  assert.equal(comicIndex(book,data,false,'岸边').results.length,1)
  assert.deepEqual(comicPassages(book,a,'',false).map(r=>r.kind),['动作','台词'])
  assert.ok(comicPassages(book,a,'en',false)[0].original.includes('上船'))
  assert.equal(comicPassages(book,{...a,phase:'before'},'',false).length,0)
})
test('chapter progress respects actual visible ranges, skipped text and independent translated paragraphs',()=>{
  const data=emptyNotes()
  const a=anchorSpot(story,{ch:1,p:8}),b=anchorSpot(story,{ch:3,p:11})
  noteVisit(data,story,b)
  noteVisit(data,story,{...a,language:'en'},[4,8])
  assert.equal(hasRead(data,story,a),false)
  assert.equal(guideHere(story,data,b).length,0)
  noteVisit(data,story,a,[7,9])
  noteVisit(data,story,a,[2,3])
  assert.equal(hasRead(data,story,{...a,paragraph:4}),false)
  assert.equal(guideHere(story,data,b)[0].kind,'echo')
  assert.equal(guideHere(story,data,a,9)[0].kind,'companion')
  assert.equal(guideHere(story,data,{...a,language:'en'},9).length,0)
  assert.equal(guideHere(story,data,a,6).length,0)
})
test('read-only novel search fetches just chapters seen, honors abort and never includes skipped paragraphs',async()=>{
  const data=emptyNotes(),files=[]
  const novel={...story,loadText:async f=>{files.push(f);return '风一\n风二\n风三'}}
  const a=anchorSpot(novel,{ch:1,p:2})
  noteVisit(data,novel,a)
  const call=(signal)=>searchStory(novel,data,'风','',false,signal,()=>{})
  assert.deepEqual((await call(new AbortController().signal)).results.map(r=>r.text),['风二'])
  assert.equal(files.length,1)
  await assert.rejects(call(AbortSignal.abort()),{name:'AbortError'})
})
test('history holds only position data, merges overlapping ranges and discards stale or unsafe routes',()=>{
  const data=emptyNotes(),a=spot(first),b=spot(second)
  for(const s of [a,a,b,a])noteVisit(data,book,s)
  assert.equal(data.recent[0].times,2)
  const route={name:'自选',stops:[b,a]}
  const hash=encodeRoute(route)
  assert.deepEqual(decodeRoute(book,hash).stops.map(spotId),[b,a].map(spotId))
  assert.doesNotMatch(decodeURIComponent(hash),/webp|上船|阿宁|https|github/)
  const stale=structuredClone(book);stale.comic.chapters[0].pages[0].src='changed.webp'
  assert.equal(decodeRoute(stale,hash),undefined)
  assert.equal(decodeRoute(book,'#route=%invalid'),undefined)
  for (const change of [{language:'__proto__'},{language:'xx_no_such_edition'},{focus:['page']}]){
    assert.equal(decodeRoute(book,encodeRoute({name:'错误位置',stops:[{...a,...change}]})),undefined)
  }
  assert.equal(readSpot(story,{chapter:0,page:0,paragraph:20000}),undefined)
  assert.equal(readSpot(story,{chapter:0,page:0,paragraph:19999,language:'en'}).language,'en')
  const plain=comicSpot(wind,{chapter:0,page:1,focus:'page'},{language:'',images:false})
  assert.equal(spotId(plain),spotId(readSpot(wind,plain)))
  assert.equal(decodeRoute({...book,source:{kind:'local'}},hash),undefined)
  assert.equal(readNotes(stale,{...data,pins:[a]}).pins.length,0)
  assert.doesNotMatch(JSON.stringify(data),/webp|上船|阿宁|https|github/)
})
test('chapter-aware subscription detects appended and inserted chapters and leaves edits or reorders alone',()=>{
  const novel=story.novel
  const before=baseline(story)
  const test=chapters=>additions(before,{novel:{...novel,chapters}})
  assert.deepEqual(test([...novel.chapters].reverse()),[])
  assert.deepEqual(test([...novel.chapters.slice(0,1),{id:'extra'},...novel.chapters.slice(1)]),[1])
  assert.equal(test([{id:'x'},{id:'y'},...novel.chapters.slice(1)]),null)
  assert.deepEqual(watched([{key:'x',baseline:before},{key:'bad',baseline:{ids:['a']}}]).map(w=>w.key),['x'])
  assert.deepEqual(additions(baseline(wind),{comic:{chapters:wind.comic.chapters.map(c=>({...c,title:'edited'}))}}),[])
})
test('complex contours clip holes, hide signs and move proportionally with the coordinate tool',()=>{
  const rect=[0,0,1,1]
  const shape={outline:[[0,0],[1,0],[.75,1],[0,1]],holes:[[[.3,.3],[.6,.3],[.6,.6],[.3,.6]]]}
  const panel={id:'one',rect,...readShape(shape,rect,'test')}
  assert.equal(containsPoint(panel,[.43,.43]),false)
  assert.equal(containsPoint(panel,[.95,.98]),false)
  assert.equal(containsPoint(panel,[.7,.7]),true)
  const scaled=resizePanel(panel,[.5,.5,.5,.5])
  assert.equal(containsPoint(scaled,[.7,.7]),false)
  assert.equal(containsPoint(scaled,[.85,.85]),true)
  assert.match(panelClip(panel,'fog'),/^polygon\(evenodd,/)
  const regions=sceneRegions({panels:[panel],sceneText:[{id:'yes',rect:[.65,.65,.1,.1]},{id:'no',rect:[.3,.3,.2,.2]}]},
    {focus:'spotlight',cue:panel.id})
  assert.deepEqual(regions.map(it=>it.id),['yes'])
  assert.equal(portableFrames({panels:[panel]},101,101),'<frame points="0,0 100,0 75,100 0,100"/>')
})
test('invalid contours fail release checks and retain the valid rectangle when reading',()=>{
  const rect=[0,0,1,1],hole=[[.2,.2],[.4,.2],[.3,.4]]
  for(const shape of [{outline:[[0,0],[1,1],[0,1],[1,0]]},{holes:[hole,hole]},
    {outline:[[0,0],[1,0],[0,1]],holes:[[[.8,.8],[.8,.7],[.9,.7]]]},
    {outline:[[0,0],[2,0],[0,1]]},{outline:[[0,0],[1,0],[1,1],[0,0]]}]){
    const bad={title:'边界',chapters:[{pages:[{src:'p.png',panels:[{id:'one',rect,...shape}]}]}]}
    assert.throws(()=>parseManifest(bad),/outline|holes/)
    assert.deepEqual(parseManifest(bad,{reading:true}).chapters[0].pages[0].panels,[{id:'one',rect}])
  }
})
test('release selection keeps annotations private by default and refuses a shifted chapter or page map',()=>{
  const local={...wind,source:{kind:'local'},localFile:()=>new File(['abc'],'p.webp')}
  const volume=(settings,selected=[true,true,true])=>prepareVolume(local,selected,'书','我',settings)
  assert.ok(!volume({}).comic.reading)
  assert.ok(!volume({ranges:['1']}).data.includes('从信封到灯塔'))
  assert.equal(volume({reading:true}).comic.reading.length,wind.comic.reading.length)
  assert.throws(()=>volume({reading:true,ranges:['1']}),/原页码/)
  assert.throws(()=>volume({reading:true},[false,true,true]),/原页码/)
})
test('reading plans inventory positions and coverage using the downloadable standalone tools, with no excerpts',()=>{
  for(const [kind,dir] of [['comic','wind'],['novel','wind-text']]){
    const raw=execFileSync(process.execPath,['public/kit/check-'+kind+'.mjs','public/samples/'+dir,'--reading-plan','--strict'],{encoding:'utf8'})
    const {readingPlan:plan,ok}=JSON.parse(raw)
    assert.ok(ok);assert.equal(plan.kind,kind);assert.equal(plan.optional,true)
    assert.doesNotMatch(JSON.stringify(plan),/致十年|小满|灯塔|稿|纸飞机|http|\.webp|\.txt/)
    if(kind==='comic'){
      assert.equal(plan.summary.text,6)
      assert.equal(plan.choices.length,2)
      assert.deepEqual(plan.pages[1].sceneText,['envelope'])
    }else assert.equal(plan.chapters[0].paragraphs,17)
  }
})
test('novel checks validate both ends against actual reader paragraphs including title removal',()=>{
  const limits=chapterLimits(story.novel)
  const part=story.novel.chapters[0]
  assert.equal(limits.get(part.src),13)
  const text=new TextEncoder().encode(part.title+'\n正文')
  assert.equal(chapterProblem(text.length,text.buffer,part.src,part.title,limits.get(part.src)).code,'reading_paragraph')
  assert.equal(chapterProblem(text.length,text.buffer,part.src,part.title,1),undefined)
})
test('feedback snapshots require a full pinned hash for each displayed edition, excluding build-only sample paths',()=>{
  const pos=spot(first),edition={language:'',images:false},sha='a'.repeat(40),lite='f'.repeat(40)
  const link=(v,l=true,b=book)=>snapshotLink(b,pos,edition,l,v)
  assert.equal(link({sha:'main'},false),'')
  assert.equal(link({sha}),'')
  assert.equal(link({sha,lite:'light'}),'')
  assert.equal(link({sha},false,{...book,source:{kind:'sample',id:'ferry-pages'}}),'')
  assert.equal(link({sha,lite},true,{...book,source:{kind:'local'}}),'')
  assert.ok(link({sha,lite}).includes('liteRef='+lite))
  assert.ok(link({sha},false).endsWith('&quality=original'))
})
test('EPUB, TXT and comic metadata escape text and use only the selected entries',async()=>{
  const novel=parseNovel({title:'风 & <雨>',author:'<甲>',chapters:[{title:'选中',src:'1.md'}]})
  const files=[new File(['# 选中\n**开头**\n<script>不执行</script>\n> 引用'],'1.md'),new File(['未选草稿'],'2.md')]
  const archive=new Uint8Array(await (await portableNovel(novel,files,'epub')).arrayBuffer())
  assert.equal(archive[8],0)
  const zip=unzipSync(archive)
  assert.equal(Object.keys(zip)[0],'mimetype')
  assert.equal(strFromU8(zip.mimetype),'application/epub+zip')
  assert.match(strFromU8(zip['EPUB/c1.xhtml']),/<strong>开头<\/strong>/)
  assert.match(strFromU8(zip['EPUB/book.opf']),/风 &amp; &lt;雨&gt;/)
  assert.doesNotMatch(Object.values(zip).map(a=>strFromU8(a)).join(''),/<script>|未选草稿/)
  assert.doesNotMatch(await (await portableNovel(novel,files,'txt')).text(),/未选草稿|\*\*/)
  const {acbf,info}=comicMetadata({...wind.comic,title:'<雨>'},'1.webp',[{name:'1.webp',frames:''}])
  assert.match(acbf,/&lt;雨&gt;/);assert.match(info,/&lt;雨&gt;/)
})
