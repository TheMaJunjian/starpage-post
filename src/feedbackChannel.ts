import { isObject } from './manifest.ts'

// Absent = public Issue, normally in the source repository. False = author feedback is closed.
// A malformed override must never redirect reader messages to a different audience.
export type FeedbackChannel = false | { email:string } | { form:string }
export const contactOptions={issues:'公开 GitHub Issue',email:'公开邮箱',form:'外部表单',off:'关闭作品反馈'}
export type Contact=keyof typeof contactOptions
type Result = { channel?: FeedbackChannel; problem?:string }

const domain = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i
const mailbox = /^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*$/i

export function readFeedback(value:unknown):Result {
  if (value===undefined) return {}
  if (value===false) return {channel:false}
  if (isObject(value)&&Object.keys(value).length===1) {
    const {email,form}=value
    if (typeof email==='string') {
      const [name,host,...more]=email.split('@')
      if (email.length<=254 && name.length<=64 && mailbox.test(name) && host && domain.test(host) && !more.length) {
        return {channel:{email}}
      }
      return {channel:false,problem:'feedback.email 请只填写一个已获准公开的邮箱地址，不要加 mailto:、主题或其他收件人。'}
    }
    if (typeof form==='string') {
      if (form.length<=512 && /^https:\/\/[^/?#@\\:\s]+(?:\/[^?#\\\s]*)?$/i.test(form) &&
          !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]|\p{Surrogate}/u.test(form)) {
        try {
          const url=new URL(form)
          if (domain.test(url.hostname) && !/\.(?:local|localhost|internal|invalid)$/i.test(url.hostname) && url.href.length<=512) {
            return {channel:{form:url.href}}
          }
        } catch { /* A bad optional address must not block the comic. */ }
      }
      return {channel:false,problem:'feedback.form 请填写公开的 HTTPS 表单地址，不含账号、端口、查询参数或片段。'}
    }
  }
  return {channel:false,problem:'feedback 可省略、设为 false，或只提供 email、form 中的一项。'}
}
