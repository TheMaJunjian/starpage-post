import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { unzipSync } from 'fflate'
import { autoTitle, formBody, listingForm, manifestLink, publishRequest, submissionLink } from '../src/autoListing.ts'
import { PROJECT, PUBLIC_URL, readerLink, repoSource, rawUrl } from '../src/sources.ts'
import { publishModes, planRequest } from '../src/publishChoices.ts'
import { inspectComic } from '../src/checks.ts'
import { inspectVideo } from '../src/videoChecks.ts'
import { inspectNovel } from '../src/novelChecks.ts'
import { sourceKey } from '../src/model.ts'
import { INBOX_ID } from '../src/postman.ts'
import { assetsOf, manifestName } from '../scripts/release-files.mjs'
import { automaticPath, buildCatalog } from '../scripts/catalog.mjs'
import { prepareUpdates } from '../scripts/updates.mjs'
import { append, blobSha, checkListing, parseApplication, listingReader, publicBytes, today } from '../scripts/listing-check.mjs'
import { client, register, screen, trusted, matches, acknowledge } from '../scripts/listing-actions.mjs'

const load=name=>readFileSync(name,'utf8')
const encoded=data=>Buffer.from(JSON.stringify(data))
const empty={version:1,blocked:[],entries:[]}
const actor={id:602,login:'reader',type:'User'}
const revision='a'.repeat(40),treeId='b'.repeat(40),main='c'.repeat(40),commit='d'.repeat(40)
const root='https://api.github.com/repos/'
const project=root+PROJECT
const bookSource=repoSource('Studio/Public','main','双 页')
const issueFor=source=>({
  user:actor,state:'open',locked:false,id:1001,number:32,repository_url:project,
  title:autoTitle+' ignored title @example',body:formBody(manifestLink(source)),
})
const issueUrl=project+'/issues/32'
const event={issue:issueFor(bookSource),sender:actor,action:'opened',repository:{id:INBOX_ID,full_name:PROJECT,private:false}}
const env={GITHUB_REPOSITORY:PROJECT,GITHUB_REPOSITORY_ID:String(INBOX_ID),GITHUB_RUN_ATTEMPT:'1',
  GITHUB_ACTIONS:'true',GITHUB_SHA:main,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'issues',
  GITHUB_ACTOR:actor.login,GITHUB_TRIGGERING_ACTOR:actor.login,GITHUB_ACTOR_ID:String(actor.id)}
function fixture(id='ferry',custom,path=bookSource.path) {
  const novel=id==='stars',video=id==='beacon'
  const s={...bookSource,path,...(video&&{video:true}),...(novel&&{novel:true})}
  const api=root+s.repo
  const folder='public/samples/'+id+'/'
  const name=manifestName(novel,video)
  const manifest=custom??JSON.parse(load(folder+name))
  const {comic,novel:story,video:movie}=(video?inspectVideo:novel?inspectNovel:inspectComic)({text:JSON.stringify(manifest),scope:'manifest'})
  const book=movie??story??comic
  const paths=book?assetsOf(book,novel,video):[]
  const repo={id:75,full_name:s.repo,owner:{id:17,type:'Organization'},visibility:'public',private:false,fork:false,default_branch:'main'}
  const tip={name:'main',commit:{sha:revision,commit:{tree:{sha:treeId}}}}
  const tree={truncated:false,sha:treeId,tree:[]}
  const files=new Map()
  function file(path,data) {
    tree.tree.push({path:s.path+'/'+path,size:data.length,mode:'100644',type:'blob',sha:blobSha(data)})
    for (const ref of ['main',revision]) files.set(rawUrl({...s,ref},path),data)
  }
  file(name,encoded(manifest))
  for (const path of paths) file(path,custom&&!custom.lite?readFileSync('public/samples/wind/cover.webp'):readFileSync(folder+path))
  const read=async(url,max)=>{
    if (url===api) return encoded(repo)
    if (url===api+'/branches/main') return encoded(tip)
    if (url===api+'/git/trees/'+treeId+'?recursive=1') return encoded(tree)
    const bytes=files.get(url)
    assert.ok(bytes&&bytes.length<=max,'unexpected read '+url)
    return bytes
  }
  return {issue:issueFor(s),s,read,repo,tip,tree,files,paths,manifest}
}

test('any reader can index an existing GitHub manifest without claiming authorship, write permission or feature flags',async()=>{
  for (const id of ['ferry','stars','fog','tide','beacon']) {
    const f=fixture(id)
    const result=await checkListing(f.issue,empty,f.read)
    assert.equal(result.total,f.paths.length)
    assert.equal(result.checked,result.total)
    const next=append(empty,result.entry)
    const catalog=buildCatalog(undefined,next)
    assert.ok(matches(f.issue,catalog,next))
    const item=catalog.works.at(-1)
    assert.equal(item.title,f.manifest.title)
    assert.equal(item.author,f.manifest.author)
    assert.deepEqual(item.community,{issue:32})
    assert.deepEqual(item.source,f.s)
    assert.equal(!!item.novel,id==='stars')
    assert.equal(!!item.video,id==='beacon')
    assert.equal(!!item.preview,id==='fog')
    assert.equal(result.entry.ownerId,17)
    assert.equal(item.added,today())
    assert.equal(item.key,sourceKey(f.s))
    assert.equal(item.coverPreview,undefined)
    assert.equal(item.featured,undefined)
    assert.doesNotMatch(JSON.stringify(item),/ignored title|reader|@example|support|repoId|ownerId|chapters|script>/)
    const {feed,plan}=prepareUpdates(catalog)
    assert.equal(feed.projects.at(-1).works[0].reader,readerLink(f.s))
    assert.ok(!plan.some(p=>p.repo===f.s.repo&&p.status==='review'))
    assert.equal((await screen({...f.issue,number:99},next,f.read)).status,'duplicate')
  }
})

test('one public repository serves different media by path and only an explicit work is withdrawn',async()=>{
  const books=['ferry','wind','stars','fog'].map(id=>fixture(id,undefined,'books/'+id))
  const tree=books.flatMap(f=>f.tree.tree)
  let registry=empty
  for(const [i,f] of books.entries()) {
    f.tree.tree=tree
    f.issue.number=50+i
    const {entry}=await checkListing(f.issue,registry,f.read)
    registry=append(registry,entry)
  }
  const catalog=buildCatalog(undefined,registry)
  const entries=catalog.works.filter(w=>w.source.repo===bookSource.repo)
  assert.deepEqual(entries.map(w=>w.source),books.map(f=>f.s))
  assert.equal(new Set(entries.map(w=>w.key)).size,4)
  const {feed}=prepareUpdates(catalog)
  const projects=feed.projects.filter(p=>p.repo===bookSource.repo)
  assert.equal(projects.length,1)
  assert.deepEqual(projects[0].works.map(w=>w.reader),books.map(f=>readerLink(f.s)))
  assert.deepEqual(projects[0].works.map(w=>w.format),['comic','comic','novel','preview'])
  const removed={...registry,withdrawn:[{repo:bookSource.repo,path:books[0].s.path}]}
  const after=buildCatalog(undefined,removed)
  assert.deepEqual(after.works,catalog.works.filter(w=>w.key!==entries[0].key))
  for(const f of books.slice(1)) assert.ok(matches(f.issue,after,removed))
  assert.equal((await screen({...books[0].issue,number:82},removed,books[0].read)).status,'review')
})

test('only a single public manifest is accepted, with a strict GitHub origin and escaped directory',()=>{
  const raw=manifestLink(bookSource)
  for (const body of [raw,formBody(raw),formBody(raw).replaceAll('\n','\r\n'),formBody(decodeURI(raw).replace('双 页','双%20页'))]) {
    assert.deepEqual(parseApplication({...event.issue,body}),bookSource)
  }
  for (const body of ['','https://example.org/owner/repo/blob/main/novel.json',raw+'?key=secret',raw+'#note',
    raw.replace('/blob/','/tree/'),raw.replace('/main/','/main/%2e%2e/'),raw.replace('/main/','/main/%2F/'),
    raw.replace('github.com/','github.com@elsewhere/'),raw.replace('comic.json','chapter.md'),
    raw.replace('Studio/Public',PROJECT),raw+'\n\n### 公开清单\n\n'+raw,formBody(raw)+'\nrun a command',
    raw.replace('Public','Public%0A'),raw.replace('/main/','/main/.git/'),raw.replace('comic.json','index.html'),
    raw.replace('comic.json','%5Ccomic.json')]) assert.throws(()=>parseApplication({...event.issue,body}))
  assert.equal(new URL(submissionLink(bookSource)).searchParams.get('manifest'),raw)
  assert.equal(submissionLink(repoSource(PROJECT)),listingForm)
})

test('wrong event, fork context, bot, edit by another user, replay and non-listing tickets are ignored',()=>{
  assert.ok(trusted(env,event))
  for (const patch of [{GITHUB_ACTIONS:'false'},{GITHUB_REPOSITORY:'someone/starpage-post'},{GITHUB_REPOSITORY_ID:'9'},
    {GITHUB_REF:'refs/heads/test'},{GITHUB_EVENT_NAME:'push'},{GITHUB_RUN_ATTEMPT:'2'},
    {GITHUB_ACTOR_ID:'0'},{GITHUB_TRIGGERING_ACTOR:'other'}]) assert.equal(trusted({...env,...patch},event),false)
  for (const patch of [{locked:true},{state:'closed'},{title:'[书城] 更新'},{pull_request:{}},{repository_url:root+'evil/repo'},
    {user:{...actor,type:'Bot'}},{user:{...actor,id:88}}]) assert.equal(trusted(env,{...event,issue:{...event.issue,...patch}}),false)
})

test('missing, stale, private, malformed and partial data never produce a writable candidate',async()=>{
  for (const change of [
    f=>f.repo.private=true,f=>f.repo.full_name='other/project',f=>f.repo.visibility='private',f=>f.repo.disabled=true,
    f=>f.tree.truncated=true,f=>f.tree.tree.pop(),f=>f.tree.tree[1].mode='120000',f=>f.tree.tree[1].size=0,
    f=>f.tree.tree[2].sha=treeId,f=>f.tip.name='other',f=>f.tip.commit.sha='not a hash',
    f=>f.files.set(rawUrl(f.s,'comic.json'),Buffer.from('{}')),
    f=>f.files.set(rawUrl({...f.s,ref:revision},f.paths[0]),Buffer.from('bad')),
  ]) {
    const f=fixture()
    change(f)
    const result=await screen(f.issue,empty,f.read)
    assert.ok(!result.candidate)
    assert.notEqual(result.status,'ready')
  }
  for (const manifest of [{},{title:'只有书名',chapters:[{pages:['page.webp']}]}]) {
    const f=fixture('ferry',manifest)
    assert.equal((await screen(f.issue,empty,f.read)).status,'manifest')
  }
  const f=fixture()
  assert.equal((await screen(f.issue,empty,async()=>{throw Error('private failure')})).status,'network')
  for (const id of ['studio/public','repo:75','owner:17','issue:32']) {
    const registry={...empty,blocked:[id]}
    assert.equal((await screen(f.issue,registry,f.read)).status,'review')
  }
  const entry=(await checkListing(f.issue,empty,f.read)).entry
  const gone=buildCatalog(undefined,{version:1,entries:[entry],blocked:['issue:32']})
  assert.equal(gone.works.some(b=>b.key===sourceKey(f.s)),false)
  assert.throws(()=>append(empty,{...entry,work:{...entry.work,featured:true}}))
  const another=fixture('ferry',{...f.manifest,lite:true})
  assert.equal((await screen(another.issue,empty,another.read)).status,'lite')
})

test('long books check every declared asset path even when only a sample of bytes is fetched',async()=>{
  const manifest={title:'长篇',author:'署名',language:'zh',tags:['日常'],description:'首行\n不进入书城的剧本',
    cover:'cover.webp',chapters:[{title:'整卷',pages:Array.from({length:435},(_,i)=>i+'.webp')}]}
  const f=fixture('ferry',manifest)
  const good=await checkListing(f.issue,empty,f.read)
  assert.equal(good.total,436)
  assert.equal(good.checked,3)
  assert.equal(good.entry.work.intro,'首行')
  f.tree.tree.splice(155,1)
  assert.equal((await screen(f.issue,empty,f.read)).status,'assets')
})

function service(f) {
  const calls=[]
  const box={issue:f.issue}
  const api=client('test-only',f.issue.number,async(url,init)=>{
    assert.equal(init.redirect,'error')
    assert.equal(init.headers.Authorization,'Bearer test-only')
    const path=url.slice(project.length)
    const body=init.body&&JSON.parse(init.body)
    calls.push({path,body,method:init.method})
    if (url===issueUrl&&init.method==='GET') return Response.json(box.issue)
    if (url===project+'/git/ref/heads/main') return Response.json({object:{sha:main}})
    if (url===project+'/contents/'+automaticPath&&init.method==='PUT') {
      assert.equal(body.branch,'main')
      assert.equal(body.sha,blobSha(encoded(empty)))
      const file=Buffer.from(body.content,'base64')
      box.stored=JSON.parse(file)
      return Response.json({content:{path:automaticPath,sha:blobSha(file)},commit:{sha:commit}})
    }
    if (url===issueUrl+'/comments'&&init.method==='POST') {
      return Response.json({id:12,issue_url:issueUrl})
    }
    if (url===issueUrl&&init.method==='PATCH') return Response.json({state:body.state})
    throw Error('unexpected GitHub write')
  })
  return {api,calls,box}
}

test('a real event shape can only append the checked metadata, then reply after the live catalog matches',async()=>{
  const f=fixture()
  const {api,calls,box}=service(f)
  const check=await screen(f.issue,empty,f.read)
  assert.equal(check.status,'ready')
  assert.match(check.candidate,/^[\w/+=-]+$/)
  const result=await register(f.issue,check.candidate,main,api,f.read,encoded(empty))
  assert.deepEqual(result,{status:'registered',commit})
  assert.equal(box.stored.entries.length,1)
  const catalog=buildCatalog(undefined,box.stored)
  const before=buildCatalog(undefined,empty)
  assert.deepEqual(catalog.works.slice(0,-1),before.works)
  let attempts=0
  const status=await acknowledge(f.issue,result.status,api,{...check,records:box.stored,commit,
    deploy:'success',wait:async()=>{},read:(link,max)=>publicBytes(link,max,async(url,init)=>{
      assert.ok(url.startsWith(PUBLIC_URL+'catalog.json?release='+commit+'&attempt='))
      assert.equal(init.credentials,'omit')
      return new Response(encoded(++attempts===1?before:catalog))
    })})
  assert.equal(status,'listed')
  assert.equal(attempts,2)
  const writes=calls.filter(item=>item.method!=='GET')
  assert.deepEqual(writes.map(c=>c.method+' '+c.path),[
    'PUT /contents/catalog/automatic.json','POST /issues/32/comments','PATCH /issues/32',
  ])
  assert.match(writes[1].body.body,/核实上架.*18 \/ 18/s)
  assert.ok(writes[1].body.body.includes('[打开作品]('+readerLink(f.s)+')'))
  assert.doesNotMatch(writes[1].body.body,/ignored|test-only|@|明早/)
  assert.equal(writes[2].body.state,'closed')
})
test('stale issue or revision, modified review output and branch conflicts cannot overwrite the registry',async()=>{
  const f=fixture()
  const check=await screen(f.issue,empty,f.read)
  const {api,calls,box}=service(f)
  const submit=(candidate=check.candidate,head=main)=>register(f.issue,candidate,head,api,f.read,encoded(empty))
  for (const change of [{work:{featured:true}},{issue:3},{revision:commit},{token:'secret'},{ownerId:99}]) {
    const edited={...JSON.parse(Buffer.from(check.candidate,'base64').toString()),...change}
    await assert.rejects(submit(encoded(edited).toString('base64')))
  }
  await assert.rejects(submit(check.candidate,commit))
  for (const patch of [{state:'closed'},{locked:true},{body:f.issue.body+'changed'},{title:'another title'}]){
    box.issue={...f.issue,...patch}
    assert.equal((await submit()).status,'withdrawn')
    assert.equal(await acknowledge(f.issue,'network',api),'ignored')
  }
  assert.ok(calls.every(item=>item.method==='GET'))
})

test('deployment failures and unavailable or mismatched live data never close the ticket or claim success',async()=>{
  for (const [status,deploy] of [['registered','failure'],['registered','success'],['network','skipped'],['duplicate','skipped']]) {
    const f=fixture()
    const {api,calls}=service(f)
    const entry=(await checkListing(f.issue,empty,f.read)).entry
    const records=append(empty,entry)
    const index=buildCatalog(undefined,records)
    index.works.at(-1).community.issue++
    const returned=await acknowledge(f.issue,status,api,{records,commit,deploy,wait:async()=>{},read:async()=>encoded(index)})
    assert.notEqual(returned,'listed')
    assert.equal(calls.filter(c=>c.method==='POST').length,1)
    assert.equal(calls.some(c=>c.method==='PATCH'||c.method==='PUT'),false)
    assert.doesNotMatch(calls.at(-1).body.body,/核实上架|@|ignored title/)
  }
})
test('the Actions reader authenticates GitHub metadata only, never the applicant files or the live catalog',async()=>{
  const seen=[]
  const read=listingReader('test-only',async(url,options)=>{
    seen.push(url)
    const metadata=new URL(url).origin==='https://api.github.com'
    assert.equal(options.credentials,'omit')
    assert.equal(options.redirect,'error')
    assert.equal(options.headers.Authorization,metadata?'Bearer test-only':undefined)
    if(metadata)assert.equal(options.method,'GET')
    return new Response('ok')
  })
  for(const url of [root+'studio/books',root+'studio/books/branches/main',
    root+'studio/books/git/trees/'+revision+'?recursive=1',PUBLIC_URL+'catalog.json',
    'https://raw.githubusercontent.com/studio/books/main/comic.json']) {
    assert.equal((await read(url,80)).toString(),'ok')
  }
  for(const url of [root+'studio/books/issues','https://api.github.com/user',root+'studio/books?redirect=1',
    'https://api.github.com.invalid/repos/studio/books']) await assert.rejects(read(url,80),/address/)
  assert.equal(seen.length,5)
})

test('anonymous public reads are limited in size, reject redirects and never send a platform token',async()=>{
  for (const address of ['http://api.github.com/unsafe','https://github.com/fake','https://elsewhere.invalid',
    PUBLIC_URL+'index.html',PUBLIC_URL+'catalog.json/extra','https://raw.githubusercontent.com.bad.test','https://user@api.github.com/repos/a/b']) {
    await assert.rejects(publicBytes(address,100,async()=>{assert.fail('should not send')}),/address/)
  }
  const call=async data=>publicBytes(root+'a/b',10,async(url,init)=>{
    assert.equal(init.credentials,'omit')
    assert.equal(init.redirect,'error')
    assert.deepEqual(Object.keys(init.headers),['user-agent'])
    return new Response(data)
  })
  assert.equal((await call('ok')).toString(),'ok')
  await assert.rejects(call('text over limit'))
})

test('confirmed withdrawal applies to that work across branches without hiding a sibling directory or a novel',async()=>{
  const f=fixture()
  const location={repo:f.s.repo.toLowerCase(),path:f.s.path}
  const withdrawn={...empty,withdrawn:[location]}
  assert.equal((await screen(f.issue,withdrawn,f.read)).status,'review')
  const entry=(await checkListing(f.issue,empty,f.read)).entry
  const duplicate={...entry,work:{...entry.work,ref:'other'}}
  assert.throws(()=>append(withdrawn,duplicate),/review/)
  const sibling={...entry,issue:58,work:{...entry.work,path:'neighbour'}}
  assert.equal(append(withdrawn,sibling).entries.length,1)
  const story=fixture('stars')
  assert.equal((await screen(story.issue,withdrawn,story.read)).status,'ready')
})
test('default branch, grammar, prompt and offline handoff agree on one machine-readable request',async()=>{
  const f=fixture()
  f.issue.body=manifestLink({...f.s,ref:'HEAD'})
  const {entry}=await checkListing(f.issue,empty,f.read)
  assert.equal(entry.work.ref,'main')
  const automation=JSON.parse(load('public/ai.json')).autoListing
  assert.equal(automation.request,publishRequest)
  assert.equal(automation.options,PUBLIC_URL+'kit/PUBLISH_OPTIONS.txt')
  assert.equal(automation.defaultMode,'auto')
  assert.equal(automation.collection.multipleWorksPerRepository,true)
  assert.equal(automation.collection.issuePerWork,true)
  assert.deepEqual(automation.modes,publishModes)
  assert.equal(automation.plan.allowsPublication,false)
  assert.equal(automation.allowsCreativeChanges,false)
  assert.equal(automation.requiresFinalApproval,true)
  for(const [id,mode] of Object.entries(automation.modes)) {
    assert.ok(load('public/kit/PUBLISH_OPTIONS.txt').includes(mode.label))
    assert.match(mode.publish,/我确认有权公开.*公开提交星页书城自动上架/)
    for(const format of ['comic','novel','preview']){
      assert.match(planRequest(id,format),/只给建议，不改文件、不查公告或 Issue、不发布/)
      assert.doesNotMatch(planRequest(id,format),/我确认有权公开|用我的账号/)
    }
  }
  for(const doc of ['ai.txt','llms.txt',...['AI','TRAILER','NOVEL','LISTING','LITE','TRANSLATE','ART_PREP','READING'].map(n=>'kit/'+n+'_PROMPT.txt')]) {
    assert.ok(load('public/'+doc).includes(automation.options),doc)
  }
  assert.equal(automation.form,listingForm)
  assert.equal(automation.repository,PROJECT)
  assert.equal(automation.requiresRepositoryOwnership,false)
  assert.equal(automation.keepEntryWhenUnreachable,true)
  assert.equal(automation.issue.titlePrefix,autoTitle)
  assert.deepEqual(parseApplication({...f.issue,body:automation.issue.bodyTemplate.replace('{manifest}',manifestLink(f.s))}),f.s)
  assert.ok(load('.github/ISSUE_TEMPLATE/auto-list.yml').includes('label: 公开清单'))
  for(const file of ['public/kit/LISTING_PROMPT.txt','public/ai.txt','public/llms.txt','README.md','docs/catalog.md','docs/ai.md']){
    assert.ok(load(file).includes(publishRequest),file)
  }
  for (const id of ['manga','novel','trailer','printed','dialogue']) {
    const files=unzipSync(readFileSync('public/kit/'+id+'-template.zip'),{filter:f=>['tools/ai.json','tools/PUBLISH_OPTIONS.txt','tools/LISTING_PROMPT.txt'].includes(f.name)})
    assert.deepEqual(JSON.parse(Buffer.from(files['tools/ai.json']).toString()).autoListing,automation)
    assert.equal(Buffer.from(files['tools/PUBLISH_OPTIONS.txt']).toString(),load('public/kit/PUBLISH_OPTIONS.txt'))
    assert.equal(Buffer.from(files['tools/LISTING_PROMPT.txt']).toString(),load('public/kit/LISTING_PROMPT.txt'))
  }
})
test('the admission workflow queues requests and cannot run repository code from the incoming event',()=>{
  const yml=load('.github/workflows/auto-list.yml')
  assert.ok(yml.includes('queue: max'))
  assert.ok(yml.includes('uses: ./.github/workflows/pages.yml'))
  assert.equal(yml.match(/contents: write/g)?.length,1)
  assert.equal(yml.match(/issues: write/g)?.length,1)
  assert.doesNotMatch(yml,/pull_request_target|actions: write|npm (ci|i\b|install)|secrets\.|run: [^\n]*\$\{\{/)
  assert.equal(yml.match(/persist-credentials: false/g)?.length,4)
  assert.match(load('.github/workflows/pages.yml'),/workflow_call:/)
})

test('independent episodes pass the same admission stages, round-trip exact metadata and keep video URLs out of the catalog',async()=>{
  for(const custom of [undefined,{title:'外站短剧',author:'作者',description:'一封来信',tags:['悬疑'],chapters:[{src:'https://cdn.example.net/show.mp4'}]}]){
    const f=fixture('beacon',custom)
    const {api,box}=service(f)
    assert.equal(parseApplication(f.issue).video,true)
    const check=await screen(f.issue,empty,f.read)
    assert.equal(check.status,'ready')
    assert.equal(check.total,custom?0:7)
    const result=await register(f.issue,check.candidate,main,api,f.read,encoded(empty))
    assert.equal(result.status,'registered')
    const catalog=buildCatalog(undefined,box.stored)
    assert.ok(matches(f.issue,catalog,box.stored))
    const entry=catalog.works.at(-1)
    assert.equal(entry.video,true)
    assert.equal(entry.pages,0)
    assert.equal(entry.count,custom?1:2)
    assert.deepEqual(entry.translations,custom?[]:['zh-Hans','en'])
    assert.doesNotMatch(JSON.stringify(entry),/\.mp4|\.webm|\.vtt|cdn\.example/)
    assert.match(readerLink(entry.source),/format=video/)
    assert.equal(prepareUpdates(catalog).feed.projects.at(-1).works[0].format,'video')
    assert.equal(matches(issueFor(bookSource),catalog,box.stored),false)
    assert.equal((await screen({...f.issue,number:33},box.stored,f.read)).status,'duplicate')
    assert.equal((await screen({...f.issue,number:33},{...empty,withdrawn:[{repo:f.s.repo,path:f.s.path,video:true}]},f.read)).status,'review')
    const comic=fixture()
    assert.equal((await screen({...comic.issue,number:35},box.stored,comic.read)).status,'ready')
  }
})
test('video admission rejects missing captions, disguised assets and direct movie submissions',async()=>{
  const f=fixture('beacon')
  f.tree.tree=f.tree.tree.filter(row=>!row.path.endsWith('night.en.vtt'))
  assert.equal((await screen(f.issue,empty,f.read)).status,'assets')
  const invalid=fixture('beacon',{...f.manifest,chapters:[{src:'bad.mp4'}]})
  assert.equal((await screen(invalid.issue,empty,invalid.read)).status,'assets')
  assert.throws(()=>parseApplication({...f.issue,body:'https://cdn.example.net/file.mp4'}))
  const broken=fixture('beacon',{...f.manifest,chapters:[{src:'https://localhost/movie.mp4'}]})
  assert.equal((await screen(broken.issue,empty,broken.read)).status,'manifest')
})
