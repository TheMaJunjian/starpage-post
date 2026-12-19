// Read-only triage. No token, no issue events, and no API for approving or sending.
import { readFileSync } from 'node:fs'
import { isDeepStrictEqual, parseArgs } from 'node:util'
import { feedbackDraft } from '../src/feedback.ts'
import { inspectLetter, letterSource } from '../src/letter.ts'
import { parseManifest, sourceKey } from '../src/model.ts'
import { APPROVAL, DRAGON, INBOX_ID, LETTER, inboxUrl, parseRegistrations, registrationFor, registrations, validLogin } from '../src/postman.ts'
import { PROJECT, PROJECT_URL, PUBLIC_URL, parseRepo, rawUrl, repoSource, sourceFromQuery } from '../src/sources.ts'
import { readPublicJSON } from './online-review.mjs'

const dragon=repoSource(DRAGON,'main')
const sample=id=>({kind:'sample',id})
const book=(source,data)=>({source,comic:parseManifest(data,{reading:true})})
const index=books=>new Map(books.map(b=>[sourceKey(b.source),b]))
const api=repo=>'https://api.github.com/repos/'+repo
class TriageError extends Error {}
const check=(ok,reason)=>{if (!ok) throw new TriageError(reason)}
const reasons={
  manual:'待逐条审核', duplicate:'发现相同来信，请查重', sensitive:'检查隐私或外链', invalid:'格式、来源或位置不符',
}

// Publish only the information authors need to confirm enrollment.
export function publicPostman(catalog,routes=registrations) {
  const works=routes.map(({source,format,login})=>{
    const key=sourceKey(source)
    if (source.kind==='github') {
      const listing=catalog.works.find(w=>w.key===key)
      check(catalog.version===1&&listing&&!listing.novel&&!listing.video&&isDeepStrictEqual(listing.source,source)&&
        format===(listing.preview?'preview':'comic'),'收件登记与书城不符。下架作品时请移除对应登记。')
    }
    return {key,source,format,login}
  })
  return {version:1,works}
}

// Operator-only helper for a previously verified request. Never infer consent,
// create a registration, or follow a URL copied from a public Issue.
export async function prepareRegistration(address,login,catalog,get=readPublicJSON) {
  check(validLogin(login),'请提供经本人确认的个人用户名，不加 @。')
  const hint=address.startsWith(PUBLIC_URL+'?')?sourceFromQuery(new URL(address).searchParams):parseRepo(address)
  const work=hint&&catalog.works.find(w=>w.key===sourceKey(hint))
  check(work&&!work.novel&&!work.video&&work.source.kind==='github','请按本地已核对的书目提供准确的漫画或预告地址，含分支和目录。')
  const {source}=work
  const repo=await get(api(source.repo))
  check(repo.full_name===source.repo&&repo.private===false&&!repo.disabled&&!repo.archived,'请核对作品仓库的名称与公开状态。')
  const {comic}=book(source,await get(rawUrl(source,'comic.json')))
  check(comic.title===work.title&&!!comic.trailer===!!work.preview,'请核对公开作品与书城记录。')
  check(comic.feedback===undefined,'作品已明确选择其他反馈渠道或已关闭，保留原设置。')
  const user=await get('https://api.github.com/users/'+login)
  check(user.type==='User'&&user.login===login,'请核对接收账号的类型、拼写和大小写。')
  const entry={source,format:work.preview?'preview':'comic',repoId:repo.id,login,userId:user.id}
  return parseRegistrations({version:1,works:[entry]})[0]
}

// Only the trusted registry selects a recipient, never incoming text.
const keyOf=body=>body.replace(/\s+/gu,'')
function remember(history,entry) {
  const key=keyOf(entry.body)
  if (!key) return
  if (!history.has(key)) history.set(key,[])
  history.get(key).push(entry)
}
function classify(books,entry,history,routes=registrations) {
  const {body,number,title}=entry
  const source=letterSource(body,routes)
  const work=source&&books.get(sourceKey(source))
  const result=work&&inspectLetter(work,body,routes)
  if (!result || result.subject!==title) return {number,status:'invalid'}
  if (result.sensitive) return {number,status:'sensitive'}
  const matches=(history.get(keyOf(body))??[]).filter(i=>i!==entry)
    .map(({repo,number,state})=>({repo,number,state}))
  if (matches.length) return {number,status:'duplicate',matches}
  return {number,status:'manual',recipient:result.recipient,where:result.where,topic:result.topic,
    login:registrationFor(source,routes).login}
}

async function readIssues(repo,get) {
  const records=[]
  const seen=new Set()
  // Fetch both open and closed Issues. Rebuild page URLs on our own host.
  for (let page=1;page<=10;page++) {
    const batch=await get(api(repo)+'/issues?state=all&per_page=100&page='+page)
    check(Array.isArray(batch)&&batch.length<=100,'无法核对 Issue 列表。')
    for (const item of batch) {
      const {number,title,body,state,repository_url}=item
      check(Number.isSafeInteger(number)&&number>0&&!seen.has(number)&&repository_url===api(repo)&&
        ['open','closed'].includes(state)&&typeof title==='string'&&(body===null||typeof body==='string'),
        'Issue 数据有变动或不完整，请重新核对。')
      seen.add(number)
      if (!item.pull_request) records.push({repo,number,title,body:body??'',state,
        labeled:item.labels?.some(l=>l.name===APPROVAL)??false})
    }
    if (batch.length<100) return records
  }
  throw new TriageError('超过单次查重上限，请人工核对完整历史。')
}

export async function readInbox({issue,get=readPublicJSON,routes=registrations,expected}={}) {
  if (issue!==undefined) check(Number.isSafeInteger(issue)&&issue>0,'请填写一个有效的星页 Issue 编号。')
  const verifyRepo=async(repo,id)=>{
    const data=await get(api(repo))
    check(data.id===id&&data.full_name===repo&&data.private===false&&(repo!==PROJECT||data.has_issues===true)&&
      data.archived===false&&data.disabled===false,'仓库身份、公开状态或 Issues 设置不符，暂停分拣。')
    return data
  }
  await verifyRepo(PROJECT,INBOX_ID)
  const catalog=await get(PUBLIC_URL+'catalog.json')
  check(isDeepStrictEqual(await get(PUBLIC_URL+'postman.json'),publicPostman(catalog,routes)),
    '正式站与当前收件登记不一致，暂停分拣。')
  const letters=await readIssues(PROJECT,get)
  const pending=letters.filter(i=>i.state==='open'&&i.title.startsWith(LETTER)&&(!issue||i.number===issue))
  if (issue) check(pending.length===1,'此编号不是星页待审核的公开来信。')
  if (expected) check(expected.number===issue&&pending[0]?.body===expected.body&&pending[0]?.title===expected.title,
    '来信已变化，请重新审核。')
  const all=[...letters]
  const books=new Map(),repos=new Map()
  for (const entry of pending) {
    const hint=letterSource(entry.body,routes)
    if (!hint||books.has(sourceKey(hint))) continue
    const route=registrationFor(hint,routes)
    const source=hint.kind==='sample'?hint:route.source
    if (source.kind==='github'&&!repos.has(source.repo)) {
      const repo=await verifyRepo(source.repo,route.repoId)
      repos.set(source.repo,repo)
      // The two original repositories also have a history of manual transfers.
      // For other publishers no author Issue endpoint or write permission is needed.
      if (source.repo===DRAGON&&repo.has_issues) all.push(...await readIssues(DRAGON,get))
    }
    const url=source.kind==='sample'?PUBLIC_URL+'samples/'+source.id+'/comic.json':rawUrl(source,'comic.json')
    const work=book(source,await get(url))
    if (source.kind==='github') {
      const listing=catalog.works.find(w=>w.key===sourceKey(source))
      check(work.comic.title===listing.title,'作品名称与书城不符，请核对是否换书。')
    }
    books.set(sourceKey(source),work)
  }
  const history=new Map()
  for (const entry of all) remember(history,entry)
  return {mode:'inbox',inboxUrl,checked:all.length,items:pending.map(i=>({...classify(books,i,history,routes),labeled:i.labeled}))}
}

// A local fixture of the managed form's single-entry response. Only the
// serial number and one pasted letter are consumed. No form account is used.
export function rehearseForms(books,responses,routes=registrations) {
  const seen=new Set()
  const history=new Map()
  const works=index(books)
  return responses.map(({entry})=>{
    const {serial_number:number,field_1:body}=entry
    check(Number.isSafeInteger(number)&&number>0&&!seen.has(number)&&typeof body==='string','模拟表单数据无效。')
    seen.add(number)
    const letter={number,body,title:body.split(/\r?\n/,1)[0]}
    const item=classify(works,letter,history,routes)
    remember(history,letter)
    return item
  })
}

export function demo() {
  const ferry=book(sample('ferry'),JSON.parse(readFileSync(new URL('../public/samples/ferry/comic.json',import.meta.url))))
  const comic=book(dragon,{version:1,title:'我与白龙娘的深夜对话',chapters:[{title:'第 1 卷',pages:['demo.webp']}]})
  // Offline fixtures must keep working even after a publisher opts out.
  const fixtures=[ferry,comic].map(({source},i)=>({source,format:'comic',login:'demo-author-'+(i+1)}))
  const letter=(work,message,pos={chapter:0,page:0,focus:'page'})=>feedbackDraft({
    book:work,pos,edition:{language:'',images:false},topic:'文字错漏',message,detail:'',lite:false,
  },fixtures).body
  const one=letter(ferry,'模拟问题，核对第二格。',{chapter:0,page:0,focus:'spotlight',cue:'hesitate'})
  const two=letter(comic,'模拟问题，核对第一页。')
  const responses=[one,two,two,two.replace('page=1','page=88'),letter(comic,'示例地址 reader@example.org')]
    .map((field_1,i)=>({entry:{serial_number:i+1,field_1}}))
  const items=rehearseForms([ferry,comic],responses,fixtures)
  check(items.map(i=>i.status).join(',')==='manual,manual,duplicate,invalid,sensitive'&&
    items[0].recipient===PROJECT&&items[1].recipient===DRAGON,'星页邮差演练结果异常。')
  return {mode:'demo',checked:responses.length,items}
}

async function main() {
  const flag={type:'boolean'}
  const value={type:'string'}
  const {values:args}=parseArgs({options:{demo:flag,inbox:flag,json:flag,issue:value,prepare:value,login:value}})
  if (args.prepare!==undefined||args.login!==undefined) {
    check(args.prepare&&args.login&&!args.demo&&!args.inbox&&args.issue===undefined,'请单独使用 --prepare 作品地址 --login 用户名。')
    const {buildCatalog}=await import('./catalog.mjs')
    const entry=await prepareRegistration(args.prepare,args.login,buildCatalog())
    return console.log(JSON.stringify(entry,null,2))
  }
  check(!args.demo||(!args.inbox&&args.issue===undefined),'演练和公开分拣不可同时运行。')
  if (args.issue!==undefined) check(/^[1-9]\d*$/.test(args.issue),'请填写一个星页 Issue 编号。')
  const result=args.inbox||args.issue!==undefined?await readInbox({issue:args.issue?Number(args.issue):undefined}):demo()
  if (args.json) return console.log(JSON.stringify(result,null,2))
  console.log(result.mode==='demo'?'星页邮差 · 本机模拟收件，未联网':'星页公开收件箱 '+result.inboxUrl)
  for (const item of result.items) {
    const where=result.mode==='demo'?'模拟信 '+item.number:PROJECT_URL+'/issues/'+item.number
    const matches=item.matches?.map(i=>(i.repo??'模拟信')+'#'+i.number+(i.state==='closed'?'（已关闭）':''))
    const status=item.labeled&&item.status==='manual'?'已加审核标签，请核对机器人回执':reasons[item.status]
    console.log([where,status,item.recipient,item.login&&'@'+item.login,item.where,matches?.join('、')].filter(Boolean).join(' · '))
  }
  if (!result.items.length) console.log('没有待审核的星页来信。')
  console.log('仅检查，未发帖。逐条审核后，由星页仓库所有者在原帖添加「审核通过」标签才会触发提醒。')
}

if (import.meta.main) main().catch(e=>{
  // Parsing errors can contain a fragment of remote data or a command argument.
  const reason=e instanceof TriageError?e.message:e.code?.startsWith('ERR_PARSE_ARGS')?
    '请使用 --demo、--inbox 或 --issue 编号。':'请检查网络、GitHub 请求额度和公开清单。'
  console.error('分拣未完成。'+reason)
  process.exitCode=1
})
