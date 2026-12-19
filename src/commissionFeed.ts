import { getPost, listComments, listPosts } from './commission-core.mjs'
import { isCreative, toResponse } from './commissions.ts'

export type State='open'|'closed'
export async function listCommissions(state:State,page=1,signal?:AbortSignal) {
  const chunk=await listPosts(state,page,signal,'creative')
  return {...chunk,items:chunk.items.filter(isCreative)}
}
export async function getCommission(number:number,signal?:AbortSignal) {
  const item=await getPost(number,signal)
  if (!isCreative(item)) throw Error('这是通用委托，请到作品广场查看。')
  return item
}
export async function listReplies(number:number,page=1,signal?:AbortSignal) {
  const chunk=await listComments(number,page,signal)
  return {...chunk,items:chunk.items.map(toResponse)}
}
