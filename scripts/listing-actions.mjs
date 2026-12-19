import { appendFileSync, readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { INBOX_ID } from '../src/postman.ts'
import { PROJECT, PUBLIC_URL, PROJECT_URL, repoSource, rawUrl, readerLink } from '../src/sources.ts'
import { MAX_MANIFEST, sourceKey } from '../src/model.ts'
import { automaticPath, readAutomatic, catalogEntry } from './catalog.mjs'
import { append, blobSha, checkListing, optedIn, parseApplication, reason, reasons,
  listingReader, publicBytes, repoInfo, requireThat, revision } from './listing-check.mjs'

const site='https://api.github.com/repos/'+PROJECT
const positive=n=>Number.isSafeInteger(n)&&n>0
const sha=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s)
const pathOf=n=>'/issues/'+n
const single=(issue,n)=>issue?.number===n&&positive(n)&&positive(issue.id)&&!issue.pull_request&&!issue.locked&&
  issue.state==='open'&&issue.repository_url===site&&issue.user?.type==='User'&&positive(issue.user.id)&&optedIn(issue)
export function trusted(env,event) {
  const {issue,repository,sender}=event
  return env.GITHUB_ACTIONS==='true'&&env.GITHUB_EVENT_NAME==='issues'&&env.GITHUB_REF==='refs/heads/main'&&
    env.GITHUB_REPOSITORY===PROJECT&&env.GITHUB_REPOSITORY_ID===String(INBOX_ID)&&env.GITHUB_RUN_ATTEMPT==='1'&&
    sha(env.GITHUB_SHA)&&repository?.id===INBOX_ID&&repository.full_name===PROJECT&&repository.private===false&&
    ['opened','reopened','edited'].includes(event.action)&&single(issue,issue?.number)&&
    sender?.type==='User'&&sender.id===issue.user.id&&sender.login===issue.user.login&&
    env.GITHUB_ACTOR===sender.login&&env.GITHUB_TRIGGERING_ACTOR===sender.login&&env.GITHUB_ACTOR_ID===String(sender.id)
}

// Only the fixed project, one catalog file, and the initiating Issue can be written.
// Review, registration, deployment, and acknowledgements have separate job tokens.
export function client(token,n,send=fetch) {
  requireThat(!!token&&positive(n))
  const issue=pathOf(n)
  async function request(method,path,body) {
    const response=await send(site+path,{
      method,redirect:'error',signal:AbortSignal.timeout(20000),
      headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,
        ...(body&&{'Content-Type':'application/json'})},
      ...(body&&{body:JSON.stringify(body)}),
    })
    requireThat(response.ok,response.status===409?'changed':'publish')
    return response.json()
  }
  return {
    latest:()=>request('GET',issue),
    head:()=>request('GET','/git/ref/heads/main'),
    replace:(old,content)=>request('PUT','/contents/'+automaticPath,{
      branch:'main',sha:blobSha(old),message:'Index public work from Starpage request #'+n,
      content:content.toString('base64'),
    }),
    reply:body=>request('POST',issue+'/comments',{body}),
    close:()=>request('PATCH',issue,{state:'closed',state_reason:'completed'}),
  }
}
async function unchanged(api,expected) {
  const latest=await api.latest()
  return single(latest,expected.number)&&latest.id===expected.id&&latest.user.id===expected.user.id&&
    latest.title===expected.title&&latest.body===expected.body
}

export async function screen(issue,registry=readAutomatic(),read=publicBytes) {
  try {
    const {entry,checked,total}=await checkListing(issue,registry,read)
    return {status:'ready',candidate:Buffer.from(JSON.stringify(entry)).toString('base64'),checked,total}
  } catch(error) {return {status:reason(error)}}
}

// Recreate the only allowable book metadata from the public manifest. Do not
// accept an arbitrary patch, paths, subscription changes or a featured flag.
export async function register(issue,encoded,head,api,read=publicBytes,old=readFileSync(automaticPath)) {
  requireThat(sha(head)&&typeof encoded==='string'&&encoded.length<64000)
  const source=parseApplication(issue)
  const repo=await repoInfo(read,source)
  const s=repoSource(repo.full_name,source.ref==='HEAD'?repo.default_branch:source.ref,source.path,!!source.novel,!!source.video)
  const entry=JSON.parse(Buffer.from(encoded,'base64').toString('utf8'))
  const {sha:revisionId}=await revision(read,s)
  requireThat(entry.revision===revisionId,'changed')
  const name=s.video?'video.json':s.novel?'novel.json':'comic.json'
  const bytes=await read(rawUrl({...s,ref:revisionId},name),MAX_MANIFEST)
  const work=catalogEntry(s,new TextDecoder('utf-8',{fatal:true}).decode(bytes),entry.work.added)
  const exact={work,revision:revisionId,ownerId:repo.owner.id,repoId:repo.id,issue:issue.number}
  requireThat(isDeepStrictEqual(entry,exact))
  const next=append(JSON.parse(old),exact)
  const data=Buffer.from(JSON.stringify(next,null,2)+'\n')
  requireThat((await api.head()).object?.sha===head,'changed')
  if (!await unchanged(api,issue)) return {status:'withdrawn'}
  const written=await api.replace(old,data)
  requireThat(written.content?.path===automaticPath&&written.content?.sha===blobSha(data)&&sha(written.commit?.sha),'publish')
  return {status:'registered',commit:written.commit.sha}
}

export function matches(issue,index,records) {
  const row=records.entries.find(e=>e.issue===issue.number)
  if (!row||index?.version!==1||!Array.isArray(index.works)) return false
  const {work}=row
  const source=repoSource(work.repo,work.ref,work.path,!!work.novel,!!work.video)
  const requested=parseApplication(issue)
  if (source.repo.toLowerCase()!==requested.repo.toLowerCase()||source.path!==requested.path||
    !!source.video!==!!requested.video||!!source.novel!==!!requested.novel||requested.ref!=='HEAD'&&requested.ref!==source.ref) return false
  return index.works.some(item=>item.community?.issue===issue.number&&item.key===sourceKey(source)&&
    isDeepStrictEqual(item.source,source)&&item.title===work.title&&item.author===work.author&&!item.featured)
}

export async function acknowledge(issue,status,api,{read=publicBytes,records=readAutomatic(),commit,deploy,checked,total,
  wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}) {
  if (['withdrawn','ignored'].includes(status)||!await unchanged(api,issue)) return 'ignored'
  let reader=''
  if (status==='registered'&&deploy==='success'&&sha(commit)) {
    for (let i=0;i<6;i++) {
      if (i) await wait(8000)
      try {
        const data=await read(PUBLIC_URL+'catalog.json?release='+commit+'&attempt='+i,8*1024*1024)
        const catalog=JSON.parse(data)
        if (matches(issue,catalog,records)) {
          reader=readerLink(catalog.works.find(item=>item.community?.issue===issue.number).source)
          break
        }
      } catch { /* The Pages CDN might still be switching versions. */ }
    }
  }
  const code=Object.hasOwn(reasons,status)?status:'publish'
  const scope=positive(checked)&&positive(total)&&checked<=total?'引用文件目录已核对，实际读取 '+checked+' / '+total+' 个文件。':''
  // Only a canonical URL with encoded parameters, never applicant Markdown or mentions.
  const body=reader?
    '已在[星页书城]('+PUBLIC_URL+'?sort=recent)核实上架。'+scope+'清单与作品仍由原仓库提供。若有外站片源，请另行试播，自动检查只核对链接格式。\n\n[打开作品]('+reader+') · [公开书目]('+PUBLIC_URL+'catalog.json) · [更新或下架]('+PROJECT_URL+'/issues/new?template=listing.yml)':
    '星页书城 · '+reasons[code]+'\n\n'+
    (['form','address','manifest','assets','lite','changed','network'].includes(code)?
      '修正链接可编辑本帖正文。仅修正仓库内容时，可关闭后重新打开本帖复查。':'')+
    '[上架说明]('+PROJECT_URL+'/blob/main/docs/catalog.md) · [公开书目]('+PUBLIC_URL+'catalog.json)'
  if (!await unchanged(api,issue)) return 'ignored'
  const message=await api.reply(body)
  requireThat(positive(message.id)&&message.issue_url===site+pathOf(issue.number))
  if (reader&&await unchanged(api,issue)) requireThat((await api.close()).state==='closed')
  return reader?'listed':code
}

function output(values) {
  for (const [k,v] of Object.entries(values)) {
    requireThat(['status','checked','total','candidate','commit'].includes(k)&&/^[\w/+=-]+$/.test(String(v)))
    appendFileSync(process.env.GITHUB_OUTPUT,k+'='+v+'\n')
  }
  console.log('Starpage listing: '+values.status)
}
async function main() {
  const env=process.env
  const event=JSON.parse(readFileSync(env.GITHUB_EVENT_PATH,'utf8'))
  const step=process.argv[2]
  if (!trusted(env,event)) return output({status:'ignored'})
  const {issue}=event
  const read=listingReader(env.LISTING_TOKEN)
  if (step==='screen') return output(await screen(issue,readAutomatic(),read))
  const api=client(env.LISTING_TOKEN,issue.number)
  if (step==='register') {
    try {return output(await register(issue,env.CANDIDATE,env.EXPECTED_HEAD,api,read))}
    catch(e) {return output({status:reason(e)})}
  }
  requireThat(step==='receipt')
  const result=await acknowledge(issue,env.STATUS,api,{
    commit:env.REGISTERED_COMMIT,deploy:env.DEPLOY_RESULT,checked:Number(env.CHECKED),total:Number(env.TOTAL),
  })
  output({status:result})
  if (result==='publish') process.exitCode=1
}
if (import.meta.main) main().catch(()=>{
  console.error('星页书城未能完成本次处理。请核对上架状态和工作流权限。')
  process.exitCode=1
})
