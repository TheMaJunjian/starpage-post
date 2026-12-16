import { isObject } from './model.ts'

export const papers={star:'星纸',white:'月白',night:'夜读',leaf:'竹影',sea:'海岛',vellum:'旧纸'}
export const fonts={serif:'宋体',sans:'黑体'}
export const spacing=[1.65,1.95,2.3]
export type Prefs={
  size:number; spacing:number; font:keyof typeof fonts; paper:keyof typeof papers; wide:boolean
  tracking:number; paragraph:number; margin:number; meteors:boolean
  photo:boolean; brightness:number; opacity:number; blur:number
}

function limit(value:unknown,low:number,high:number,fallback:number) {
  return typeof value==='number' && Number.isFinite(value)?Math.min(high,Math.max(low,Math.round(value))):fallback
}

export function appearance(dark:boolean, data?:unknown):Prefs {
  const v=isObject(data)?data:{}
  return {
    size:limit(v.size,14,32,19),
    spacing:typeof v.spacing==='number' && spacing.includes(v.spacing)?v.spacing:spacing[1],
    font:v.font==='sans'?'sans':'serif', wide:v.wide===true,
    paper:typeof v.paper==='string' && Object.hasOwn(papers,v.paper)?v.paper as Prefs['paper']:dark?'night':'star',
    tracking:limit(v.tracking,0,6,0), paragraph:limit(v.paragraph,0,200,100), margin:limit(v.margin,0,2,1),
    meteors:v.meteors===true, photo:v.photo===true,
    brightness:limit(v.brightness,40,140,100),opacity:limit(v.opacity,5,100,62),blur:limit(v.blur,0,16,2),
  }
}
