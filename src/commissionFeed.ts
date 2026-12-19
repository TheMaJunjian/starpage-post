import { validIssue } from './attribution.ts'
import { api, parseCommission, parseResponse, type Commission } from './commissions.ts'

export type State='open'|'closed'
const maxBytes=5*1024*1024
const validPage=(page:number)=>Number.isInteger(page)&&page>=1&&page<=10000
const idCheck=(n:number)=>{if (!validIssue(n)) throw Error('请输入有效的委托编号。')}

// Only fixed GitHub API paths are fetched. An issue cannot select a host,
// forward credentials, load thumbnails or trigger a fetch of a deliverable.
async function read(path:string,signal?:AbortSignal) {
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
    return {data:JSON.parse(text+decoder.decode()) as unknown,link:response.headers.get('link')}
  } catch(e) {
    if (job.signal.aborted) throw Error('读取委托超时，请稍后重试。')
    if (e instanceof TypeError||e instanceof SyntaxError) throw Error('暂时无法连接 GitHub，请重试或查看原帖。')
    throw e
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort',abort)
  }
}
async function batch<T>(path:string,page:number,perPage:number,parse:(r:unknown)=>T|undefined,signal?:AbortSignal) {
  if (!validPage(page)) throw Error('页码无效。')
  const {data,link}=await read(path+'per_page='+perPage+'&page='+page,signal)
  if (!Array.isArray(data)) throw Error('GitHub 返回的列表格式不正确。')
  // Never follow URLs from a Link header. Rebuild the next same-origin request.
  const more=link?link.includes('rel="next"'):data.length===perPage
  const items:T[]=[]
  for (const raw of data) {
    const item=parse(raw)
    if (item) items.push(item)
  }
  return {items,page,...(more&&validPage(page+1)&&{next:page+1})}
}
export async function listCommissions(state:State,page=1,signal?:AbortSignal) {
  if (state!=='open'&&state!=='closed') throw Error('委托状态无效。')
  const chunk=await batch<Commission>('?state='+state+'&sort=created&direction=desc&',page,50,parseCommission,signal)
  return {...chunk,items:chunk.items.filter(item=>item.state===state)}
}
export async function getCommission(number:number,signal?:AbortSignal) {
  idCheck(number)
  const {data}=await read('/'+number,signal)
  const item=parseCommission(data)
  if (!item||item.number!==number) throw Error('此帖不符合创作委托格式，请核对原帖。')
  return item
}
export async function listReplies(number:number,page=1,signal?:AbortSignal) {
  idCheck(number)
  return batch('/'+number+'/comments?',page,100,parseResponse,signal)
}
