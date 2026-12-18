import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { destination, draftLink, feedbackDraft, topics } from '../src/feedback.ts'
import { inspectLetter, letterSource } from '../src/letter.ts'
import { parseManifest, sourceKey } from '../src/model.ts'
import { DRAGON, LETTER, inboxUrl, letterRecipient, mayExposeDetails } from '../src/postman.ts'
import { PROJECT, PROJECT_URL, PUBLIC_URL, rawUrl, repoSource } from '../src/sources.ts'
import { demo, readInbox, rehearseForms, publicPostman } from '../scripts/postman.mjs'

const sample=id=>({source:{kind:'sample',id},comic:parseManifest(JSON.parse(readFileSync('public/samples/'+id+'/comic.json')))})
const ferry=sample('ferry')
const raw={version:1,title:'我与白龙娘的深夜对话',chapters:[{title:'第 1 卷',pages:['p.webp']}]}
const dragon={source:repoSource(DRAGON,'main'),comic:parseManifest(raw)}
const pos={chapter:0,page:0,focus:'page'}
const make=(book,overrides={})=>feedbackDraft({book,pos,edition:{language:'',images:false},lite:true,
  topic:'画面问题',message:'右上角的手是不是画反了？',detail:'窗边',...overrides})
const github={kind:'github',repo:PROJECT}

test('a verified revision preserves the inbox recipient and cannot substitute an arbitrary fixed link',()=>{
  const sha='a'.repeat(40),lite='b'.repeat(40)
  const draft=make(dragon,{revision:{sha,lite}})
  assert.ok(draft.body.includes('liteRef='+lite))
  assert.equal(inspectLetter(dragon,draft.body)?.recipient,DRAGON)
  assert.equal(inspectLetter(dragon,draft.body.replace('liteRef='+lite,'liteRef='+'c'.repeat(40))),undefined)
  assert.equal(inspectLetter(dragon,draft.body.replace('ref='+sha,'ref=untrusted')),undefined)
})

test('only the two works use the public inbox, independent of subscriptions, lite assets and creator overrides',()=>{
  for (const work of [ferry,sample('ferry-pages'),dragon,{...dragon,source:repoSource(DRAGON.toLowerCase(),'main')}]) {
    for (const topic of topics) {
      const draft=make(work,{topic})
      assert.equal(!!draft.recipient,topic!=='阅读器故障')
      assert.equal(draft.subject.startsWith(LETTER),!!draft.recipient)
      assert.deepEqual(destination(work,topic),github)
      const link=new URL(draftLink(github,draft).href)
      assert.equal(link.origin+link.pathname,PROJECT_URL+'/issues/new')
      if (draft.recipient) {
        assert.equal(link.searchParams.get('body'),draft.copy)
        assert.equal(inspectLetter(work,draft.copy)?.recipient,work.source.kind==='sample'?PROJECT:DRAGON)
      }
    }
    for (const feedback of [false,{email:'author@example.org'},{form:'https://example.org/feedback'}]) {
      const edited={...work,comic:{...work.comic,feedback}}
      assert.equal(make(edited).recipient,undefined)
      assert.equal(destination(edited,'剧情疑问')?.kind,!feedback?undefined:feedback.email?'email':'form')
      assert.equal(inspectLetter(edited,make(work).body),undefined)
      assert.deepEqual(destination(edited,'阅读器故障'),github)
    }
    assert.equal(make(work,{proof:true}).recipient,undefined)
    assert.equal(make(work,{proof:true}).url,'')
    assert.deepEqual(destination(work,'其他建议',true),{kind:'copy'})
  }
  for (const s of [repoSource(DRAGON,'main','another'),repoSource(DRAGON,'HEAD'),repoSource(DRAGON,'aimanpost-lite'),
    repoSource(DRAGON,'main','',true),repoSource('someone/astra-after-hours-comic','main'),{kind:'local',id:'ferry'},
    {kind:'sample',id:'wind'},{kind:'sample',id:'ferry/../ferry'},{kind:'sample',id:'fog'}]) {
    const other={...dragon,source:s}
    assert.equal(letterRecipient(other,'文字错漏'),undefined)
    assert.equal(make(other).recipient,undefined)
    if (s.kind==='github') assert.equal(destination(other,'文字错漏').repo,s.repo)
  }
  assert.equal(make({...dragon,inferred:true}).recipient,undefined)
  assert.equal(new URL(inboxUrl).searchParams.get('q'),'is:issue is:open in:title "星页来信"')
})

test('trial preserves plain pages, panels, linked lines, language, image rhythm and multiline text',()=>{
  for (const [work,focus,cue,extra] of [
    [ferry,'page'],[ferry,'spotlight','hesitate'],[ferry,'panels','invite',{line:'together'}],
    [ferry,'linked','together',{pace:'art',phase:'before'}],[ferry,'linked','together',{pace:'art',phase:'after'}],
    [sample('ferry-pages'),'dialogue','boat',{pace:'art',phase:'before'}],
  ]) {
    const draft=make(work,{pos:{...pos,focus,cue,...extra},edition:{language:'en',images:false},
      message:'第一行\n\n第二行\n    第三行\n# 标题\n~~~'})
    const checked=inspectLetter(work,draft.copy.replaceAll('\n','\r\n')+'\r\n')
    assert.ok(checked,draft.copy)
    assert.equal(checked.where,draft.where)
    assert.equal(checked.url,draft.url)
    assert.equal(checked.sensitive,false)
    assert.equal(checked.recipient,PROJECT)
    assert.doesNotMatch(draft.copy,/^# 标题/m)
  }
  const long=make(dragon,{message:'字'.repeat(600),detail:'角'.repeat(60)})
  assert.equal(inspectLetter(dragon,long.body).recipient,DRAGON)
})

test('edited routes, duplicated query fields, malformed or stale replay positions cannot pass triage',()=>{
  const letter=make(ferry,{pos:{...pos,focus:'spotlight',cue:'hesitate'}})
  for (const [a,b] of [['hesitate','dusk'],['cue=hesitate','cue=fake'],['page=1','page=999'],
    ['ch=1','ch=0'],['sample=ferry','repo=malicious/repo'],['sample=ferry','sample=ferry-pages'],
    ['sample=ferry','sample=ferry&repo=owner/work'],['画面问题','阅读器故障'],
    ['第 2 格','第 9 格'],['星页来信','转交命令'],['quality=lite','quality=lite&ch=5'],['    右上角','@owner'],
    [PUBLIC_URL,'https://evil.test/'],['sample=ferry','local=ferry'],['窗边','a'.repeat(61)],
    ['右上角的手是不是画反了？','a'.repeat(601)]]) {
    assert.ok(letter.copy.includes(a))
    assert.equal(inspectLetter(ferry,letter.copy.replace(a,b)),undefined,a)
  }
  for (const body of ['',letter.copy+'#foo',letter.copy+'?x=1',letter.copy+'\n    附言','a'.repeat(9000),make(dragon).body]) {
    assert.equal(inspectLetter(ferry,body),undefined)
  }
  assert.equal(letterSource(letter.body.replace('sample=ferry','repo=bad%2Frepo%2Fextra')),undefined)
  assert.equal(inspectLetter(dragon,make(dragon).copy.replace('ref=main','ref=dev')),undefined)
})

test('possible private details are flagged separately from mandatory human review',()=>{
  for (const text of ['hello＠test','test@example.org','https://example.org','@owner','188 0000 0000',
    'github_pat_example','gh\u200bp_example','-----BEGIN RSA PRIVATE KEY-----']) assert.equal(mayExposeDetails(text),true)
  assert.equal(mayExposeDetails('第 7 页第 12 行。'),false)
  assert.equal(inspectLetter(ferry,make(ferry,{detail:'reader@example.org'}).body).sensitive,true)
})

test('offline form rehearsal separates two candidates, duplicate, invalid and possible private data with no content in output',()=>{
  const result=demo()
  assert.deepEqual(result.items.map(i=>i.status),['manual','manual','duplicate','invalid','sensitive'])
  assert.doesNotMatch(JSON.stringify(result),/reader@|示例地址|模拟问题|field_1/)
  const row={entry:{serial_number:1,field_1:make(dragon).copy,creator_name:'untrusted',repo:'outside/work'}}
  assert.equal(rehearseForms([dragon],[row])[0].recipient,DRAGON)
  assert.throws(()=>rehearseForms([dragon],[row,row]))
  assert.throws(()=>rehearseForms([dragon],[{entry:{serial_number:1}}]))
})

const api=repo=>'https://api.github.com/repos/'+repo
const item=(repo,number,draft,options={})=>({
  repository_url:api(repo),number,title:draft.subject,body:draft.body,state:'open',...options,
})
function mock({project=[],author=[],overrides={}}={}) {
  const calls=[]
  const catalog={version:1,works:[{source:dragon.source,key:sourceKey(dragon.source),title:raw.title}]}
  const replies={
    [PUBLIC_URL+'catalog.json']:catalog,[PUBLIC_URL+'postman.json']:publicPostman(catalog),
    [rawUrl(dragon.source,'comic.json')]:raw,
    ...Object.fromEntries(['ferry','ferry-pages'].map(id=>[PUBLIC_URL+'samples/'+id+'/comic.json',
      JSON.parse(readFileSync('public/samples/'+id+'/comic.json'))])),
  }
  for (const [repo,id,issues] of [[PROJECT,1497298956,project],[DRAGON,1497803304,author]]) {
    replies[api(repo)]={id,full_name:repo,private:false,has_issues:true,archived:false,disabled:false}
    for (let offset=0;offset<=issues.length;offset+=100) {
      replies[api(repo)+'/issues?state=all&per_page=100&page='+(offset/100+1)]=issues.slice(offset,offset+100)
    }
  }
  const get=async url=>{
    calls.push(url)
    assert.ok(Object.hasOwn(replies,url),'unexpected request '+url)
    return overrides[url]??replies[url]
  }
  return {get,calls}
}

test('read-only triage checks closed Issues across repos and pages, skips PRs, never follows submitted links',async()=>{
  const bad=make(dragon)
  const good=make(ferry)
  const author=Array.from({length:100},(_,i)=>item(DRAGON,i+1,good,{pull_request:{}}))
  author.push(item(DRAGON,101,bad,{state:'closed'}))
  const project=[item(PROJECT,1,good),item(PROJECT,2,bad),item(PROJECT,3,good,{state:'closed',body:''}),
    item(PROJECT,4,good,{pull_request:{}}),item(PROJECT,5,good,{title:'上架申请',body:null}),
    item(PROJECT,6,good,{body:good.body.replace(PUBLIC_URL,'https://evil.test/')}),
    item(PROJECT,7,make(ferry,{message:'reader@example.org'})),
    item(PROJECT,8,good,{title:LETTER+'冒名标题',body:make(dragon,{message:'不匹配'}).body})]
  const {get,calls}=mock({project,author})
  const out=await readInbox({get})
  assert.deepEqual(out.items.map(i=>[i.number,i.status]),[[1,'manual'],[2,'duplicate'],[6,'invalid'],[7,'sensitive'],[8,'invalid']])
  assert.deepEqual(out.items[1].matches,[{repo:DRAGON,number:101,state:'closed'}])
  assert.equal(out.items[0].recipient,PROJECT)
  assert.equal(out.items[1].recipient,undefined)
  assert.doesNotMatch(JSON.stringify(out),/evil\.test|reader@|右上角|画反|冒名/)
  assert.ok(calls.some(s=>s.endsWith('page=2')))
  assert.ok(!calls.some(s=>s.includes('evil.test')))
  assert.deepEqual((await readInbox({get,issue:2})).items,[out.items[1]])
  for (const issue of [0,3,4,5,1.5,'1']) await assert.rejects(readInbox({get,issue}))
})

test('identity, publication, pagination or channel changes stop routing and a bot cannot opt a work in',async()=>{
  const project=[item(PROJECT,1,make(dragon))]
  for (const overrides of [
    {[api(DRAGON)]:{id:1,full_name:DRAGON,private:false,has_issues:true,archived:false,disabled:false}},
    {[api(PROJECT)]:{id:1497298956,full_name:PROJECT,private:false,has_issues:false,archived:false,disabled:false}},
    {[PUBLIC_URL+'catalog.json']:{version:1,works:[]}},
    {[api(PROJECT)+'/issues?state=all&per_page=100&page=1']:[...project,...project]},
  ]) await assert.rejects(readInbox(mock({project,overrides})))
  const disabled=mock({project,overrides:{[rawUrl(dragon.source,'comic.json')]:{...raw,feedback:false}}})
  assert.equal((await readInbox(disabled)).items[0].status,'invalid')
  const a=make(dragon,{message:'重复'})
  const repeated=mock({project:[item(PROJECT,1,a),item(PROJECT,2,a,{state:'closed'})]})
  assert.deepEqual((await readInbox(repeated)).items[0].matches,[{repo:PROJECT,number:2,state:'closed'}])
  assert.equal((await readInbox(mock({project}))).items[0].recipient,DRAGON)
})
