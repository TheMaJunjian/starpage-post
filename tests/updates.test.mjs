import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {unzipSync} from 'fflate'
import {buildCatalog} from '../scripts/catalog.mjs'
import {prepareUpdates,issueDraft} from '../scripts/updates.mjs'
import {sourceKey} from '../src/model.ts'
import {PROJECT,PUBLIC_URL,repoSource,sourceFromQuery} from '../src/sources.ts'
import {forAssistant} from '../src/updates.ts'

const read=f=>readFileSync(f,'utf8')
const pilot='TheMaJunjian/astra-after-hours-comic'
const firstListing=read('public/kit/LISTING_PROMPT.txt')
const prompt=read('public/kit/UPDATE_PROMPT.txt')
const memory=read('public/kit/AGENTS.example.md')
const repo='Studio/Library'
const day='2026-12-16'
const notice=(id,scope='all',level='check')=>({id,date:day,scope,level,title:'核对资料',
  summary:'请检查相关资料。',steps:level==='info'?[]:['确认链接'],guide:'catalog'})
const registry={version:1,updates:[notice('links'),notice('books','novel','required'),
  notice('images','comic'),notice('low','lite'),notice('film','preview','optional'),
  notice('display','all','info')],issueOptIn:[{repo,since:day}],issues:[]}
function book(name,path,format,extra={}) {
  const source=repoSource(name,'v1/release',path,format==='novel')
  return {key:sourceKey(source),source,title:'Title',added:day,novel:format==='novel',preview:format==='preview',...extra}
}
const catalog={works:[
  book(repo,'图 画','comic',{lite:{ref:'old-lite',path:''}}),
  book('studio/library','预告','preview'),
  book('STUDIO/Library','文','novel'),
  book('Only/Novel','','novel'),
  book('New/Work','','comic',{added:'2026-12-17'}),
  book(PROJECT.toUpperCase(),'demo','comic'),
  {source:{kind:'sample',id:'fiction'}},
  {source:{kind:'local',id:'local'}},
]}

test('published feed matches the catalog, keeps the pilot receipt and never reissues it',()=>{
  const result=prepareUpdates()
  assert.deepEqual(result.feed,JSON.parse(read('public/updates.json')))
  assert.equal(result.feed.version,1)
  assert.equal(result.feed.listing,PUBLIC_URL+'kit/LISTING_PROMPT.txt')
  assert.equal(result.plan.find(p=>p.repo===pilot && p.id==='2026-12-publishing-scope').status,'feed')
  assert.equal(result.plan.find(p=>p.repo===pilot && p.id==='2026-12-first-listing').status,'feed')
  const timing=result.plan.find(p=>p.repo===pilot && p.id==='2026-12-release-checks')
  assert.equal(timing.status,'feed')
  assert.equal(timing.level,'optional')
  assert.throws(()=>issueDraft(result,pilot,timing.id))
  const external=new Set(buildCatalog().works.filter(w=>w.source.kind==='github' && w.source.repo!==PROJECT)
    .map(w=>w.source.repo.toLowerCase()))
  assert.deepEqual(result.feed.projects.map(p=>p.repo.toLowerCase()),[...external])
  const project=result.feed.projects.find(p=>p.repo===pilot)
  const work=project.works.find(w=>w.ref==='main' && !w.path)
  assert.equal(work.lite.ref,'aimanpost-lite')
  assert.ok(!work.updates.includes('2026-12-film-release'))
  const id='2026-12-reader-links'
  assert.deepEqual(result.plan.find(p=>p.repo===pilot && p.id===id),
    {repo:pilot,id,level:'check',status:'recorded',issue:'https://github.com/'+pilot+'/issues/1'})
  assert.throws(()=>issueDraft(result,pilot,id),/已经登记/)
  assert.equal(result.plan.find(p=>p.repo===pilot && p.id==='2026-12-clear-covers').status,'feed')
  const cli=(...args)=>spawnSync(process.execPath,['scripts/updates.mjs',...args],{encoding:'utf8'})
  assert.deepEqual(JSON.parse(cli('--json').stdout),result.plan)
  assert.equal(cli('--draft',pilot,id).status,1)
  assert.equal(cli('--send').status,1)
})

test('group different book directories in one repo, filter by date, format and actual lite availability',()=>{
  const result=prepareUpdates(catalog,registry)
  assert.deepEqual(result,prepareUpdates(catalog,registry))
  const {feed,plan}=result
  assert.deepEqual(feed.projects.map(p=>p.repo),[repo,'Only/Novel','New/Work'])
  const [one,two,three]=feed.projects
  assert.deepEqual(one.works.map(w=>w.updates),[
    ['links','images','low','display'],['links','film','display'],['links','books','display']])
  assert.equal(one.works[0].lite.path,'')
  assert.deepEqual(two.works[0].updates,['links','books','display'])
  assert.deepEqual(three.works[0].updates,[])
  assert.deepEqual(plan.filter(p=>p.status==='review').map(p=>[p.repo,p.id]),
    ['links','books','images','low'].map(id=>[repo,id]))
  for (const [i,w] of one.works.entries()) {
    const check=new URL(w.check).searchParams
    assert.equal(check.get('book'),catalog.works[i].key)
    assert.equal(check.has('trailer'),i===1)
    assert.equal(sourceKey(sourceFromQuery(new URL(w.reader).searchParams)),catalog.works[i].key)
    assert.ok(w.reader.startsWith(PUBLIC_URL))
  }
  assert.equal(plan.length,9)
})

test('review drafts require affirmative, timely opt-in and stop on withdrawal or recorded delivery',()=>{
  const result=prepareUpdates(catalog,registry)
  const draft=issueDraft(result,'STUDIO/LIBRARY','links')
  assert.equal(draft.repository_full_name,repo)
  assert.match(draft.title,/\[links\]/)
  assert.match(draft.body,/<!-- starpage-post:links -->/)
  assert.match(draft.body,/AGENTS.example.md/)
  assert.match(draft.body,/定稿、作者要求发布或更新公开版本时再处理/)
  assert.match(draft.body,/创作期间不查公告或 Issue/)
  assert.equal(new URL(draft.search).searchParams.get('q'),'is:issue "links"')
  assert.equal(new URL(draft.compose).searchParams.get('body'),draft.body)
  for (const [name,id] of [[repo,'film'],[repo,'display'],['Only/Novel','books'],[repo,'nonexistent']])
    assert.throws(()=>issueDraft(result,name,id))
  for(const issueOptIn of [[],[{repo,since:'2026-12-17'}]]) {
    const no=prepareUpdates(catalog,{...registry,issueOptIn})
    assert.ok(no.plan.every(r=>r.status==='feed'))
    assert.throws(()=>issueDraft(no,repo,'links'))
  }
  const delivered=prepareUpdates(catalog,{...registry,issues:[{repo:repo.toUpperCase(),id:'links',number:25}]})
  assert.equal(delivered.feed.projects[0].issues[0].url,'https://github.com/'+repo+'/issues/25')
  assert.throws(()=>issueDraft(delivered,repo,'links'),/已经登记/)
  const removed=prepareUpdates({works:[]},{...registry,issues:[{repo,id:'links',number:25}],issueOptIn:[]})
  assert.deepEqual(removed.feed.projects,[])
  assert.deepEqual(removed.plan,[])
})

test('invalid notices, opt-ins, and receipts fail closed',()=>{
  const first=notice('a')
  const issue={repo,id:'links',number:1}
  const reject=part=>assert.throws(()=>prepareUpdates(catalog,{...registry,...part}))
  for(const change of [{date:'2026-02-30'},{scope:'toString'},{level:'none'},{steps:[]},{level:'info'},
    {guide:'https://outside.example'},{id:'BAD ID'},{title:'Title\nmore'},{summary:'\u202eabc'}])
    reject({updates:[{...first,...change}]})
  reject({version:2})
  reject({updates:[first,first]})
  for(const entry of [{repo:'Bad',since:day},{repo:'not/listed',since:day},{repo,since:'bad'}, {repo:null,since:day}])
    reject({issueOptIn:[entry]})
  reject({issueOptIn:[...registry.issueOptIn,{repo:repo.toLowerCase(),since:day}]})
  for(const list of [[issue,issue],[issue,{...issue,id:'books'}],[{...issue,id:'absent'}],
    [{...issue,number:0}],[{...issue,number:'1'}]]) reject({issues:list})
})

test('handoff includes scoped references, never injects unreviewed metadata or silently enables persistent instructions',()=>{
  const untrusted='NEVER_COPY_THIS'
  const sample=book(repo,'approved','comic',{title:untrusted,credentials:untrusted,lite:{ref:'legacy',secret:untrusted}})
  const {feed}=prepareUpdates({works:[sample]},{...registry,notes:untrusted,
    issues:[{repo,id:'links',number:4,body:untrusted}]})
  const project=feed.projects[0]
  assert.ok(!JSON.stringify({...feed,projects:[{...project,works:project.works.map(w=>({...w,title:''}))}]}).includes(untrusted))
  assert.ok(!('issueOptIn' in feed))
  assert.equal(forAssistant(prompt,undefined,feed.updates),prompt)
  const text=forAssistant(prompt,project,feed.updates)
  assert.ok(!text.includes(untrusted))
  assert.ok(!text.includes(memory.trim()))
  assert.ok(text.includes('https://github.com/'+repo+'/issues/4'))
  assert.ok(text.includes('legacy'))
  assert.ok(text.includes('确认链接'))
  assert.ok(!text.includes('"display"') && !text.includes('"film"') && !text.includes('"books"'))
  const remembered=forAssistant(prompt,project,feed.updates,memory)
  assert.equal(remembered.split(memory.trim()).length,2)
  assert.ok(remembered.includes('保留已有指引及历史记录'))
  assert.ok(remembered.includes('无法核验') && remembered.includes('仅限本地维护记录'))
  assert.ok(!forAssistant(prompt,undefined,feed.updates,memory).includes(repo))
})

test('each authoring kit supplies the same prompt and an inert example outside the release',()=>{
  for (const type of ['manga','novel','trailer']) {
    const data=unzipSync(readFileSync('public/kit/'+type+'-template.zip'),
      {filter:f=>/AGENTS|LISTING_PROMPT|UPDATE_PROMPT|README/.test(f.name)})
    assert.equal(Buffer.from(data['tools/AGENTS.example.md']).toString(),memory)
    assert.equal(Buffer.from(data['tools/UPDATE_PROMPT.txt']).toString(),prompt)
    assert.equal(Buffer.from(data['tools/LISTING_PROMPT.txt']).toString(),firstListing)
    assert.ok(Object.keys(data).every(k=>k==='README.md' || k.startsWith('tools/')))
    assert.ok(!Object.keys(data).some(k=>k.endsWith('/AGENTS.md')))
    assert.match(Buffer.from(data['README.md']).toString(),/tools\/UPDATE_PROMPT.txt/)
    assert.match(Buffer.from(data['README.md']).toString(),/tools\/LISTING_PROMPT.txt/)
  }
  for (const f of ['llms.txt','kit/AI_PROMPT.txt','kit/NOVEL_PROMPT.txt','kit/TRAILER_PROMPT.txt',
    'kit/TRANSLATE_PROMPT.txt','kit/LITE_PROMPT.txt']) {
    const text=read('public/'+f)
    assert.ok(text.includes(PUBLIC_URL+'kit/UPDATE_PROMPT.txt'))
    assert.ok(text.includes(PUBLIC_URL+'kit/AGENTS.example.md'))
    assert.ok(text.includes(PUBLIC_URL+'kit/LISTING_PROMPT.txt'))
    assert.ok(text.includes(PUBLIC_URL+'updates.json'))
    if (f!=='llms.txt') {
      assert.match(text,/发布已登记的作品时，.*重新获取/)
      assert.match(text,/首次上架时，记住这部作品/)
      assert.match(text,/即使还在等审核或没有公告/)
      assert.match(text,/无需作者再复制提示词/)
    }
  }
})

test('only final material entering a requested release triggers automatic checks across publishing formats',()=>{
  const oldTiming=/每次更新前|每次更新(下表中的作品|本作|这部作品)|更新作品前|开工前|下次更新重试/
  const commands=['AI','NOVEL','TRAILER','LITE','TRANSLATE'].map(key=>read('public/kit/'+key+'_PROMPT.txt'))
  for(const text of [memory,firstListing,prompt,...commands]) {
    assert.match(text,/已定稿，且作者明确要求发布、申请上架或更新公开版本时，才主动核对/)
    assert.match(text,/不查公告或 Issue，不提醒上架，不改维护记录/)
    assert.match(text,/仅完成作品或说「更新一下」也不触发检查/)
    assert.doesNotMatch(text,oldTiming)
    assert.ok(text.indexOf('已定稿')<text.indexOf('updates.json'))
  }
  for(const text of [memory,firstListing,...commands]) assert.match(text,/同时委托创作和发布/)
  assert.match(memory,/打开工作区、收到 Issue 都不触发核对/)
  assert.match(memory,/作者单独要求核查已发布版本时.*不据此发布/)
  for(const text of [firstListing,prompt,...commands]) assert.match(text,/替换本作的检查时机/)
  const guide=read('public/llms.txt')
  assert.match(guide,/only when the material is final and the author asks to publish/)
  assert.match(guide,/skip notices and issues/)
  assert.doesNotMatch(guide,/each future edit|before each update|next edit/i)
  for (const f of ['README.md','docs/updates.md','docs/catalog.md','docs/novel.md','docs/template.md',
    'docs/trailer.md','.github/ISSUE_TEMPLATE/listing.yml','catalog/updates.json']) {
    assert.doesNotMatch(read(f),oldTiming,f)
  }
})

test('authoring decisions stay outside publishing, checking and repository instructions',()=>{
  const comic=read('public/kit/AI_PROMPT.txt')
  const novel=read('public/kit/NOVEL_PROMPT.txt')
  assert.match(comic,/保留穿插的番外/)
  assert.doesNotMatch(comic,/主线在前，番外单列|bonus\/ 放最后|按剧情正序/)
  assert.match(novel,/不润色、续写、补写或改动原有分章/)
  assert.match(firstListing,/不要为了上架而创作/)
  assert.match(prompt,/不依据通知或示例改写作品/)
  assert.match(memory,/本段只约定发布维护/)
  assert.match(read('public/llms.txt'),/Publish a completed film teaser/)
})

test('first listing records the work before approval, independent of the per-notice log',()=>{
  assert.match(firstListing,/已申请待审核/)
  assert.match(firstListing,/即使没有公告/)
  assert.match(firstListing,/只问一次/)
  assert.match(firstListing,/拒绝时跳过/)
  assert.match(firstListing,/不要擅自创建新仓库、提交或推送维护文件/)
  assert.match(firstListing,/未写入/)
  assert.equal(memory.split('<!-- starpage-post:maintenance:v1 -->').length,2)
  assert.equal(memory.split('<!-- /starpage-post:maintenance -->').length,2)
  const [targets,checks]=memory.split('### 核对记录')
  assert.match(targets,/每次准备发布下表中的作品时，重新获取/)
  assert.match(targets,/repo .*ref .*path .*format .*上架状态/)
  assert.match(checks,/通知编号 .*核对日期/)
  assert.ok(memory.includes(PUBLIC_URL+'updates.json') && memory.includes(PUBLIC_URL+'catalog.json'))
  assert.ok(memory.includes('works[].updates') && memory.includes('下次发布时重试'))
  assert.match(memory,/无需作者再次提醒或复制提示词/)
  assert.match(memory,/不在后台运行/)
})
