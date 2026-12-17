// This is the only writer. It runs from the default branch without an npm
// install. Nothing supplied by a reader can select the account or API endpoint.
import { readFileSync } from 'node:fs'
import { APPROVAL, INBOX_ID, LETTER, registrationFor, registrations, validLogin } from '../src/postman.ts'
import { PROJECT, PROJECT_URL, PUBLIC_URL } from '../src/sources.ts'
import { letterSource } from '../src/letter.ts'
import { readInbox, publicPostman } from './postman.mjs'
import { readPublicJSON } from './online-review.mjs'
import { isDeepStrictEqual } from 'node:util'

const api='https://api.github.com'
const inbox=api+'/repos/'+PROJECT
const owner=PROJECT.split('/')[0]
const ownerId=140671690
const labelUrl=inbox+'/labels/'+encodeURIComponent(APPROVAL)
const bot=account=>account?.id===41898282&&account.login==='github-actions[bot]'&&account.type==='Bot'
const positive=n=>Number.isSafeInteger(n)&&n>0
const requireThat=(ok)=>{if (!ok) throw new Error('postman check failed')}

export function githubClient(token,send=fetch) {
  requireThat(token)
  async function request(url,body) {
    const path=url.slice(inbox.length)
    requireThat(url===inbox||url.startsWith(inbox+'/'))
    requireThat(new URL(url).href===url)
    if (body) requireThat(path==='/labels'||/^\/issues\/[1-9]\d*\/comments$/.test(path))
    const response=await send(url,{
      method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(20000),
      headers:{'Accept':'application/vnd.github+json','Authorization':'Bearer '+token,
        ...(body&&{'Content-Type':'application/json'})},
      ...(body&&{body:JSON.stringify(body)}),
    })
    if (!body&&url===labelUrl&&response.status===404) return null
    requireThat(response.status===(body?201:200))
    return response.json()
  }
  return {
    get:url=>url===inbox||url.startsWith(inbox+'/')?request(url):readPublicJSON(url),
    post:(url,body)=>request(url,body),
  }
}

// A push touching the workflow provisions just this label. It never inspects
// or labels a reader's Issue. Existing label colors/descriptions are preserved.
export async function ensureLabel({get,post}) {
  const existing=await get(labelUrl)
  const label=existing??await post(inbox+'/labels',{
    name:APPROVAL,color:'276749',description:'星页邮差 · 所有者逐条审核读者来信后添加，触发一次作者提醒',
  })
  requireThat(label.name===APPROVAL&&positive(label.id))
  return existing?'label-ready':'label-created'
}

export function trustedContext(env,event) {
  return env.GITHUB_ACTIONS==='true'&&env.GITHUB_REPOSITORY===PROJECT&&env.GITHUB_REF==='refs/heads/main'&&
    env.GITHUB_REPOSITORY_ID===String(INBOX_ID)&&env.GITHUB_ACTOR_ID===String(ownerId)&&
    env.GITHUB_ACTOR===owner&&env.GITHUB_TRIGGERING_ACTOR===owner&&env.GITHUB_RUN_ATTEMPT==='1'&&
    /^[a-f0-9]{40}$/.test(env.GITHUB_SHA)&&event.repository?.id===INBOX_ID&&
    event.repository.full_name===PROJECT&&event.repository.owner?.id===ownerId&&event.repository.private===false&&
    event.sender?.type==='User'&&event.sender.id===ownerId&&event.sender.login===owner
}

const isLetter=(issue,label)=>positive(issue?.id)&&positive(issue.number)&&!issue.pull_request&&!issue.locked&&
  issue.repository_url===inbox&&issue.state==='open'&&issue.title?.startsWith(LETTER)&&
  typeof issue.body==='string'&&issue.user?.type==='User'&&positive(issue.user.id)&&
  issue.labels?.some(l=>l.id===label.id&&l.name===APPROVAL)
const receipt=id=>'<!-- starpage-post:author-mention:v1:'+id+' -->'

async function alreadySent(get,issue) {
  let count=0
  const seen=new Set()
  for (let page=1;page<=10;page++) {
    const list=await get(inbox+'/issues/'+issue.number+'/comments?per_page=100&page='+page)
    requireThat(Array.isArray(list)&&list.length<=100)
    for (const comment of list) {
      requireThat(positive(comment.id)&&!seen.has(comment.id)&&comment.issue_url===inbox+'/issues/'+issue.number)
      seen.add(comment.id)
      if (bot(comment.user)&&comment.body?.includes(receipt(issue.id))) return true
      count++
    }
    if (list.length<100) {
      requireThat(count===issue.comments)
      return false
    }
  }
  throw new Error('incomplete comments')
}

async function verifyAccount(route,get) {
  requireThat(validLogin(route.login))
  const account=await get(api+'/users/'+route.login)
  requireThat(account.id===route.userId&&account.login===route.login&&account.type==='User')
}

export async function verifyPublished(get=readPublicJSON,routes=registrations) {
  const catalog=await get(PUBLIC_URL+'catalog.json')
  requireThat(isDeepStrictEqual(await get(PUBLIC_URL+'postman.json'),publicPostman(catalog,routes)))
  for (const route of routes) {
    const repo=route.source.kind==='sample'?PROJECT:route.source.repo
    const data=await get(api+'/repos/'+repo)
    requireThat(data.id===route.repoId&&data.full_name===repo&&data.private===false&&!data.archived&&!data.disabled)
    await verifyAccount(route,get)
  }
  const label=await get(labelUrl)
  requireThat(label.name===APPROVAL&&positive(label.id))
  return routes.length
}

export async function processEvent(env,event,client,routes=registrations) {
  if (!trustedContext(env,event)) return 'ignored'
  if (env.GITHUB_EVENT_NAME==='push'&&event.ref===env.GITHUB_REF&&event.after===env.GITHUB_SHA) {
    return ensureLabel(client)
  }
  const {issue,label}=event
  if (env.GITHUB_EVENT_NAME!=='issues'||event.action!=='labeled'||label?.name!==APPROVAL||
      !positive(label.id)||!isLetter(issue,label)) return 'ignored'
  const hint=letterSource(issue.body,routes)
  const route=hint&&registrationFor(hint,routes)
  if (!route) return 'unregistered'
  const {get,post}=client
  if (await alreadySent(get,issue)) return 'already-sent'
  const {items}=await readInbox({issue:issue.number,get,routes,expected:issue})
  const candidate=items[0]
  if (candidate.status!=='manual') return 'held-'+candidate.status
  requireThat(candidate.login===route.login)
  await verifyAccount(route,get)
  // A new deployment, changed account, removed label, edited or moved
  // Issue invalidates the reviewed snapshot. A new approval is required.
  const ref=await get(inbox+'/git/ref/heads/main')
  requireThat(ref.object?.type==='commit'&&ref.object.sha===env.GITHUB_SHA)
  const url=inbox+'/issues/'+issue.number
  const latest=await get(url)
  requireThat(isLetter(latest,label)&&latest.id===issue.id&&latest.number===issue.number&&
    latest.user.id===issue.user.id&&latest.title===issue.title&&latest.body===issue.body&&
    latest.updated_at===issue.updated_at&&latest.comments===issue.comments)
  // No reader text, repository link, untrusted Markdown, or extra mention.
  const body=['📮 星页邮差','@'+route.login+'，你的作品收到了一条经审核的读者反馈。',
    candidate.topic+' · '+candidate.where,'请查看本帖的阅读链接和问题描述，可直接在这里回复读者。',
    receipt(issue.id)].join('\n\n')
  requireThat(body.split('@').length===2)
  const created=await post(url+'/comments',{body})
  requireThat(positive(created.id))
  const saved=await get(inbox+'/issues/comments/'+created.id)
  requireThat(saved.id===created.id&&saved.issue_url===url&&saved.body===body&&bot(saved.user))
  return PROJECT_URL+'/issues/'+issue.number+'#issuecomment-'+created.id
}

async function main() {
  if (process.argv.length===3&&process.argv[2]==='--check') {
    const count=await verifyPublished()
    console.log('正式站登记、仓库、接收账号和审核标签核对通过，已登记 '+count+' 部作品。未发帖。')
    return
  }
  const env=process.env
  requireThat(process.argv.length===2&&env.GITHUB_ACTIONS==='true')
  const event=JSON.parse(readFileSync(env.GITHUB_EVENT_PATH,'utf8'))
  const result=await processEvent(env,event,githubClient(env.POSTMAN_TOKEN))
  console.log('星页邮差 · '+result)
  if (result.startsWith('held-')||result==='unregistered') {
    console.log('未通知作者。请复核登记、来信位置、隐私和重复记录。')
  }
}
if (import.meta.main) main().catch(()=>{
  // Do not echo request errors, secrets, submitted text or external JSON.
  console.error('星页邮差未能完成核验。请检查正式站、账号、来信和已有机器人评论。恢复前不要重复投递。')
  process.exitCode=1
})
