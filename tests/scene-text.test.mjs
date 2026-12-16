import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { applyChanges, original, templateFor } from '../src/annotations.ts'
import { metadata } from '../src/catalog.ts'
import { inspectComic, requiredLanguages } from '../src/checks.ts'
import { commandFor, repairRequest } from '../src/checkInputs.ts'
import { availableLanguages, resolveEdition } from '../src/editions.ts'
import { sceneRegions } from '../src/guided.ts'
import { identity } from '../src/lite.ts'
import { parseManifest, serialize } from '../src/model.ts'
import { prepareVolume } from '../src/publish.ts'

const sign={id:'store',kind:'sign',text:'海风茶室',rect:[0.05,0.08,0.42,0.14]}
const menu={id:'prices',kind:'menu',text:'柚子茶 18 元\n热牛奶 12 元',rect:[0.68,0.36,0.25,0.28]}
const english={store:'Sea Breeze Tea Room',prices:'Yuzu tea  ¥18\nHot milk  ¥12'}
const example=()=>structuredClone({src:'01.webp',sceneText:[sign,menu],translations:{en:{sceneText:english}}})
const manifest=page=>({version:1,title:'店铺',language:'zh-Hans',chapters:[{pages:[page]}]})
const getPage=data=>data.chapters[0].pages[0]
const check=(page,required=[])=>inspectComic({scope:'local',release:true,files:new Set(['comic.json','01.webp']),text:JSON.stringify(manifest(page)),required}).report

test('scene text is optional, tied to one original page and independent of page, art and dialogue coverage',()=>{
  const page=example()
  const comic=parseManifest(manifest(page))
  assert.deepEqual(getPage(comic),page)
  assert.deepEqual(parseManifest(JSON.parse(serialize(comic))),comic)
  assert.deepEqual(resolveEdition(comic,{language:'EN'}),{language:'en',images:false})
  assert.equal(availableLanguages(comic)[0].sceneCount,2)
  assert.equal(availableLanguages(comic)[0].textCount,0)
  assert.equal(identity(comic),identity(parseManifest(manifest('01.webp'))))
  assert.deepEqual(metadata({kind:'sample',id:'x'},comic).translations,[])
  delete page.translations
  assert.deepEqual(getPage(JSON.parse(serialize(parseManifest(manifest(page))))),page)
  const dialogue={lines:[{id:'store',text:'来喝茶吧。'}]}
  const rich={...page,dialogue,translations:{en:{sceneText:english,text:'Come in for tea.',lines:{store:'Come in for tea.'},src:'en.webp'}}}
  assert.deepEqual(getPage(parseManifest(manifest(rich))),rich)
  assert.deepEqual(metadata({kind:'sample',id:'x'},parseManifest(manifest(rich))).translations,['en'])
})

test('malformed regions fail validation while the public reader keeps valid unrelated content',()=>{
  for (const mutate of [
    p=>p.sceneText=[],p=>p.sceneText.push(sign),p=>p.sceneText[1].id='bad id',
    p=>p.sceneText[0].kind='constructor',p=>p.sceneText[0].note='private',
    p=>p.sceneText[0].text=' ',p=>p.sceneText[0].rect=[0,.8,1,.3],
    p=>p.sceneText[0].rect=[0,0,0,.1],p=>p.sceneText[0].rect=[10,20,30,40],p=>p.sceneText[0].rect=[1,0,1e-10,1],
    p=>p.translations.en.sceneText='hi',p=>p.translations.en.sceneText={},
    p=>p.translations.en.sceneText.store='x'.repeat(2001),p=>p.translations.en.sceneText.prices='\u202e',
    p=>p.translations.en.sceneText.bad='missing',p=>delete p.sceneText,
  ]) {
    const p=example()
    p.translations.en.text='Full page'
    p.translations.en.src='translated.webp'
    mutate(p)
    assert.throws(()=>parseManifest(manifest(p)),/sceneText/)
    assert.equal(check(p).issues[0].code,'invalid_manifest')
    const safe=getPage(parseManifest(manifest(p),{reading:true}))
    assert.equal(safe.src,'01.webp')
    assert.deepEqual(safe.translations.en,{text:'Full page',src:'translated.webp'})
  }
  const p=example()
  p.translations.en.lines={bad:'no line with this ID'}
  assert.deepEqual(getPage(parseManifest(manifest(p),{reading:true})).translations.en.sceneText,english)
  delete p.sceneText
  assert.deepEqual(getPage(parseManifest(manifest(p),{reading:true})),{src:'01.webp'})
})

test('reports count translated IDs independently, enforce requested languages and name the first missing ID without quoting the text',()=>{
  const page=example()
  const wanted=requiredLanguages('EN,ja','scene')
  const good=check(page)
  assert.equal(good.ok,true)
  assert.deepEqual(good.languages,[])
  assert.deepEqual(good.sceneText,{pages:1,regions:2,languages:[{code:'en',translated:2,missing:0}]})
  for (const kind of ['any','text','images']) {
    const report=check(page,requiredLanguages('en',kind))
    assert.equal(report.ok,false)
    assert.deepEqual(report.issues[0].positions,[{chapter:1,page:1}])
  }
  page.translations.ja={text:'お茶をどうぞ。',sceneText:{store:'海風茶室'}}
  assert.equal(check(page).issues[0].code,'scene_translation_gap')
  const missing=check(page,wanted)
  assert.equal(missing.ok,false)
  assert.equal(missing.issues[0].code,'missing_scene_text')
  assert.equal(missing.issues[0].missing,1)
  assert.equal(missing.issues[0].field,'chapters[0].pages[0].translations.ja.sceneText.prices')
  assert.match(repairRequest(missing),/SCENE_TEXT_PROMPT\.txt/)
  assert.doesNotMatch(JSON.stringify(missing),/海风茶室|海風茶室|18|12/)
  assert.match(commandFor(missing),/--require-scene en,ja/)
  const absent=check('01.webp',wanted)
  assert.equal(absent.ok,false)
  assert.equal(absent.issues[0].code,'missing_scene_regions')
  page.translations.ja.sceneText.prices='ゆず茶 18元\nホットミルク 12元'
  assert.equal(check(page,[...wanted,...requiredLanguages('ja','text')]).ok,true)
})

test('publication requires source opt-in and separate translation opt-in per language',()=>{
  const p=example()
  p.translations.en.text='Full page'
  p.translations.ja={sceneText:{store:'海風茶室'}}
  const book={source:{kind:'local'},comic:parseManifest(manifest(p)),localFile:()=>new File(['x'],'file.webp')}
  function release(options) {
    return getPage(prepareVolume(book,[true],'书','作者',options).comic)
  }
  const languages={en:{text:true,sceneText:true},ja:{text:true}}
  assert.deepEqual(release({languages}),{src:'ch01/001.webp',translations:{en:{text:'Full page'}}})
  assert.deepEqual(release({sceneText:true}),{src:'ch01/001.webp',sceneText:p.sceneText})
  assert.deepEqual(release({sceneText:true,languages}).translations,{en:p.translations.en})
  assert.deepEqual(release({sceneText:true,languages:{ja:{sceneText:true}}}).translations,{ja:p.translations.ja})
})

test('position corrections cannot overwrite original lettering, translations, numbering or unrelated fields',async()=>{
  const page=example()
  const base=await original(JSON.stringify(manifest(page)))
  const template=templateFor(base)
  assert.deepEqual(template.pages[0].scenePositions,page.sceneText.map(({id,rect})=>({id,rect})))
  assert.deepEqual(applyChanges(base,template).changes,[])
  const rect=[.1,.1,.2,.2]
  template.pages[0].scenePositions=[{id:'prices',rect}]
  const result=applyChanges(base,template)
  assert.deepEqual(result.changes,[{chapter:1,page:1,src:'01.webp',fields:['scenePositions'],sceneIds:['prices']}])
  const after=getPage(JSON.parse(result.text))
  assert.deepEqual(after.sceneText,[sign,{...menu,rect}])
  assert.deepEqual(after.translations,page.translations)
  for (const bad of [[],[{id:'no',rect}],[sign],[{id:'prices',rect,text:'x'}],[{id:'store',rect},{id:'store',rect}],[{id:'store',rect:[-1,0,.1,.1]}]]) {
    template.pages[0].scenePositions=bad
    assert.throws(()=>applyChanges(base,template))
  }
  assert.deepEqual(getPage(base.comic),page)
})

test('downloadable checker verifies real bilingual handwriting, a movie ticket and missing scene translations',()=>{
  const run=(name,langs)=>{
    const result=spawnSync(process.execPath,['public/kit/check-comic.mjs','public/samples/'+name,'--json','--require-scene',langs],{encoding:'utf8'})
    const report=JSON.parse(result.stdout)
    assert.equal(result.status,report.ok?0:1)
    return report
  }
  const wind=run('wind','en,ja')
  assert.equal(wind.ok,true)
  assert.equal(wind.sceneText.regions,1)
  assert.equal(run('fog','en').ok,true)
  const gap=run('fog','en,ja')
  assert.equal(gap.issues[0].page,3)
  assert.equal(gap.issues[0].code,'missing_scene_text')
  assert.equal(run('wind-text','en').issues[0].code,'novel_no_scene')
  assert.match(readFileSync('public/kit/comic.schema.json','utf8'),/sceneRegion/)
})

test('the AI handoff and public format provide the same executable page example, independent of whole-page translations',()=>{
  const index=JSON.parse(readFileSync('public/ai.json','utf8'))
  assert.ok(index.workflows.sceneText.endsWith('/kit/SCENE_TEXT_PROMPT.txt'))
  const prompt=readFileSync('public/kit/SCENE_TEXT_PROMPT.txt','utf8')
  const guide=readFileSync('docs/scene-text.md','utf8')
  const page=JSON.parse(prompt.match(/^\{\r?\n[\s\S]*?^\}/m)[0])
  assert.deepEqual(page,JSON.parse(guide.match(/^\{\r?\n[\s\S]*?^\}/m)[0]))
  assert.deepEqual(page.translations.en.sceneText,english)
  const report=inspectComic({scope:'manifest',text:JSON.stringify(manifest(page)),required:requiredLanguages('en','scene')}).report
  assert.equal(report.ok,true)
  assert.equal(report.sceneText.languages[0].translated,2)
  assert.equal(report.languages.length,0)
  for(const name of ['AI','TRANSLATE','TRAILER','GUIDED','LITE','UPDATE','RELEASE']) {
    assert.match(readFileSync('public/kit/'+name+'_PROMPT.txt','utf8'),/SCENE_TEXT_PROMPT\.txt/)
  }
})

test('cropped panel and linked dialogue views reveal only the current panel, even if a sign crosses its edge',()=>{
  const page={...example(),panels:[{id:'first',rect:[0,0,.69,1]},{id:'second',rect:[.69,0,.31,1]}],
    dialogue:{lines:[{id:'enter',panelId:'first',text:'请进。'},{id:'order',panelId:'second',text:'一杯热牛奶。'}]}}
  const crossing={id:'third',rect:[.65,0,.25,.2],text:'明日休业'}
  page.sceneText.push(crossing)
  for (const [focus,cue] of [['panels','first'],['linked','enter']]) {
    assert.deepEqual(sceneRegions(page,{focus,cue}),[sign])
  }
  assert.deepEqual(sceneRegions(page,{focus:'linked',cue:'order'}),[menu,crossing])
  assert.deepEqual(sceneRegions(page,{focus:'page',cue:'first'}),[sign,menu,crossing])
  assert.deepEqual(sceneRegions(page,{focus:'panels'}),[sign,menu,crossing])
})
