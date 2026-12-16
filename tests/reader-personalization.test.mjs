import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { unzipSync } from 'fflate'
import { appearance } from '../src/novelAppearance.ts'
import { moveBox, panelBox } from '../src/crop.ts'
import { allowsPostcard, imagePaths, parseManifest, serialize } from '../src/model.ts'
import { inspectComic } from '../src/checks.ts'
import { identity } from '../src/lite.ts'
import { displayPage } from '../src/editions.ts'
import { prepareVolume } from '../src/publish.ts'

const wind=JSON.parse(readFileSync('public/samples/wind/comic.json','utf8'))
const read=data=>inspectComic({scope:'manifest',text:JSON.stringify(data)})
const manifest=(page,author='笔名')=>({title:'一封信',author,language:'zh-Hans',chapters:[{pages:[page]}]})

test('old novel settings remain valid and defaults never opt into an image or animation',()=>{
  const base=appearance(false)
  assert.equal(base.paper,'star')
  assert.equal(base.photo,false)
  assert.equal(base.meteors,false)
  assert.equal(appearance(true).paper,'night')
  const old={font:'sans',size:22,wide:true,spacing:2.3,paper:'white'}
  assert.deepEqual(appearance(true,old),{...base,...old})
  const v=appearance(false,{paper:'__proto__',photo:'true',meteors:1,tracking:-2,size:500,margin:1.8,
    paragraph:Infinity,brightness:0,opacity:4000,blur:200,spacing:'2'})
  assert.deepEqual(v,{...base,size:32,margin:2,brightness:40,opacity:100,blur:16})
})

test('moving, drawing backwards and resizing at each corner stay within the page',()=>{
  const from={x:.42,y:.53}
  const box={x:.2,y:.35,w:.4,h:.25}
  for (const handle of ['nw','ne','sw','se','move','new']) {
    for (const x of [-1,0,.32,.42,.86,1,2]) for (const y of [-1,0,.1,.53,.84,1,2]) {
      const b=moveBox({from,box,handle},{x,y})
      assert.ok(b.x>=0 && b.y>=0 && b.w>.044 && b.h>.044 && b.x+b.w<=1.000001 && b.y+b.h<=1.000001)
      if (handle==='move') { assert.equal(b.w,box.w);assert.equal(b.h,box.h) }
    }
  }
  assert.equal(panelBox({x:0,y:0,w:1,h:1}).y,0)
})

test('postcard flags round trip without changing the image index, and the starter kit does not grant permissions',()=>{
  const book=parseManifest(wind)
  assert.deepEqual(parseManifest(JSON.parse(serialize(book))),book)
  const {report}=inspectComic({scope:'local',release:true,text:JSON.stringify(wind),files:new Set(['comic.json',...imagePaths(book)])})
  assert.equal(report.ok,true)
  assert.deepEqual(report.postcards,{original:2,translations:1})
  const files=unzipSync(readFileSync('public/kit/manga-template.zip'))
  const template=JSON.parse(new TextDecoder().decode(files['comic.json']))
  assert.doesNotMatch(JSON.stringify(template),/postcard/)
  assert.equal(identity(parseManifest(template)),identity(book))
  for (const flag of [true,false]) {
    const single=parseManifest(manifest({src:'1.png',postcard:flag}))
    assert.equal(JSON.parse(serialize(single)).chapters[0].pages[0].postcard,flag)
  }
})

test('each displayed image requires its own positive flag and a public credit, even on fallback',()=>{
  const page={src:'1.png',translations:{en:{src:'en.webp',postcard:true},ja:'訳'}}
  const {comic,report}=read(manifest(page))
  assert.deepEqual(report.postcards,{original:0,translations:1})
  const p=comic.chapters[0].pages[0]
  const can=(language,images,missing=[])=>{
    const current=displayPage(p,{language,images},new Set(missing))
    return allowsPostcard(comic,current.translated?current.translation:p)
  }
  assert.equal(can('en',true),true)
  assert.equal(can('en',false),false)
  assert.equal(can('en',true,['en.webp']),false)
  assert.equal(can('ja',true),false)
  assert.equal(can('',false),false)
  for (const data of [
    manifest({src:'1.png',postcard:true},''),
    manifest({src:'1.png',postcard:'true'}),
    manifest({src:'1.png',translations:{ja:{postcard:true,text:'訳'}}}),
    {...manifest('1.png'),postcard:true},
    {...manifest('1.png'),chapters:[{postcard:true,pages:['1.png']}]},
  ]) {
    const result=read(data)
    assert.ok(result.comic)
    assert.equal(result.report.ok,false)
    assert.ok(result.report.issues.some(issue=>issue.code==='invalid_postcard'))
    assert.equal(allowsPostcard(result.comic,result.comic.chapters[0].pages[0]),false)
  }
  const film=JSON.parse(readFileSync('public/samples/fog/comic.json','utf8'))
  const first=film.chapters[0].pages[0]
  film.chapters[0].pages[0]={...(typeof first==='string'?{src:first}:first),postcard:true}
  const result=read(film)
  assert.equal(allowsPostcard(result.comic,result.comic.chapters[0].pages[0]),false)
  assert.ok(result.report.issues.some(issue=>issue.code==='invalid_postcard'))
})

test('release opts in by source page and language only, including after renumbering',()=>{
  const book={comic:parseManifest(wind),source:{kind:'local',id:'review'},localFile:()=>new File(['pic'],'pic.webp')}
  const make=(fields,author='作者',options={})=>prepareVolume(book,[true,false,false],'作品',author,{
    postcards:{0:fields},languages:{en:{images:true}},...options,
  })
  const first=make({original:'  ',en:''})
  assert.doesNotMatch(first.data,/postcard/)
  const sub=make({original:'2',en:'2'},'作者',{ranges:['2']})
  const p=sub.comic.chapters[0].pages[0]
  assert.equal(p.src,'ch01/001.webp')
  assert.equal(p.postcard,true)
  assert.equal(p.translations.en.postcard,true)
  const foreign=make({en:'1'})
  assert.equal(foreign.comic.chapters[0].pages[0].postcard,undefined)
  assert.equal(foreign.comic.chapters[0].pages[0].translations.en.postcard,true)
  assert.throws(()=>make({original:'1'},'  '),/署名/)
  assert.throws(()=>make({original:'1'},'作者',{ranges:['2']}),/没有选中/)
  assert.throws(()=>make({en:'1'},'作者',{languages:{en:{text:true}}}),/没有选中/)
  assert.throws(()=>make({ja:'1'}),/没有选中/)
  assert.throws(()=>make({original:'0'}),/页码/)
})
