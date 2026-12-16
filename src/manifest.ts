export const IMG = /\.(?:jpe?g|png|webp|gif|avif)$/i
export const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const control = /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/
export function label(value: unknown, field: string, max: number, fallback = '') {
  if (value === undefined) return fallback
  if (typeof value !== 'string' || value.length > max || control.test(value.replace(/[\n\r\t]/g, ''))) {
    throw new Error(`${field} 应为不超过 ${max} 个字符的文字。`)
  }
  return value.trim() || fallback
}
export function relative(value: unknown, field = '路径'): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 1024 || /\p{Surrogate}/u.test(value) ||
    control.test(value) || /[:\\]/.test(value) ||
    value.split('/').some(part => !part || part === '.' || part === '..')) {
    throw new Error(`${field} 应填写作品目录内的相对路径，例如 ch01/001.webp。`)
  }
  return value
}
export function picture(value: unknown, field: string) {
  const file = relative(value, field)
  if (!IMG.test(file)) throw new Error(`${field} 的图片格式不受支持。请用 JPG、PNG、WebP、GIF 或 AVIF。`)
  return file
}
export function languageCode(value: unknown, field = '语言') {
  if (typeof value === 'string' && /^[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,3}$/i.test(value)) {
    try { return Intl.getCanonicalLocales(value)[0] } catch { /* Report the offending field below. */ }
  }
  throw new Error(field + ' 的语言代码无效，请使用 en、ja、zh-Hans 等语言代码。')
}
