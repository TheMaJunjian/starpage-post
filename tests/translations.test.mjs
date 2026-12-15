import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { availableLanguages, displayPage, ORIGINAL, resolveEdition } from '../src/editions.ts'
import { imagePaths, inferComic, parseManifest, serialize } from '../src/model.ts'
import { loadLocal, readerLink } from '../src/sources.ts'
import { prepareVolume } from '../src/publish.ts'

const original = '01.png', english = 'translations/en/01.png'
const manifest = translations => ({
  title:'信',language:'zh-hans',chapters:[
    {pages:[{src:original,alt:'一封信',text:'你好！',translations},'02.png']},
    {pages:[{src:'03.png',translations:{en:'Goodbye!'}}]},
  ],
})
const source = manifest({
  EN:{src:english,text:'Hello!\nTo you.',alt:'A letter'},
  ja:'こんにちは！',
  'fr-ca':{src:'fr.png'},
})
const comic = parseManifest(source)
const first = comic.chapters[0].pages[0]

test('plain, text-only, image-only and bilingual pages round-trip without changing page counts', () => {
  assert.equal(comic.language,'zh-Hans')
  assert.deepEqual(first.translations.ja,{text:'こんにちは！'})
  assert.equal(first.translations.en.text,'Hello!\nTo you.')
  assert.deepEqual(availableLanguages(comic).map(({code,textCount,imageCount})=>[code,textCount,imageCount]),
    [['en',2,1],['ja',1,0],['fr-CA',0,1]])
  assert.deepEqual(imagePaths(comic),[original,english,'fr.png','02.png','03.png'])
  assert.deepEqual(parseManifest(JSON.parse(serialize(comic))),comic)
  assert.equal(inferComic(['ch01/1.webp','translations/en/ch01/1.webp','译图/1.png'],'图').chapters.length,1)
})

test('invalid translation fields are rejected before looking up files', () => {
  for (const invalid of [null,[],{EN:'Hi',en:'Hey'},{en:''},{en:[]},{en:{}},{en:{text:'a'.repeat(8001)}},
    {'../':'hi'},{'en_US':'hi'},{en:{src:'../file.png'}},{en:{src:'https://example.org/1.png'}},
    {en:{src:'a.svg'}},{en:{src:'a.webp',alt:'\u202e'}},JSON.parse('{"__proto__":"x"}')]) {
    assert.throws(()=>parseManifest(manifest(invalid)), /第 1 话第 1 页/)
  }
  assert.throws(()=>parseManifest({...source,language:'??'}),/language/)
})

test('reader links keep translated art separate from plain text and gracefully handle gaps', () => {
  const choice = resolveEdition(comic,{language:'EN',images:true})
  assert.deepEqual(choice,{language:'en',images:true})
  assert.equal(resolveEdition(comic,{language:'ja',images:true}).images,false)
  assert.equal(resolveEdition(comic,{language:'fr-ca'}).images,true)
  assert.equal(resolveEdition(comic,{language:'fr-ca',images:false}).images,false)
  assert.deepEqual(resolveEdition(comic,{language:'de',images:true}),ORIGINAL)
  const url = readerLink({kind:'github',repo:'u/my-comic',ref:'HEAD',path:'books/a'},{chapter:1,page:2},undefined,choice)
  assert.match(url,/repo=u\/my-comic&path=books\/a&ch=2&page=3&lang=en&images=1$/)
  const art = displayPage(first,choice,new Set())
  assert.equal(art.src,english)
  assert.equal(art.alt,'A letter')
  const fallback = displayPage(first,choice,new Set([english]))
  assert.equal(fallback.src,original)
  assert.equal(fallback.failed,true)
  assert.equal(fallback.translation.text,'Hello!\nTo you.')
  assert.equal(displayPage(comic.chapters[0].pages[1],choice,new Set()).src,'02.png')
  assert.equal(displayPage(first,{language:'en',images:false},new Set()).src,original)
})

function localFiles(data) {
  return [new File([JSON.stringify(data)],'comic.json'),...imagePaths(comic).map(name=>new File([name],name))]
}
test('export can omit translated material, even if translated art doubled as the cover', async () => {
  const book = await loadLocal(localFiles({...source,cover:english}))
  const included = prepareVolume(book,[true,false],'书','',{cover:true,languages:{
    en:{text:true,images:true},ja:{text:true},'fr-CA':{images:true},
  }})
  const yes = JSON.parse(included.data)
  assert.equal(yes.cover,'translations/en/ch01/001.png')
  assert.equal(yes.chapters[0].pages[0].translations.ja.text,'こんにちは！')
  assert.equal(included.images.size,4)
  const excluded = prepareVolume(book,[true,false],'书','',{transcripts:true,cover:true})
  assert.deepEqual([...excluded.images.keys()],['ch01/001.png','ch01/002.png'])
  const no = JSON.parse(excluded.data)
  assert.equal(no.cover,'ch01/001.png')
  assert.equal(no.chapters[0].pages[0].text,'你好！')
  assert.doesNotMatch(excluded.data,/translations|こんにちは|Goodbye|Hello/)
  const partial = await loadLocal(localFiles(source).filter(f=>f.name!==english))
  assert.equal(partial.image(english),'data:,')
  assert.throws(()=>prepareVolume(partial,[true,false],'书','',{languages:{en:{images:true}}}),/无法读取/)
  assert.doesNotThrow(()=>prepareVolume(partial,[true,false],'书',''))
})

test('example story has dialogue and matching translated files on every page', () => {
  const base = 'public/samples/wind/'
  const demo = parseManifest(JSON.parse(readFileSync(base+'comic.json','utf8')))
  for (const p of demo.chapters.flatMap(ch=>ch.pages)) {
    assert.ok(p.text && p.translations.ja.text && p.translations.en.text)
    assert.equal(p.translations.en.src,'translations/en/'+p.src)
    assert.ok(readFileSync(base+p.translations.en.src).length > 50000)
  }
})
