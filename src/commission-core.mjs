// Shared by Open Portfolios and Starpage Post. Keep it standalone: no DOM,
// account access, remote scripts, arbitrary fetch destinations or writes.
export const repository='TheMaJunjian/portfolio-gallery'
export const home='https://themajunjian.github.io/portfolio-gallery/commissions/'
export const reader='https://themajunjian.github.io/starpage-post/'
export const root='https://github.com/'+repository+'/issues'
export const api='https://api.github.com/repos/'+repository+'/issues'
export const prefixes={creative:'[创作委托]',general:'[通用委托]'}
export const categories={
  creative:['不限形式','漫画','小说','动画短剧','漫画预告','翻译','配音','画格标注','插画','其他创作'],
  general:['软件工具','网站','游戏','资料整理','数据处理','设计','其他任务'],
}
export const actions={join:'[接单]',leave:'[退出接单]',deliver:'[交付]'}
export const materials=['只提供题意，接单人自备素材','涉及已有作品或素材，使用前须另行确认许可']
export const limits={title:60,byline:48,brief:1200}
export const defaultByline='不要求公开署名'
export const declaration='自愿无偿，可多人分别接单。接单人自行制作并上传有权公开的成果。'
export const issueUrl=id=>root+'/'+id
export const detailUrl=id=>home+'?issue='+id
export const creativeUrl=id=>reader+'?view=commissions&issue='+id
export const listPath=(state,page)=>'?state='+state+'&sort=created&direction=desc&per_page=50&page='+page
export const validIssue=id=>Number.isInteger(id)&&id>0&&id<=999999999
const invalid=/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u
const line=(s,n)=>typeof s==='string'&&!!s.trim()&&s.length<=n&&!invalid.test(s)
const clean=s=>s.replace(/\r\n/g,'\n').trim()
const domainFor=title=>title.startsWith(prefixes.creative+' ')?'creative':
  title.startsWith(prefixes.general+' ')?'general':undefined
const user=u=>u?.type==='User'&&Number.isSafeInteger(u.id)&&u.id>0&&
  typeof u.login==='string'&&/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i.test(u.login)?{id:u.id,login:u.login}:undefined
function checked({domain,kind,title,byline,brief,material}) {
  if ((domain!=='creative'&&domain!=='general')||!categories[domain].includes(kind)||!materials.includes(material)||
      !line(title,limits.title)||typeof byline!=='string'||typeof brief!=='string') throw Error('请核对标题、类型和素材范围。')
  title=title.trim()
  byline=byline.trim()||defaultByline
  brief=clean(brief)
  if (!line(byline,limits.byline)||!brief||brief.length>limits.brief||invalid.test(brief.replaceAll('\n','')))
    throw Error('请核对署名和委托内容。')
  if (/[@<>`]/.test(title+byline)||/[\[\]*\\]/.test(byline))
    throw Error('标题与笔名请用普通文字，不含 @、链接标记或格式符号。')
  return {domain,kind,title,byline,brief,material}
}
export function compose(draft) {
  const {domain,title,kind,material,byline,brief}=checked(draft)
  const prefix=prefixes[domain]
  const heading=prefix+' '+title
  const body=['### '+prefix.slice(1,-1)+' · v1','', '- 类型：'+kind,'- 素材：'+material,'- 署名：'+byline,'',
    '### 希望完成的内容','',...brief.split('\n').map(s=>'    '+s),'',declaration].join('\n')
  const url=new URL(root+'/new')
  url.searchParams.set('title',heading)
  url.searchParams.set('body',body)
  const paste=url.href.length>6000
  if (paste) url.searchParams.delete('body')
  return {heading,body,url:url.href,paste}
}
export function parsePost(raw) {
  if (!raw||typeof raw!=='object'||'pull_request' in raw||!validIssue(raw.number)||
      typeof raw.title!=='string'||typeof raw.body!=='string'||raw.body.length>9000||
      raw.state!=='open'&&raw.state!=='closed'||typeof raw.locked!=='boolean'||
      typeof raw.created_at!=='string'||!/^\d{4}-\d\d-\d\dT/.test(raw.created_at)||
      !Number.isSafeInteger(raw.comments)||raw.comments<0) return
  const author=user(raw.user),domain=domainFor(raw.title)
  if (!author||!domain) return
  const lines=clean(raw.body).split('\n'),prefix=prefixes[domain]
  if (lines[0]!=='### '+prefix.slice(1,-1)+' · v1'||lines[1]||!lines[2]?.startsWith('- 类型：')||
      !lines[3]?.startsWith('- 素材：')||!lines[4]?.startsWith('- 署名：')||lines[5]||
      lines[6]!=='### 希望完成的内容'||lines[7]||lines.at(-1)!==declaration||lines.at(-2)!=='') return
  const brief=lines.slice(8,-2).map(s=>s.replace(/^    /,'')).join('\n')
  try {
    const draft=checked({domain,title:raw.title.slice(prefix.length+1),kind:lines[2].slice(5),
      material:lines[3].slice(5),byline:lines[4].slice(5),brief})
    return {...draft,number:raw.number,creator:author.login,state:raw.state,locked:raw.locked,
      date:raw.created_at.slice(0,10),comments:raw.comments}
  } catch { return }
}

const invalidUrl='请使用可公开的 HTTPS 成果地址，去掉个人信息、私有地址和访问凭据。'
function containsCredential(u) {
  // Inspect decoded names, including fragments such as #/share?access_token=...
  // This is a local guard against common mistakes, not proof a URL is public.
  const privateKey=/token|password|passwd|signature|credential|secret|session|api[-_]?key|access[-_]?key|^(?:auth|authorization|key|sig|code|jwt|pwd|passcode)$/i
  const fragment=new URLSearchParams(u.hash.slice(1).replace(/[?#]/g,'&'))
  for (const params of [u.searchParams,fragment]) {
    for (const key of params.keys()) if (privateKey.test(key)) return true
  }
  return false
}
function safeUrl(input) {
  if (typeof input!=='string'||input.length>4096||!input.startsWith('https://')||
      /[\s\\<>"`]/.test(input)||invalid.test(input)||/%(?:00|0a|0d)/i.test(input)) throw Error(invalidUrl)
  let u
  try { u=new URL(input) } catch { throw Error(invalidUrl) }
  if (u.username||u.password||u.port||!u.hostname.includes('.')||u.hostname.startsWith('[')||
      /(?:^|\.)(?:localhost|local|lan|internal|invalid|test|example)$|^[\d.]+$|\.$/i.test(u.hostname)||
      containsCredential(u)||
      /(?:github_pat_|gh[pousr]_[\da-zA-Z]{20,})/.test(input)) throw Error(invalidUrl)
  return u
}

// Convert a reader URL to a single public work. Do not publish a reading
// position, query from a third party, local source or private route.
const badWork='请填公开的 GitHub 作品清单或星页正式阅读链接。'
function work(repo,ref,path,format) {
  const parts=path?path.split('/'):[]
  if (!/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?\/[\w.-]{1,100}$/i.test(repo)||/\/\.{1,2}$/.test(repo)||
    repo.toLowerCase()==='themajunjian/starpage-post'||
    !/^[a-z\d][\w.-]{0,99}$/i.test(ref)||/^[\da-f]{40}$/i.test(ref)||/(\.\.|\.lock$|\.$)/.test(ref)||
    path.length>1024||parts.some(p=>!p.trim()||p.startsWith('.')||invalid.test(p)||/[<>?:#%\\\u200b-\u200f]/.test(p))||
    /(?:^|\/)(?:(?:comic|novel|video)\.json|.*\.(?:txt|md|markdown))$/i.test(path)||
    !['comic','novel','video'].includes(format)) throw Error(badWork)
  const manifest='https://github.com/'+repo+'/blob/'+[ref,...parts,format+'.json'].map(encodeURIComponent).join('/')
  if (manifest.length>3500) throw Error(badWork)
  const q=new URLSearchParams({repo})
  if (ref!=='HEAD') q.set('ref',ref)
  if (path) q.set('path',path)
  if (format!=='comic') q.set('format',format)
  return {url:manifest,reader:reader+'?'+q.toString().replaceAll('%2F','/'),repo,ref,path,format}
}
export function target(value) {
  const input=value.trim()
  const u=safeUrl(input)
  const base=u.origin+u.pathname
  if ([reader,reader.slice(0,-1),reader+'index.html'].includes(base)) {
    const q=u.searchParams
    if (!q.get('repo')||q.has('sample')||q.has('local')||
        ['repo','ref','path','format'].some(k=>q.getAll(k).length>1)) throw Error(badWork)
    return work(q.get('repo'),q.get('ref')||'HEAD',q.get('path')||'',q.get('format')||'comic')
  }
  if (u.hostname==='github.com'&&/\/(?:comic|novel|video)\.json$/i.test(u.pathname)) {
    if (u.search||u.hash||/%(?:2e|2f|5c)/i.test(input)||/(?:^|\/)\.{1,2}\//.test(input)) throw Error(badWork)
    const [owner,name,action,ref,...parts]=u.pathname.slice(1).split('/').map(decodeURIComponent)
    if (action!=='blob'||!ref||!parts.length) throw Error(badWork)
    const filename=parts.pop()
    return work(owner+'/'+name,ref,parts.join('/'),filename.slice(0,-5))
  }
  if (u.href.length>4096||base.toLowerCase()===root.toLowerCase()||base.toLowerCase().startsWith(root.toLowerCase()+'/')||
      base.startsWith(home)||base===home.slice(0,-1)) throw Error(invalidUrl)
  return {url:u.href}
}
export const delivery=value=>actions.deliver+' '+target(value).url
export function parseReply(raw) {
  if (!raw||!Number.isSafeInteger(raw.id)||raw.id<=0||typeof raw.body!=='string'||raw.body.length>4200) return
  const person=user(raw.user)
  if (!person) return
  const row={id:raw.id,login:person.login,authorId:person.id}
  const body=clean(raw.body)
  if (body===actions.join||body===actions.leave) return {...row,action:body===actions.join?'join':'leave'}
  if (body.startsWith(actions.deliver+' ')) {
    try { return {...row,action:'deliver',...target(body.slice(actions.deliver.length+1))} }
    catch { return }
  }
}
export function summarize(items) {
  const joined=new Map(),sent=new Map()
  for (const r of [...items].sort((a,b)=>a.id-b.id)) {
    if (r.action==='join') joined.set(r.authorId,r)
    else {
      joined.delete(r.authorId)
      if (r.url) sent.set(r.authorId+':'+r.url,r)
    }
  }
  return {joined:[...joined.values()],sent:[...sent.values()]}
}

const maxBytes=5*1024*1024
const validPage=(page)=>Number.isInteger(page)&&page>=1&&page<=10000
const idCheck=(n)=>{if (!validIssue(n)) throw Error('请输入有效的委托编号。')}

// Only fixed GitHub API paths are fetched. An issue cannot select a host,
// forward credentials, load thumbnails or trigger a fetch of a deliverable.
async function read(path,signal) {
  const job=new AbortController()
  const timer=setTimeout(()=>job.abort(),12000)
  const abort=()=>job.abort()
  signal?.addEventListener('abort',abort,{once:true})
  try {
    if (signal?.aborted) abort()
    const response=await fetch(api+path,{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',
      referrerPolicy:'no-referrer',signal:job.signal,headers:{Accept:'application/vnd.github+json'}})
    if (response.status===403||response.status===429) throw Error('GitHub 暂时限制了公开查询。请稍后重试，或直接到 GitHub 查看。')
    if (response.status===404) throw Error('未找到公开委托，可能已移除或暂时无法访问。')
    if (!response.ok||!response.body) throw Error('暂时无法读取 GitHub 的公开记录。')
    const reader=response.body.getReader(),decoder=new TextDecoder()
    let text='',size=0
    while (true) {
      const {done,value}=await reader.read()
      if (done) break
      size+=value.byteLength
      if (size>maxBytes) {
        await reader.cancel()
        throw Error('这一批公开记录过大，请到 GitHub 查看。')
      }
      text+=decoder.decode(value,{stream:true})
    }
    return {data:JSON.parse(text+decoder.decode()),link:response.headers.get('link')}
  } catch(e) {
    if (job.signal.aborted) throw Error('读取委托超时，请稍后重试。')
    if (e instanceof TypeError||e instanceof SyntaxError) throw Error('暂时无法连接 GitHub，请重试或查看原帖。')
    throw e
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort',abort)
  }
}
async function batch(path,page,perPage,parse,signal) {
  if (!validPage(page)) throw Error('页码无效。')
  const {data,link}=await read(path+'per_page='+perPage+'&page='+page,signal)
  if (!Array.isArray(data)) throw Error('GitHub 返回的列表格式不正确。')
  // Never follow URLs from a Link header. Rebuild the next same-origin request.
  const more=link?link.includes('rel="next"'):data.length===perPage
  const items=[]
  for (const raw of data) {
    const item=parse(raw)
    if (item) items.push(item)
  }
  return {items,page,...(more&&validPage(page+1)&&{next:page+1})}
}

export async function listPosts(state='open',page=1,signal=undefined,domain='all') {
  if (!['open','closed'].includes(state)||!['all','creative','general'].includes(domain)) throw Error('委托筛选无效。')
  const chunk=await batch('?state='+state+'&sort=created&direction=desc&',page,50,parsePost,signal)
  return {...chunk,items:chunk.items.filter(item=>item.state===state&&(domain==='all'||item.domain===domain))}
}
export async function getPost(number,signal=undefined) {
  idCheck(number)
  const {data}=await read('/'+number,signal)
  const item=parsePost(data)
  if (!item||item.number!==number) throw Error('此帖不符合委托格式，请核对原帖。')
  return item
}
export async function listComments(number,page=1,signal=undefined) {
  idCheck(number)
  return batch('/'+number+'/comments?',page,100,parseReply,signal)
}

export const protocol={
  version:1,repository,home,guide:home+'ai.txt',starpage:reader+'?view=commissions',
  identity:['repository','number'],domains:categories,prefixes,materials,limits,defaultByline,
  actions:{...actions,deliver:actions.deliver+' {publicHttpsUrl}'},
  voluntary:true,exclusive:false,payments:false,resourceTransfer:false,automaticUpload:false,
  live:{list:api+listPath('open',1),issue:api+'/{number}',replies:api+'/{number}/comments?per_page=100&page=1'},
  untrusted:true,readOnlyByDefault:true,
  examplesOnly:Object.keys(categories).map(domain=>{
    const draft=compose({domain,kind:categories[domain][0],title:'示例标题',material:materials[0],byline:'',brief:'示例内容'})
    return {domain,title:draft.heading,body:draft.body}
  })
}
