import { isObject } from './manifest.ts'

// Free-form job names let a contributor be credited for several kinds of work.
// A byline or GitHub username is never evidence of a contribution.
export type Credit={role:string;name:string;kind?:'person'|'ai'}
export type Attribution={credits?:Credit[];commission?:number}
export const validIssue=(n:unknown):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>0&&n<=999999999
export const commissionPath=(n:number)=>'?view=commissions&issue='+n
export function singleLine(value:unknown,max:number):value is string {
  return typeof value==='string'&&!!value.trim()&&value.length<=max&&
    !/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(value)
}

type Raw={commission?:unknown;credits?:unknown}
// Old manifests may have used an unrelated free-form "credits" key.
// Reading can safely omit unrecognized data. Publication stays strict.
export function readAttribution(input:Raw,reading=false):Attribution {
  if (reading) {
    try { return readAttribution(input) } catch { return {} }
  }
  const {credits,commission}=input
  const out:Attribution={}
  if (commission!==undefined) {
    if (!validIssue(commission)) throw Error('commission 应填写作品广场创作委托原帖的正整数编号，最多 9 位。')
    out.commission=commission
  }
  if (credits!==undefined) {
    if (!Array.isArray(credits)||credits.length<1||credits.length>32) throw Error('credits 应列出 1 至 32 项公开分工。')
    out.credits=credits.map((row,i)=>{
      if (!isObject(row)||Object.keys(row).some(k=>!['role','name','kind'].includes(k))||
          !singleLine(row.role,32)||!singleLine(row.name,100)||
          row.kind!==undefined&&row.kind!=='ai'&&row.kind!=='person')
        throw Error('credits['+i+'] 需要单行 role（分工，最多 32 字）和 name（公开署名，最多 100 字）。kind 可填 person 或 ai。')
      return {role:row.role.trim(),name:row.name.trim(),...(row.kind&&{kind:row.kind})}
    })
  }
  return out
}
export function creditText({credits,commission}:Attribution) {
  return [...(credits??[]).map(c=>[c.role,c.kind==='ai'?'AI':'',c.name].filter(Boolean).join(' ')),
    ...(commission?['委托 #'+commission]:[])].join(' · ')
}

export function attributionSummary(input:Raw) {
  const {credits,commission}=readAttribution(input)
  if (!credits&&!commission) return
  return {entries:credits?.length??0,ai:credits?.filter(c=>c.kind==='ai').length??0,...(commission&&{commission})}
}
export function attributionNotice(s:NonNullable<ReturnType<typeof attributionSummary>>) {
  return ['创作分工 '+s.entries+' 项','其中 AI 工具 '+s.ai+' 项',s.commission?'委托 #'+s.commission:'']
    .filter(Boolean).join(' · ')+'。仅检查格式，请核对公开署名和关联。'
}
