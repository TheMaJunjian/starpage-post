import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { destination, feedbackDraft } from '../src/feedback.ts'
import { parseManifest, sourceKey } from '../src/model.ts'
import { APPROVAL, INBOX_ID, DRAGON, registrations, parseRegistrations, registrationFor, validLogin } from '../src/postman.ts'
import { PROJECT, PROJECT_URL, PUBLIC_URL, rawUrl, repoSource } from '../src/sources.ts'
import { prepareRegistration, publicPostman } from '../scripts/postman.mjs'
import { githubClient, processEvent, verifyPublished } from '../scripts/postman-notify.mjs'

const api='https://api.github.com'
const inbox=api+'/repos/'+PROJECT
const url=inbox+'/issues/19'
const labelUrl=inbox+'/labels/'+encodeURIComponent(APPROVAL)
const label={name:APPROVAL,id:998}
const owner={id:140671690,type:'User',login:'TheMaJunjian'}
const bot={id:41898282,login:'github-actions[bot]',type:'Bot'}
const sha='a'.repeat(40)
const repo={id:INBOX_ID,owner,full_name:PROJECT,private:false,has_issues:true,archived:false,disabled:false}
const external=repoSource('publisher/anthology','public','books/one')
const first={source:external,repoId:42,userId:701,login:'Artist-one',format:'comic'}
const second={...first,login:'Artist-two',userId:702,source:{...external,path:'books/two'}}
const routes=parseRegistrations({version:1,works:[first,second]})
const manifest={version:1,title:'山海 @bad',chapters:[{title:'第 1 话',pages:['page.webp']}]}
const env={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:PROJECT,GITHUB_REPOSITORY_ID:String(INBOX_ID),
  GITHUB_ACTOR_ID:String(owner.id),GITHUB_ACTOR:owner.login,GITHUB_TRIGGERING_ACTOR:owner.login,
  GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:sha,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'issues'}
const read=name=>readFileSync(name,'utf8')
const published=(works=routes)=>({version:1,works:works.filter(r=>r.source.kind==='github').map(({source,format})=>({
  key:sourceKey(source),source,title:manifest.title,...(format==='preview'&&{preview:true}),
}))})
const draft=(book,overrides={},approved=routes)=>feedbackDraft({
  book,pos:{chapter:0,page:0,focus:'page'},edition:{language:'',images:false},topic:'文字错漏',
  lite:false,message:'读者内容绝不转述。\n::warning::不要执行\n$(echo test)',detail:'右下角',...overrides,
},approved)

function scenario({route=first,source=route.source,works=routes,content=manifest,extra={},comments=[],authorIssues=false}={}) {
  const account={id:route.userId,login:route.login,type:'User'}
  const message=draft({source,comic:parseManifest(content)},extra,works)
  const issue={id:85001,number:19,repository_url:inbox,title:message.subject,body:message.body,labels:[label],state:'open',
    locked:false,user:{id:888,type:'User',login:'reader'},comments:comments.length,updated_at:'2026-12-17T12:00:00Z'}
  const event={action:'labeled',sender:structuredClone(owner),label:{...label},repository:structuredClone(repo),issue:structuredClone(issue)}
  const catalog=published(works)
  for (const row of catalog.works) row.title=content.title
  const data=new Map([
    [inbox,repo],[labelUrl,label],[url,issue],
    [inbox+'/issues?state=all&per_page=100&page=1',[issue]],
    [inbox+'/git/ref/heads/main',{object:{type:'commit',sha}}],
    [api+'/users/'+account.login,account],
    [PUBLIC_URL+'catalog.json',catalog],[PUBLIC_URL+'postman.json',publicPostman(catalog,works)],
  ])
  if (source.kind==='github') {
    const project=api+'/repos/'+source.repo
    data.set(project,{...repo,id:route.repoId,full_name:source.repo,has_issues:authorIssues})
    data.set(rawUrl(source,'comic.json'),content)
    if (source.repo===DRAGON&&authorIssues) data.set(project+'/issues?state=all&per_page=100&page=1',[])
  } else data.set(PUBLIC_URL+'samples/'+source.id+'/comic.json',content)
  for (let n=0;n<=comments.length;n+=100) {
    data.set(url+'/comments?per_page=100&page='+(1+n/100),comments.slice(n,n+100))
  }
  const calls=[],posts=[]
  const get=async path=>{
    calls.push(path)
    assert.ok(data.has(path),'Unexpected GET '+path)
    return structuredClone(data.get(path))
  }
  const post=async(path,fields)=>{
    posts.push({path,...fields})
    if (path===inbox+'/labels') return {...fields,id:21}
    assert.equal(path,url+'/comments')
    const saved={...fields,id:358,issue_url:url,user:bot}
    data.set(inbox+'/issues/comments/358',saved)
    return saved
  }
  const client={get,post}
  const run=(overrides={})=>processEvent({...env,...overrides},event,client,works)
  return {data,event,issue,account,calls,posts,run,client}
}

test('only approved per-work personal logins are valid and publication does not expose internal account IDs',()=>{
  for (const login of ['-artist','a--b','@org','org/team','bot[bot]','name\nother','a'.repeat(40),'','owner name','中文','artist@evil.org','a_1']) {
    assert.equal(validLogin(login),false,login)
  }
  const reject=(...works)=>assert.throws(()=>parseRegistrations({version:1,works}))
  for (const override of [{login:'a @other'},{userId:0},{userId:'12'},{repoId:null},{repoId:INBOX_ID},{format:'novel'},
    {unknown:true},{source:{...external,novel:true}},{source:{...external,path:'../sibling'}},{source:{...external,ref:''}},
    {source:{kind:'local',id:'a'}},{source:{kind:'sample',id:'wind'}}]) reject({...first,...override})
  reject(first,first)
  reject(first,{...second,repoId:500})
  reject(first,{...second,login:first.login})
  reject(first,{...second,userId:first.userId})
  assert.throws(()=>publicPostman(published([first]),routes))
  assert.throws(()=>publicPostman(published([{...first,format:'preview'},second]),routes))
  const feed=publicPostman(published(),routes)
  assert.deepEqual(feed.works.map(w=>w.login),['Artist-one','Artist-two'])
  assert.doesNotMatch(JSON.stringify(feed),/userId|repoId/)
  assert.deepEqual(JSON.parse(read('public/postman.json')),publicPostman(JSON.parse(read('public/catalog.json'))))
})

test('registration proposal looks up only a verified public location without inferring a recipient or writing consent',async()=>{
  const s=scenario()
  const address='https://github.com/publisher/anthology/tree/public/books/one'
  const prepare=(input,login)=>prepareRegistration(input,login,published(),s.client.get)
  for(const login of ['@wrong','org/team','',undefined]) await assert.rejects(prepare(address,login))
  await assert.rejects(prepare(address+'/other',first.login))
  await assert.rejects(prepare('https://unlisted.example/',first.login))
  assert.deepEqual(s.calls,[])
  assert.deepEqual(await prepare(address,first.login),first)
  s.account.type='Organization'
  await assert.rejects(prepare(address,first.login))
  s.account.type='User'
  s.data.set(rawUrl(external,'comic.json'),{...manifest,feedback:false})
  await assert.rejects(prepare(address,first.login))
  assert.deepEqual(s.posts,[])
})

test('a publisher can opt in by directory without enabling its own Issues, including a preview',async()=>{
  for (const route of routes) {
    const s=scenario({route})
    assert.equal(await s.run(),PROJECT_URL+'/issues/19#issuecomment-358')
    assert.equal(s.posts.length,1)
    assert.equal(s.posts[0].path,url+'/comments')
    assert.deepEqual(s.posts[0].body.match(/@[\w-]+/g),['@'+route.login])
    assert.match(s.posts[0].body,/文字错漏 · 第 1 话 · 第 1 页/)
    assert.doesNotMatch(s.posts[0].body,/bad|读者内容|右下角|warning|echo|\.webp|reader/)
    assert.ok(!s.calls.some(p=>p.includes('anthology/issues')))
    assert.ok(s.calls.includes(inbox+'/issues/comments/358'))
  }
  const preview={...first,format:'preview'}
  const content=JSON.parse(read('public/samples/fog/comic.json'))
  const s=scenario({route:preview,works:[preview],content})
  assert.equal(await s.run(),PROJECT_URL+'/issues/19#issuecomment-358')
  const book={source:external,comic:parseManifest(manifest)}
  assert.equal(destination(book,'剧情疑问',false,routes).repo,PROJECT)
  assert.equal(destination(book,'剧情疑问',false,[]).repo,external.repo)
  assert.equal(destination(book,'剧情疑问',false,[preview]).repo,external.repo)
  assert.equal(destination({...book,source:{...external,ref:'other'}},'剧情疑问',false,routes).repo,external.repo)
  assert.equal(destination({...book,comic:{...book.comic,feedback:false}},'剧情疑问',false,routes),undefined)
})

test('both enrolled works and both ferry layouts address the owner in the original Issue only',async()=>{
  const cases=[{kind:'sample',id:'ferry'},{kind:'sample',id:'ferry-pages'},repoSource(DRAGON,'main')]
  for (const source of cases) {
    const route=registrationFor(source)
    const content=source.kind==='sample'?JSON.parse(read('public/samples/'+source.id+'/comic.json')):manifest
    const s=scenario({route,source,works:registrations,content,authorIssues:true})
    await s.run()
    assert.equal(s.posts.length,1)
    assert.match(s.posts[0].body,/@TheMaJunjian，/)
  }
})

test('only a first-run label event from the owner on main can notify, never a PR, outsider or replay',async()=>{
  for(const overrides of [{GITHUB_EVENT_NAME:'issues_comment'},{GITHUB_ACTIONS:'false'},{GITHUB_ACTOR_ID:'100'},
    {GITHUB_TRIGGERING_ACTOR:'different'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REF:'refs/heads/test'},
    {GITHUB_REPOSITORY:'other/starpage-post'},{GITHUB_REPOSITORY_ID:'1'}]) {
    const s=scenario()
    assert.equal(await s.run(overrides),'ignored')
    assert.deepEqual(s.calls,[])
    assert.deepEqual(s.posts,[])
  }
  for (const edit of [e=>e.action='opened',e=>e.label.name='not approved',e=>e.sender.type='Bot',
    e=>e.sender.id=123,e=>e.repository.private=true,e=>e.issue.title='[书城] 请登记用户',
    e=>e.issue.labels=[],e=>e.issue.state='closed',e=>e.issue.pull_request={},e=>e.issue.locked=true,
    e=>e.issue.repository_url='https://evil.test',e=>e.issue.user.type='Bot']) {
    const s=scenario()
    edit(s.event)
    assert.equal(await s.run(),'ignored')
    assert.deepEqual(s.calls,[])
    assert.deepEqual(s.posts,[])
  }
})

test('changed consent, identity, routing, approval or letter contents prevent notification',async()=>{
  for (const edit of [
    s=>s.data.set(PUBLIC_URL+'postman.json',{version:1,works:[]}),
    s=>s.data.get(api+'/users/Artist-one').id=987,
    s=>s.data.get(api+'/users/Artist-one').login='another',
    s=>s.data.get(api+'/users/Artist-one').type='Organization',
    s=>s.data.get(api+'/repos/publisher/anthology').id=456,
    s=>s.data.get(api+'/repos/publisher/anthology').private=true,
    s=>s.data.get(inbox+'/git/ref/heads/main').object.sha='b'.repeat(40),
    s=>s.data.set(url,{...s.issue,labels:[]}),
    s=>s.data.set(url,{...s.issue,comments:1}),
    s=>s.data.set(url,{...s.issue,updated_at:'later'}),
    s=>s.data.set(url,{...s.issue,body:'edited after approval'}),
    s=>s.data.set(url,{...s.issue,title:'a new title'}),
    s=>s.data.set(url,{...s.issue,id:99}),
    s=>s.data.set(url,{...s.issue,state:'closed'}),
    s=>s.data.set(url,{...s.issue,pull_request:{}}),
    s=>s.event.issue.body=s.event.issue.body.replace('右下角','指向他人'),
  ]) {
    const s=scenario()
    edit(s)
    await assert.rejects(s.run())
    assert.deepEqual(s.posts,[])
  }
  for(const feedback of [false,{form:'https://example.org/submit'},{email:'editor@example.org'}]) {
    const s=scenario()
    s.data.set(rawUrl(external,'comic.json'),{...manifest,feedback})
    assert.equal(await s.run(),'held-invalid')
    assert.deepEqual(s.posts,[])
  }
  const outsider=scenario()
  outsider.event.issue.body=outsider.event.issue.body.replace('books/one','books/unknown')
  assert.equal(await outsider.run(),'unregistered')
  assert.deepEqual(outsider.calls,[])
  const sensitive=scenario({extra:{message:'请联系 reader@example.org'}})
  assert.equal(await sensitive.run(),'held-sensitive')
  assert.deepEqual(sensitive.posts,[])
  const repeat=scenario()
  repeat.data.get(inbox+'/issues?state=all&per_page=100&page=1').push({...repeat.issue,state:'closed',number:1})
  assert.equal(await repeat.run(),'held-duplicate')
  assert.deepEqual(repeat.posts,[])
})

test('receipt authentication spans all comment pages and delivery errors are never automatically retried',async()=>{
  const forged={id:4,body:'<!-- starpage-post:author-mention:v1:85001 -->',user:{id:2,login:bot.login,type:'User'},issue_url:url}
  const s=scenario({comments:[forged]})
  await s.run()
  assert.equal(s.posts.length,1)
  const comments=Array.from({length:100},(_,i)=>({...forged,id:i+1}))
  comments.push(s.data.get(inbox+'/issues/comments/358'))
  const next=scenario({comments})
  assert.equal(await next.run(),'already-sent')
  assert.ok(next.calls.some(path=>path.endsWith('page=2')))
  assert.deepEqual(next.posts,[])
  const timeout=scenario()
  const original=timeout.client.post
  timeout.client.post=async(...args)=>{await original(...args); throw new Error('timeout')}
  await assert.rejects(timeout.run())
  assert.equal(timeout.posts.length,1)
  const mismatch=scenario()
  mismatch.client.post=async(...args)=>{
    const created=await original(...args)
    mismatch.data.set(inbox+'/issues/comments/358',{...created,body:'incorrect'})
    return created
  }
  await assert.rejects(mismatch.run())
})

test('setup only provisions an absent label, check mode is read-only, and token transport is confined to the inbox',async()=>{
  const s=scenario({works:[first]})
  assert.equal(await verifyPublished(s.client.get,[first]),1)
  s.event.ref=env.GITHUB_REF
  s.event.after=sha
  assert.equal(await s.run({GITHUB_EVENT_NAME:'push'}),'label-ready')
  assert.deepEqual(s.posts,[])
  s.data.set(labelUrl,null)
  assert.equal(await s.run({GITHUB_EVENT_NAME:'push'}),'label-created')
  assert.equal(s.posts.length,1)
  assert.equal(s.posts[0].name,APPROVAL)
  assert.equal(s.posts[0].path,inbox+'/labels')
  const sent=[]
  const client=githubClient('fake-for-test',async(link,opts)=>{sent.push({link,opts});return Response.json({ok:true},{status:201})})
  for (const address of [api+'/repos/publisher/anthology/issues/1/comments',inbox+'/issues',inbox+'/../wrong/issues/1/comments',
    url+'/comments?redirect=x',inbox+'/issues/0/comments','https://example.org/labels']) await assert.rejects(client.post(address,{body:'a'}))
  assert.deepEqual(sent,[])
  await client.post(url+'/comments',{body:'only test'})
  assert.equal(sent[0].opts.method,'POST')
  assert.equal(sent[0].opts.redirect,'error')
  assert.equal(sent[0].opts.headers.Authorization,'Bearer fake-for-test')
})
