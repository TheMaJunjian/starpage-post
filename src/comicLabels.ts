import type { Page } from './model.ts'

type PageName=Pick<Page,'episode'|'title'>
const prefix=/^(?:第\s*[\d一二三四五六七八九十百千零两〇.]{1,12}\s*[话回卷章集]|番外(?:\s*[\d一二三四五六七八九十]{1,5})?|序章|正篇|附录|特别篇|ch(?:apter)?[\s._-]*\d{1,8})/i
export const extraChapter=(title:string)=>/^(?:番外|附录|特别篇)/.test(title)
export function chapterPrefix(title:string,index:number){
  return title.match(prefix)?.[0]??'第 '+(index+1)+' 话'
}
export function chapterLabel(title:string,index:number){
  return prefix.test(title)||/^第.+[话回卷章集]/.test(title)?title:'第 '+(index+1)+' 话　'+title
}
export function pageLabel(page:PageName,index:number){
  if(typeof page.title==='string'&&/^第\s*[\d一二三四五六七八九十百千零两〇.]{1,12}\s*[话回页]/.test(page.title))return page.title
  const n=Number.isSafeInteger(page.episode)?'第 '+page.episode+' 话':'第 '+(index+1)+' 页'
  return n+(typeof page.title==='string'&&page.title?' '+page.title:'')
}
export function comicLocation(title:string,c:number,page:PageName,p:number,compact:boolean|'shelf'=false){
  // Keep short back-links on old, unnumbered works. Special chapters always
  // retain their names, even if the catalog has no volume count.
  if(compact&&!prefix.test(title)&&!page.title&&page.episode===undefined)return '第 '+(c+1)+' 话 · '+(compact==='shelf'?'第 ':'')+(p+1)+' 页'
  return chapterLabel(title,c)+' · '+pageLabel(page,p)
}
