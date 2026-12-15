import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inspectComic } from '../src/checks.ts'
import { repairRequest } from '../src/checkInputs.ts'
import { parseManifest, serialize } from '../src/model.ts'
import { prepareVolume } from '../src/publish.ts'
import { readSupport, supportFromFields } from '../src/support.ts'
import { loadLocal } from '../src/sources.ts'

const work={version:1,title:'测试',chapters:[{pages:['p.webp']}]}
const links={afdian:'https://afdian.com/a/sample_creator',kofi:'https://ko-fi.com/sampleCreator1'}
const check=(support)=>inspectComic({scope:'local',release:true,files:new Set(['comic.json','p.webp']),
  text:JSON.stringify({...work,support})}).report
const schema=JSON.parse(readFileSync('public/kit/comic.schema.json','utf8')).properties.support

test('voluntary support is optional, portable, and restricted to public profiles',()=>{
  assert.deepEqual(readSupport(undefined),{})
  assert.deepEqual(supportFromFields({afdian:' ',kofi:''}),{})
  assert.deepEqual(supportFromFields({kofi:' '+links.kofi+'/ '}),{links:{kofi:links.kofi}})
  assert.equal('support' in parseManifest(work),false)
  assert.equal(check(undefined).ok,true)
  for(const value of [links,{afdian:links.afdian},{kofi:links.kofi}]){
    const comic=parseManifest({...work,support:value})
    assert.deepEqual(comic.support,value)
    assert.deepEqual(JSON.parse(serialize(comic)).support,value)
    const result=check(value)
    assert.ok(result.ok)
    assert.equal(result.supportProviders.length,Object.keys(value).length)
    assert.doesNotMatch(JSON.stringify(result),/sample_creator|sampleCreator1/)
    for (const [key,url] of Object.entries(value)) assert.match(url,new RegExp(schema.properties[key].pattern))
  }
})

test('malformed or ambiguous support data blocks publication, never reading, without reflecting sensitive content',()=>{
  const bad=['','http://ko-fi.com/user','https://ko-fi.com.fake.test/name','https://user:pwd@ko-fi.com/name',
    'https://ko-fi.com/','https://ko-fi.com:444/name','https://ko-fi.com/@somebody','https://ko-fi.com/../name',
    'https://ko-fi.com/name/checkout','https://ko-fi.com/name?token=private-data','https://ko-fi.com/name#checkout',
    'https://ko-fi.com/name//','https://ko-fi.com/%2Ftest','https://ko-fi.com/na\u202eme',
    'https://ko-fi.com/name\n','https://ko-fi.com/name\\data','https://ko-fi.com/'+'a'.repeat(65),
    'javascript:alert(1)','//ko-fi.com/name','https://afdian.com/a/hello',links.kofi+'@example.com']
  for (const url of bad) assert.doesNotMatch(url,new RegExp(schema.properties.kofi.pattern))
  const cases=[...bad.map(kofi=>({kofi,afdian:links.afdian})),null,[],{},true,1,'https://example.com',
    {...links,other:'private-data'},{afdian:'https://afdian.com/p/abc'},{afdian:'https://afdian.com/a/name?s=secret'},
    {kofi:{}},{kofi:null},JSON.parse('{"__proto__": {"kofi":"private-data"}}')]
  for (const support of cases){
    const book=parseManifest({...work,support})
    assert.equal(book.title,work.title)
    assert.equal('support' in book,false)
    const report=check(support)
    assert.equal(report.ok,false)
    assert.equal(report.issues[0].code,'invalid_support')
    assert.doesNotMatch(repairRequest(report),/private-data|sample_creator|secret|user:pwd/)
    assert.match(repairRequest(report),/核对赞助主页/)
  }
})

test('a publisher must choose which profiles to include in a new edition',async()=>{
  const book=await loadLocal([new File([JSON.stringify({...work,support:links})],'comic.json'),new File(['raw'],'p.webp')])
  assert.deepEqual(book.comic.support,links)
  const prepare=options=>prepareVolume(book,[true],'新书','',options)
  assert.doesNotMatch(prepare().data,/support|ko-fi\.com|afdian\.com/)
  const edition=prepare({support:{afdian:links.afdian}})
  assert.deepEqual(JSON.parse(edition.data).support,{afdian:links.afdian})
  assert.throws(()=>prepare({support:{kofi:'https://elsewhere.test/user'}}),/Ko-fi/)
  assert.deepEqual(book.comic.support,links)
})
