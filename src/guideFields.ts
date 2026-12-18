import { isObject } from './manifest.ts'
import type { Point, Rect } from './guided.ts'

export const idPattern=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/
export function id(value:unknown, where:string) {
  if (typeof value!=='string' || !idPattern.test(value)) {
    throw new Error(where+' 应以字母或数字开头，只含英文字母、数字、短横线和下划线，最长 48 位。')
  }
  return value
}
export function row(value:unknown, keys:string[], where:string) {
  if (!isObject(value)) throw new Error(where+' 应为对象。')
  const unknown=Object.keys(value).find(key=>!keys.includes(key))
  if (unknown!==undefined) throw new Error(where+' 包含无法读取的字段 '+unknown.slice(0,64)+'。请核对后移除。')
  return value
}
export function items<T>(raw:unknown, where:string, max:number, read:(value:unknown, key:string)=>T) {
  if (!Array.isArray(raw)||!raw.length||raw.length>max) throw new Error(where+' 应包含 1 到 '+max+' 项。')
  return raw.map((value,i)=>read(value,where+'['+i+']'))
}
export function distinct(raw:unknown, where:string, names:Set<string>) {
  const value=id(raw,where+'.id')
  if (names.has(value)) throw new Error(where+' 的 id 重复了。')
  names.add(value)
  return value
}
export const number=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)
export function point(raw:unknown,where:string):Point {
  if (!Array.isArray(raw)||raw.length!==2||!raw.every(n=>number(n)&&n>=0&&n<=1)) {
    throw new Error(where+' 应为两个 0 到 1 之间的坐标 [x,y]。')
  }
  return [raw[0],raw[1]]
}
export function box(raw:unknown,where:string,bleed=false):Rect {
  if (!Array.isArray(raw)||raw.length!==4||!raw.every(number)) throw new Error(where+' 应为 [左,上,宽,高] 四个数字。')
  const [x,y,w,h]=raw
  if (w<=0 || h<=0 || (bleed ?
    x< -1||y< -1||w>3||h>3||x>=1||y>=1||x+w<=0||y+h<=0 :
    x<0||y<0||x>=1||y>=1||w>1||h>1||x+w>1+1e-9||y+h>1+1e-9)) {
    throw new Error(where+(bleed?' 图层必须与画面相交，左上在 [-1,1) 内，宽高大于 0 且不超过 3。':' 选区的宽高必须大于 0，不能超出整页。'))
  }
  return [x,y,w,h]
}
