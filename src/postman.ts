import config from '../catalog/postman.json' with {type:'json'}
import { isObject, sourceKey, type Book, type RepoSource, type SampleSource, type Source } from './model.ts'
import { PROJECT, PROJECT_URL, repoSource } from './sources.ts'

// Explicit opt-in is per work. Catalog listings and maintenance subscriptions
// never grant permission to collect or forward reader feedback.
export const DRAGON = 'TheMaJunjian/astra-after-hours-comic'
export const INBOX_ID = 1497298956
export const APPROVAL = '审核通过'
export const LETTER = '【星页来信】'
export const inboxUrl = PROJECT_URL+'/issues?q='+encodeURIComponent('is:issue is:open in:title "星页来信"')

export type Registration = {
  source:RepoSource|SampleSource; format:'comic'|'preview'; repoId:number; login:string; userId:number
}
export const validLogin=(value:unknown):value is string=>typeof value==='string' &&
  /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(value) && !value.includes('--')
const positive=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0
const only=(o:Record<string,unknown>,keys:string[])=>Object.keys(o).every(k=>keys.includes(k))

// The same repository may contain multiple authors. Bind exactly one verified
// personal account to a particular published branch, directory and format.
export function parseRegistrations(data:unknown):Registration[] {
  if (!isObject(data)||!only(data,['version','works'])||data.version!==1||!Array.isArray(data.works)) {
    throw new Error('需要版本 1 的星页邮差登记表。')
  }
  const keys=new Set<string>()
  const identities=new Map<string,string>()
  function bind(name:string,id:number,type:string) {
    const byName=type+':'+name.toLowerCase(), byId=type+'#'+id
    if ((identities.has(byName)&&identities.get(byName)!==byId)||(identities.has(byId)&&identities.get(byId)!==byName)) {
      throw new Error('星页邮差登记的名称与 GitHub 编号不一致。')
    }
    identities.set(byName,byId)
    identities.set(byId,byName)
  }
  bind(PROJECT,INBOX_ID,'repo')
  return data.works.map((item,i):Registration=>{
    const invalid=new Error('星页邮差第 '+(i+1)+' 条登记无效，请检查作品、账号与 GitHub 编号。')
    if (!isObject(item)||!only(item,['source','format','repoId','login','userId'])) throw invalid
    const {source:s,format,repoId,login,userId}=item
    if (!isObject(s)||(format!=='comic'&&format!=='preview')||!validLogin(login)||!positive(repoId)||!positive(userId)) throw invalid
    let source:Registration['source']
    if (s.kind==='sample'&&s.id==='ferry'&&only(s,['kind','id'])&&format==='comic'&&repoId===INBOX_ID) {
      source={kind:'sample',id:'ferry'}
    } else if (s.kind==='github'&&only(s,['kind','repo','ref','path'])&&typeof s.repo==='string'&&
        typeof s.ref==='string'&&typeof s.path==='string') {
      source=repoSource(s.repo,s.ref,s.path)
      if (source.video||source.novel||source.file||source.ref!==s.ref||source.path!==s.path||repoId===INBOX_ID) throw invalid
      bind(source.repo,repoId,'repo')
    } else throw invalid
    bind(login,userId,'user')
    const key=sourceKey(source)
    if (keys.has(key)) throw new Error('同一作品重复登记星页邮差。')
    keys.add(key)
    return {source,format,repoId,login,userId}
  })
}

export const registrations=parseRegistrations(config)
export function registrationFor(source:Source,routes=registrations) {
  if (source.kind==='local'||(source.kind==='github'&&(source.video||source.novel||source.file))) return
  // Both approved teaching layouts are editions of the same work.
  const key=source.kind==='sample'&&source.id==='ferry-pages'?'sample/ferry':sourceKey(source)
  return routes.find(r=>sourceKey(r.source)===key)
}

export function letterRecipient(book:Book,topic:string,proof=false,routes=registrations) {
  if (proof || book.inferred || book.comic.feedback!==undefined || topic==='阅读器故障') return
  const route=registrationFor(book.source,routes)
  if (!route||route.format!==(book.comic.trailer?'preview':'comic')) return
  return route.source.kind==='sample'?PROJECT:route.source.repo
}

// Shared by local previews, offline rehearsals and read-only triage.
// Passing this preliminary warning never replaces human review.
export function mayExposeDetails(text:string) {
  const normalized=text.normalize('NFKC').replace(/\p{Cf}/gu,'')
  return /(?:https?:|www\.|@|(?:\d[\s-]*){11}|github_pat_|gh[pousr]_|BEGIN [\w ]*PRIVATE KEY)/i.test(normalized)
}
