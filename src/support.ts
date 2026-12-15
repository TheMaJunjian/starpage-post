// Support is always optional. A book cannot choose a payment form, an arbitrary host,
// tracking parameters, custom link text or HTML. Rebuild each URL from validated parts.
export const providers = [
  {key:'afdian', name:'爱发电', base:'https://afdian.com/a/'},
  {key:'kofi', name:'Ko-fi', base:'https://ko-fi.com/'},
] as const
export type ProviderKey = (typeof providers)[number]['key']
export type SupportLinks = Partial<Record<ProviderKey,string>>
type Result = { links?:SupportLinks; problem?:{field:string;message:string} }

export function readSupport(value:unknown):Result {
  if (value===undefined) return {}
  const invalid:Result={problem:{field:'support',message:'support 只接受 afdian 和 kofi 两个主页字段。无赞助主页时请省略 support。'}}
  if (!value || typeof value!=='object' || Array.isArray(value)) return invalid
  const keys=Object.keys(value)
  if (!keys.length || keys.some(key=>!providers.some(p=>p.key===key))) return invalid
  const links:SupportLinks={}
  for (const {key,base,name} of providers) {
    if (!Object.hasOwn(value,key)) continue
    const url=(value as Record<string,unknown>)[key]
    const id=typeof url==='string' && url.startsWith(base) ? url.slice(base.length).replace(/\/$/,'') : ''
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
      return {problem:{field:'support.'+key,message:'请使用 '+name+' 的公开主页（'+base+'主页名），不要附加参数、支付订单或其他路径。'}}
    }
    links[key]=base+id
  }
  return {links}
}

export function supportFromFields(fields:SupportLinks):Result {
  const clean:SupportLinks={}
  for (const {key} of providers) {
    const input=fields[key]?.trim()
    if (input) clean[key]=input
  }
  return readSupport(Object.keys(clean).length ? clean : undefined)
}
