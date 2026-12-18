import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildCatalog,catalogEntry} from '../scripts/catalog.mjs'
import {browse, defaults, filtersFrom, genreTags, personalBooks, storePath} from '../src/catalog.ts'
import {parseManifest, volumeInfo} from '../src/model.ts'
import {repoSource} from '../src/sources.ts'

const load=path=>JSON.parse(readFileSync(path,'utf8'))
const source=load('catalog/works.json')
// Keep editorial ordering/filter examples stable as independent creators join.
const {works}=buildCatalog(source)
const empty={entries:[],favorites:[],marks:{}}
const [first,wind,stars,neon,tanuki,orbit,mountain,film,story]=works
const find=(filters={},data=empty)=>browse(works,{...defaults,...filters},data).selection.map(x=>x.book)
test('public directory publishes only reviewed fields and the approved book is featured first',()=>{
  assert.deepEqual(load('public/catalog.json'),buildCatalog())
  assert.equal(first.source.repo,'TheMaJunjian/astra-after-hours-comic')
  assert.equal(first.source.ref,'main')
  assert.equal(first.featured,true)
  assert.equal(first.volumes,22)
  assert.equal(first.pages,435)
  assert.equal(first.extras,1)
  assert.ok(first.coverSmall)
  assert.equal(works.length,9)
  assert.equal(film.preview,true)
  assert.equal(stars.novel,true)
  assert.equal(story.novel,true)
  assert.equal(first.lite.ref,'aimanpost-lite')
  assert.ok(works.every(b=>!('chapters' in b || 'marks' in b || 'support' in b) && b.source.kind!=='local'))
  const modified={...source.works[0],pagesData:'unapproved',token:'private',support:{anything:'unsafe'}}
  assert.deepEqual(buildCatalog({version:1,works:[modified]}).works[0],first)
})
test('listing generator fails closed on invalid fields, duplicates and unsafe paths',()=>{
  const raw=source.works[0]
  const check=(...works)=>buildCatalog({version:1,works})
  for (const patch of [{cover:'../test.webp'},{added:'2026-02-30'},{title:'x\ny'},{author:''},{tags:[]},
    {ref:'bad ref'},{repo:'bad'},{coverPreview:'covers/../book.webp'},{lite:{ref:'main',path:'../x'}},
    {volumes:56},{count:0},{pages:5},{intro:' '},{translations:['../en']}]) {
    assert.throws(()=>check({...raw,...patch}))
  }
  assert.throws(()=>check(raw,raw),/重复收录/)
  assert.throws(()=>check({...raw,featured:false}),/首页推荐/)
  assert.throws(()=>check({sample:'fog',added:raw.added,featured:true}),/预告/)
  const draft=catalogEntry(repoSource('artist/public','main','book'),readFileSync('public/samples/wind/comic.json','utf8'),raw.added)
  assert.equal(draft.intro,wind.intro)
  assert.deepEqual(draft.translations,['en','ja'])
  assert.ok(!('chapters' in draft))
  assert.throws(()=>catalogEntry({kind:'local'},'{}',raw.added),/公开/)
})
test('volume works keep their count and do not mistake arbitrary chapters for volumes',()=>{
  const volume=(...titles)=>volumeInfo(parseManifest({title:'试读',chapters:titles.map(title=>({title,pages:['1.webp']}))}))
  assert.deepEqual(volume('第 1 卷 清晨','第二卷 深夜','番外 夜航'),{volumes:2,extras:1})
  assert.deepEqual(volume('第 1 卷','第2话'),{})
  assert.deepEqual(volume('番外'),{})
})
test('title, description, genre, translation and format filters combine and can be shared',()=>{
  assert.equal(genreTags(works).includes('完结'),false)
  assert.deepEqual(find({tag:'科幻'}),[first,neon,orbit])
  assert.deepEqual(find({query:'ASTRA 最后一个问题'}),[first])
  assert.deepEqual(find({query:'after-hours-comic'}),[first])
  assert.deepEqual(find({format:'single'}),[neon,tanuki,orbit,mountain])
  assert.deepEqual(find({format:'preview'}),[film])
  assert.deepEqual(find({format:'series'}),[first,wind])
  assert.deepEqual(find({language:'ja'}),[wind])
  assert.equal(find({language:'any'}).length,7)
  assert.deepEqual(find({format:'novel'}),[stars,story])
  assert.deepEqual(find({format:'novel',language:'en'}),[story])
  assert.deepEqual(find({format:'comic'}),[first,wind,neon,tanuki,orbit,mountain])
  assert.deepEqual(find({tag:'科幻',language:'en',format:'single'}),[neon,orbit])
  const filter={...defaults,query:'夜 & 夏',tag:'日常',format:'series',language:'ja',sort:'recent'}
  const url=new URL(storePath('/starpage-post/',filter),'https://example.com')
  assert.deepEqual(filtersFrom(url.searchParams),filter)
  assert.equal(storePath('/starpage-post/',defaults),'/starpage-post/')
  assert.deepEqual(filtersFrom(new URLSearchParams('sort=constructor&format=__proto__')),defaults)
  assert.equal(find({sort:'short'})[0].pages,2)
  assert.equal(find({sort:'long'})[0],first)
})
test('teasers have a separate channel with shareable release filters and reviewed public film fields',()=>{
  assert.deepEqual(film.film,{kind:'fictional'})
  const released={...film,key:'released',film:{kind:'authorized',releaseStatus:'released',releaseRegion:'中国大陆'},ad:true}
  const upcoming={...film,key:'upcoming',film:{kind:'original',releaseStatus:'upcoming'},ad:false}
  const old={...film,key:'old',film:undefined}
  const stale={...film,key:'stale',film:{kind:'original',releaseStatus:'upcoming',releaseDate:'2020-05-01'}}
  const items=[...works,released,upcoming,old,stale]
  for (const [release,results] of Object.entries({released:[released],upcoming:[upcoming],unknown:[old,stale],concept:[film]})) {
    const filter={...defaults,format:'preview',release,tag:'悬疑',language:'en',sort:'title'}
    const url=new URL(storePath('/starpage-post/',filter),'https://example.com')
    assert.deepEqual(filtersFrom(url.searchParams),filter)
    assert.deepEqual(browse(items,filter,empty).selection.map(x=>x.book),results)
  }
  assert.equal(filtersFrom(new URLSearchParams('format=preview&release=constructor')).release,'')
  assert.equal(filtersFrom(new URLSearchParams('format=novel&release=upcoming')).release,'')
  assert.equal(storePath('/',{...defaults,release:'concept'}),'/')
  assert.deepEqual(browse(items,{...defaults,query:'已上映 中国大陆'},empty).selection.map(x=>x.book),[released])
  const sourceFilm=load('public/samples/fog/comic.json')
  const manifest={...sourceFilm,trailer:{...sourceFilm.trailer,...released.film,ad:true}}
  const draft=catalogEntry(repoSource('studio/release','main',''),JSON.stringify(manifest),'2026-01-02')
  assert.deepEqual(draft.film,released.film)
  const review=patch=>buildCatalog({version:1,works:[source.works[0],{...draft,...patch}]}).works[1]
  assert.deepEqual(review({film:{...draft.film,privateNote:'secret'}}).film,released.film)
  assert.throws(()=>review({preview:false}),/影片资料/)
  assert.throws(()=>review({film:{kind:'fictional',releaseStatus:'released'}}),/releaseStatus/)
  assert.throws(()=>review({film:{...draft.film,releaseDate:'not a date'}}),/releaseDate/)
})

test('recommendations use only books in the public catalog and keep imports off the storefront',()=>{
  const priv={...neon,title:'客户的私稿',key:'local/draft',source:{kind:'local'}}
  const data={entries:[priv],favorites:[priv.key],marks:{[priv.key]:{updated:9}}}
  const filters={...defaults,sort:'relevant'}
  assert.deepEqual(find(filters,data),works)
  assert.equal(browse(works,filters,data).personal,false)
  assert.deepEqual(personalBooks(works,data),[priv])
  assert.deepEqual(personalBooks(works,empty),[])
  data.favorites.push(neon.key)
  data.marks[wind.key]={updated:1}
  const result=browse(works,filters,data)
  assert.equal(result.personal,true)
  assert.equal(result.selection[0].reason,'同为科幻题材')
  assert.deepEqual(find(filters,data).slice(0,2),[first,orbit])
  assert.deepEqual(personalBooks(works,data),[priv,wind,neon])
  assert.ok(!find(filters,data).includes(priv))
  assert.deepEqual(personalBooks(works,{...data,entries:[priv,neon]}),[priv,wind,neon])
})
