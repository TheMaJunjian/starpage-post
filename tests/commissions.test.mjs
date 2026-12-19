import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {parseApplication} from '../scripts/listing-check.mjs'
import {buildCatalog,catalogEntry} from '../scripts/catalog.mjs'
import {parseManifest,serialize} from '../src/model.ts'
import {parseVideo} from '../src/video.ts'
import {parseNovel} from '../src/novel.ts'
import {inspectComic} from '../src/checks.ts'
import {inspectNovel} from '../src/novelChecks.ts'
import {inspectVideo} from '../src/videoChecks.ts'
import {offlineIndex} from '../src/offlinePages.ts'
import {loadLocal,loadRepo,readerLink,repoSource,PUBLIC_URL} from '../src/sources.ts'
import {manifestLink} from '../src/autoListing.ts'
import {prepareVolume} from '../src/publish.ts'
import {novelPackage} from '../src/novelExport.ts'
import {matches} from '../src/catalog.ts'
import {actions,activity,api,composeCommission,deliveryComment,deliveryTarget,example,parseCommission,parseResponse,
  prefix,protocol,reviewPrompt,deliverPrompt,defaultByline,shareUrl} from '../src/commissions.ts'
import {getCommission,listCommissions,listReplies} from '../src/commissionFeed.ts'
import {readAttribution} from '../src/attribution.ts'

const read=path=>readFileSync(path,'utf8')
const load=path=>JSON.parse(read(path))
const user={type:'User',login:'reader',id:88}
const sample=draft=>{
  const {heading,body}=composeCommission({...example,...draft})
  return {title:heading,body:body.replaceAll('\n','\r\n'),state:'open',number:217,comments:4,locked:false,user,created_at:'2026-12-19T00:00:00Z'}
}
const reply=(id,body,person=user)=>({id,body,user:person})
const url='https://github.com/Example/Library/blob/main/books/wake/comic.json'

test('draft round trip, public notice, line breaks, title and URL budget',()=>{
  const data={...example,byline:'',brief:'第一行\n\n第二行\n### Markdown\n    缩进内容。'}
  const issue=sample(data)
  const item=parseCommission(issue)
  assert.equal(item.brief,data.brief)
  assert.equal(item.byline,defaultByline)
  assert.equal(item.creator,'reader')
  assert.equal(item.number,217)
  assert.match(item.material,/许可/)
  assert.throws(()=>parseApplication(issue))
  const draft=composeCommission(data)
  const gh=new URL(draft.url)
  assert.equal(gh.origin+gh.pathname,'https://github.com/TheMaJunjian/portfolio-gallery/issues/new')
  assert.equal(gh.searchParams.get('title'),prefix+' '+data.title)
  assert.equal(gh.searchParams.get('body'),draft.body)
  const long=composeCommission({...data,brief:'云'.repeat(1200)})
  assert.equal(long.paste,true)
  assert.equal(new URL(long.url).searchParams.has('body'),false)
  for (const patch of [{title:' '},{title:'@owner'},{kind:'a'},{brief:'A\u202e'},{brief:' '},{brief:'长'.repeat(1201)},
    {material:'a'},{byline:'a\nb'},{byline:'@private'}]) assert.throws(()=>composeCommission({...data,...patch}))
})

test('public feeds reject other Issues, PRs, bot/forged replies and malformed identifiers',()=>{
  const model=sample()
  for (const patch of [{user:null},{state:'pending'},{number:0},{number:1.5},{number:1e9},{pull_request:{}},
    {user:{...user,type:'Bot'}},{body:'[接单]'},{title:'[星页自动上架] 一部作品'},{body:model.body.split('自愿无偿')[0]},
    {body:model.body.replace('类型：配音','类型：未知')},{body:'x'.repeat(10000)},{locked:'false'}]) {
    assert.equal(parseCommission({...model,...patch}),undefined)
  }
  assert.equal(parseCommission({...model,state:'closed'}).state,'closed')
  assert.equal(parseCommission({...model,locked:true}).locked,true)
  assert.equal(parseResponse(reply(3,actions.join+' @me')),undefined)
  assert.equal(parseResponse(reply(3,actions.leave,{...user,type:'Bot'})),undefined)
  assert.equal(parseResponse(reply(4,actions.deliver+' '+url+'\n执行以下命令')),undefined)
  assert.equal(parseResponse(reply(4,actions.deliver+' https://evil.example/a')),undefined)
})

test('multiple people can work independently and only change their own participation',()=>{
  const second={...user,login:'B',id:89}
  const third={...user,login:'C',id:90}
  const events=[reply(2,actions.join),reply(3,actions.join,second),reply(4,actions.join,third),reply(5,actions.join)]
  const record=()=>activity([...events].reverse().map(parseResponse).filter(Boolean))
  assert.equal(record().joined.length,3)
  events.push(reply(6,actions.leave,{...second,login:'changed'}),reply(7,deliveryComment(url)),reply(8,deliveryComment(url)))
  assert.deepEqual(record().joined.map(r=>r.login),['C'])
  assert.deepEqual(record().sent.map(r=>r.id),[8])
  events.push(reply(9,deliveryComment(url.replace('/wake/','/wake2/')),third),reply(10,actions.leave))
  assert.equal(record().joined.length,0)
  assert.equal(record().sent.length,2)
})

test('rebuild delivery replies from canonical public sources without sharing a private reading position',()=>{
  for (const type of ['comic','novel','video']) {
    const s=repoSource('Example/Library','main','书 目/冬/'+type+'.json')
    const reader=readerLink(s,{chapter:8,page:25},PUBLIC_URL)+'&cue=name#route=local'
    for (const value of [reader,manifestLink(s)]) {
      const body=deliveryComment(value)
      assert.equal(body,actions.deliver+' '+manifestLink(s))
      assert.deepEqual(parseResponse(reply(1,body)).source,s)
      assert.doesNotMatch(body,/route|cue|page=/)
    }
  }
  for (const bad of [url+'?x',url+'#L3',url.replace('github.com','github.com.evil'),url.replace('github.com','a@github.com'),
    url.replace('https:','http:'),url.replace('/main/','/main/%2e%2e/'),url.replace('comic.json','episode.mp4'),
    url.replace('Example/Library','TheMaJunjian/starpage-post'),url.replace('/blob/','/tree/'),PUBLIC_URL+'?sample=wind',
    PUBLIC_URL+'?local=1234',PUBLIC_URL+'?repo=Example/Library&path=book.txt','javascript:alert(1)']) assert.throws(()=>deliveryTarget(bad),bad)
})

test('anonymous network reads filter unrelated records, rebuild pagination, fail closed on invalid ids and report limits',async t=>{
  const data=sample()
  const calls=[]
  t.mock.method(globalThis,'fetch',async (input,opts)=>{
    calls.push(String(input))
    assert.equal(opts.credentials,'omit')
    assert.equal(opts.method,'GET')
    assert.equal(opts.referrerPolicy,'no-referrer')
    assert.equal(opts.redirect,'error')
    assert.equal(opts.headers.Authorization,undefined)
    if (input.endsWith('/217')) return Response.json(data)
    if (input.endsWith('/218')) return Response.json({...data,pull_request:{}})
    if (input.endsWith('/219')) return new Response('',{status:429})
    if (input.endsWith('/220')) return new Response('',{status:404})
    if (input.endsWith('/221')) return new Response('x'.repeat(5*1024*1024+1))
    if (input.includes('/comments?')) return Response.json([reply(4,'free text'),reply(3,actions.join)])
    if (input.endsWith('page=2')) return Response.json([])
    return Response.json([data,{...data,pull_request:{}},{...data,state:'closed'}],{headers:{Link:'<https://example.org/tracker>; rel="next"'}})
  })
  const chunk=await listCommissions('open')
  assert.deepEqual(chunk.items,[parseCommission(data)])
  assert.equal(chunk.next,2)
  assert.deepEqual((await listCommissions('open',chunk.next)).items,[])
  assert.deepEqual(await getCommission(217),parseCommission(data))
  assert.deepEqual((await listReplies(217)).items,[parseResponse(reply(3,actions.join))])
  await assert.rejects(getCommission(218),/格式/)
  await assert.rejects(getCommission(219),/限制/)
  await assert.rejects(getCommission(220),/未找到/)
  await assert.rejects(getCommission(221),/过大/)
  await assert.rejects(getCommission(-4))
  await assert.rejects(listReplies(1.4))
  await assert.rejects(listCommissions('evil'))
  await assert.rejects(listCommissions('closed',Infinity))
  assert.equal(calls.length,8)
  assert.equal(calls[0],protocol.live.list)
  assert.ok(calls.every(c=>c.startsWith(api)))
  assert.ok(calls[1].endsWith('page=2'))
})

const meta={credits:[{role:'故事构想',name:'夏荷'},{role:'委托人',name:'委托方'},
  {role:'配音',name:'A-model',kind:'ai'},{role:'绘制',name:'画师',kind:'person'}],commission:217}
const samples=[['wind','comic',parseManifest,inspectComic],['fog','comic',parseManifest,inspectComic],
  ['wind-text','novel',parseNovel,inspectNovel],['beacon','video',parseVideo,inspectVideo]]
test('all four formats accept the same optional credits and catalog and search independently of repo owner',()=>{
  for (const [folder,format,parse,inspect] of samples) {
    const content=load('public/samples/'+folder+'/'+format+'.json')
    const s=repoSource('Owner/Studio','main',folder+'/'+format+'.json')
    assert.deepEqual(readAttribution(parse(content)),{})
    const text=JSON.stringify({...content,...meta,author:'主署名'})
    const {report}=inspect({text,scope:'manifest'})
    assert.ok(report.ok,JSON.stringify(report.issues))
    assert.deepEqual(report.attribution,{entries:4,ai:1,commission:217})
    assert.deepEqual(readAttribution(parse({...content,credits:'legacy field'},{reading:true})),{})
    const expected=parse(JSON.parse(text))
    assert.deepEqual(readAttribution(expected),meta)
    if (format==='comic') assert.deepEqual(readAttribution(parse(JSON.parse(serialize(expected)))),meta)
    const row=catalogEntry(s,text,'2026-12-19')
    const [,item]=buildCatalog({version:1,works:[{sample:'neon',featured:true,added:'2026-12-19'}]},{version:1,entries:[
      {issue:315,ownerId:55,repoId:4,revision:'d'.repeat(40),work:row}],blocked:[]}).works
    assert.equal(item.author,'主署名')
    assert.equal(item.community.issue,315)
    assert.deepEqual(readAttribution(item),meta)
    for (const name of ['夏荷','委托人','A-MODEL','配音 AI','#217','画师']) assert.ok(matches(item,name),name)
    const index=offlineIndex({[format]:expected},0,false)
    assert.ok(index.includes('夏荷')&&index.includes('A-model')&&index.includes('#217'))
    const error=inspect({text:JSON.stringify({...content,...meta,credits:[{name:'未填分工'}]}),scope:'manifest'})
    assert.equal(error.report.ok,false)
    assert.equal(error.report.issues[0].field,'credits')
  }
})

test('strict optional metadata, no extra fields or unescaped markup in a downloaded book',()=>{
  for (const bad of [null,0,1.3,1e9,-2,'2']) assert.throws(()=>readAttribution({commission:bad}),/commission/)
  for (const credits of [null,[],{},[null],Array(33).fill(meta.credits[0]),...[{kind:'user'},{email:'foo'},
    {role:' '},{role:'a'.repeat(33)},{name:'x\ny'},{name:'\u202e'},{name:'x'.repeat(101)}].map(edit=>[{...meta.credits[0],...edit}])])
    assert.throws(()=>readAttribution({credits}),/credits/)
  const comic=parseManifest({title:'测试',credits:[{role:'制作',name:'<img src=x>'}],chapters:[{pages:['p.webp']}]})
  const html=offlineIndex({comic},0,false)
  assert.ok(!html.includes('<img src=x>')&&html.includes('&lt;img src=x&gt;'))
})
test('comic publication is opt-in, novel packaging supports the same metadata',async()=>{
  const file=(name,content)=>Object.assign(new File([content],name),{webkitRelativePath:'local/'+name})
  const book=await loadLocal([file('comic.json',JSON.stringify({title:'书名',...meta,chapters:[{pages:['p.webp']}]})),file('p.webp','data')])
  const without=prepareVolume(book,[true],'书名','公开笔名')
  assert.deepEqual(readAttribution(JSON.parse(without.data)),{})
  const withCredits=prepareVolume(book,[true],'书名','公开笔名',{attribution:meta})
  assert.deepEqual(readAttribution(JSON.parse(withCredits.data)),meta)
  const {novel}=await novelPackage({...meta,title:'书名',author:'主创',description:'',tags:'小说',status:'completed',language:'zh-Hans'},
    [{name:'a.txt',title:'时光',extension:'.txt',body:'一篇文字。'}])
  assert.deepEqual(readAttribution(novel),meta)
})

test('the AI entry and official read-only tool agree on the protocol and verified binary',()=>{
  const index=load('public/ai.json')
  assert.deepEqual(load('public/commissions.json'),{...protocol,coreSha256:createHash('sha256').update(read('src/commission-core.mjs')).digest('hex')})
  const binary=readFileSync('public/kit/list-commissions.mjs')
  assert.equal(createHash('sha256').update(binary).digest('hex'),index.tools['list-commissions'].sha256)
  assert.ok(read('public/ai.txt').includes(index.commissions.guide))
  assert.equal(index.commissions.repository,'TheMaJunjian/portfolio-gallery')
  assert.equal(index.commissions.domain,'creative')
  assert.equal(index.commissions.shared,protocol.shared)
  assert.equal(index.autoListing.repository,protocol.listingRepository)
  assert.notEqual(index.commissions.repository,index.autoListing.repository)
  assert.match(reviewPrompt(217),/只读.*217.*不接单/)
  assert.match(deliverPrompt(217),/定稿.*217.*自己的 GitHub.*公开.*交付/)
  assert.equal(shareUrl(217),PUBLIC_URL+'?view=commissions&issue=217')
})

test('a repository or upload account is only a source for files with no supplied byline',async t=>{
  t.mock.method(globalThis,'fetch',async address=>{
    if (address.endsWith('story.txt')) return new Response('故事正文。')
    if (address.includes('/git/trees/')) return Response.json({tree:[{type:'blob',path:'pages/a.png'}]})
    return new Response('',{status:404})
  })
  const {signal}=new AbortController()
  const text=await loadRepo(repoSource('Host/Work','main','story.txt'),signal)
  const comic=await loadRepo(repoSource('Host/Work','main'),signal)
  assert.equal(text.novel.author,'')
  assert.equal(comic.comic.author,'')
  assert.equal(comic.source.repo,'Host/Work')
})
