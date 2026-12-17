// Read-only triage. No token, no issue events, and no API for approving or sending.
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { feedbackDraft } from '../src/feedback.ts'
import { inspectLetter, letterSource } from '../src/letter.ts'
import { parseManifest, sourceKey } from '../src/model.ts'
import { DRAGON, INBOX_ID, LETTER, inboxUrl, pilotRepo } from '../src/postman.ts'
import { PROJECT, PROJECT_URL, PUBLIC_URL, rawUrl, repoSource } from '../src/sources.ts'
import { readPublicJSON } from './online-review.mjs'

const repos=new Map([[PROJECT,INBOX_ID],[DRAGON,1497803304]])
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

// All destinations come from the fixed pilot list, never from Issue titles,
// form senders, comments, labels, links, or repository-provided metadata.
const keyOf=body=>body.replace(/\s+/gu,'')
function remember(history,entry) {
  const key=keyOf(entry.body)
  if (!key) return
  if (!history.has(key)) history.set(key,[])
  history.get(key).push(entry)
}
function classify(books,entry,history) {
  const {body,number,title}=entry
  const source=letterSource(body)
  const work=source&&books.get(sourceKey(source))
  const result=work&&inspectLetter(work,body)
  if (!result || result.subject!==title) return {number,status:'invalid'}
  if (result.sensitive) return {number,status:'sensitive'}
  const matches=(history.get(keyOf(body))??[]).filter(i=>i!==entry)
    .map(({repo,number,state})=>({repo,number,state}))
  if (matches.length) return {number,status:'duplicate',matches}
  return {number,status:'manual',recipient:result.recipient,where:result.where}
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
      if (!item.pull_request) records.push({repo,number,title,body:body??'',state})
    }
    if (batch.length<100) return records
  }
  throw new TriageError('超过单次查重上限，请人工核对完整历史。')
}

export async function readInbox({issue,get=readPublicJSON}={}) {
  if (issue!==undefined) check(Number.isSafeInteger(issue)&&issue>0,'请填写一个有效的星页 Issue 编号。')
  for (const [repo,id] of repos) {
    const data=await get(api(repo))
    check(data.id===id&&data.full_name===repo&&data.private===false&&data.has_issues===true&&
      data.archived===false&&data.disabled===false,'仓库身份、公开状态或 Issues 设置不符，暂停分拣。')
  }
  const catalog=await get(PUBLIC_URL+'catalog.json')
  check(catalog.version===1&&catalog.works.some(w=>w.key===sourceKey(dragon)&&pilotRepo(w.source)===DRAGON),
    '书城中未找到《白龙娘》的试点版本，暂停分拣。')
  const books=index(await Promise.all([sample('ferry'),sample('ferry-pages'),dragon].map(async source=>{
    const url=source.kind==='sample'?PUBLIC_URL+'samples/'+source.id+'/comic.json':rawUrl(source,'comic.json')
    return book(source,await get(url))
  })))
  const letters=await readIssues(PROJECT,get)
  const all=[...letters,...await readIssues(DRAGON,get)]
  const history=new Map()
  for (const entry of all) remember(history,entry)
  const pending=letters.filter(i=>i.state==='open'&&i.title.startsWith(LETTER)&&(!issue||i.number===issue))
  if (issue) check(pending.length===1,'此编号不是星页待审核的公开来信。')
  return {mode:'inbox',inboxUrl,checked:all.length,items:pending.map(i=>classify(books,i,history))}
}

// A local fixture of the managed form's single-entry response. Only the
// serial number and one pasted letter are consumed. No form account is used.
export function rehearseForms(books,responses) {
  const seen=new Set()
  const history=new Map()
  const works=index(books)
  return responses.map(({entry})=>{
    const {serial_number:number,field_1:body}=entry
    check(Number.isSafeInteger(number)&&number>0&&!seen.has(number)&&typeof body==='string','模拟表单数据无效。')
    seen.add(number)
    const letter={number,body,title:body.split(/\r?\n/,1)[0]}
    const item=classify(works,letter,history)
    remember(history,letter)
    return item
  })
}

export function demo() {
  const ferry=book(sample('ferry'),JSON.parse(readFileSync(new URL('../public/samples/ferry/comic.json',import.meta.url))))
  const comic=book(dragon,{version:1,title:'我与白龙娘的深夜对话',chapters:[{title:'第 1 卷',pages:['demo.webp']}]})
  const letter=(work,message,pos={chapter:0,page:0,focus:'page'})=>feedbackDraft({
    book:work,pos,edition:{language:'',images:false},topic:'文字错漏',message,detail:'',lite:false,
  }).body
  const one=letter(ferry,'模拟问题，核对第二格。',{chapter:0,page:0,focus:'spotlight',cue:'hesitate'})
  const two=letter(comic,'模拟问题，核对第一页。')
  const responses=[one,two,two,two.replace('page=1','page=88'),letter(comic,'示例地址 reader@example.org')]
    .map((field_1,i)=>({entry:{serial_number:i+1,field_1}}))
  const items=rehearseForms([ferry,comic],responses)
  check(items.map(i=>i.status).join(',')==='manual,manual,duplicate,invalid,sensitive'&&
    items[0].recipient===PROJECT&&items[1].recipient===DRAGON,'星页邮差演练结果异常。')
  return {mode:'demo',checked:responses.length,items}
}

async function main() {
  const flag={type:'boolean'}
  const {values:args}=parseArgs({options:{demo:flag,inbox:flag,json:flag,issue:{type:'string'}}})
  check(!args.demo||(!args.inbox&&args.issue===undefined),'演练和公开分拣不可同时运行。')
  if (args.issue!==undefined) check(/^[1-9]\d*$/.test(args.issue),'请填写一个星页 Issue 编号。')
  const result=args.inbox||args.issue!==undefined?await readInbox({issue:args.issue?Number(args.issue):undefined}):demo()
  if (args.json) return console.log(JSON.stringify(result,null,2))
  console.log(result.mode==='demo'?'星页邮差 · 本机模拟收件，未联网':'星页公开收件箱 '+result.inboxUrl)
  for (const item of result.items) {
    const where=result.mode==='demo'?'模拟信 '+item.number:PROJECT_URL+'/issues/'+item.number
    const matches=item.matches?.map(i=>(i.repo??'模拟信')+'#'+i.number+(i.state==='closed'?'（已关闭）':''))
    console.log([where,reasons[item.status],item.recipient,item.where,matches?.join('、')].filter(Boolean).join(' · '))
  }
  if (!result.items.length) console.log('没有待审核的星页来信。')
  console.log('仅检查。未创建、移动或关闭任何 Issue。转交前须逐条审核原文、评论和当前去向。')
}

if (import.meta.main) main().catch(e=>{
  // Parsing errors can contain a fragment of remote data or a command argument.
  const reason=e instanceof TriageError?e.message:e.code?.startsWith('ERR_PARSE_ARGS')?
    '请使用 --demo、--inbox 或 --issue 编号。':'请检查网络、GitHub 请求额度和公开清单。'
  console.error('分拣未完成。'+reason)
  process.exitCode=1
})
