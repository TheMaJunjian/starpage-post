import {inspectComic, repeatedKey} from './checks.ts'
import {isObject, MAX_MANIFEST, MAX_PAGES, parsePage, type Comic, type Page} from './model.ts'
import {digest} from './lite.ts'
import type {ArtPanel, Dialogue, Point} from './guided.ts'

// One-based page references match reader links. Each change is relative to an exact manuscript.
export type PageRef={chapter:number;page:number;src:string}
export type Placement={id:string;at?:Point|null;tail?:Point|null}
export type Markup=PageRef & {panels?:ArtPanel[];positions?:Placement[];dialogue?:Dialogue}
export type ChangeSet={version:1;manifestSha256:string;pages:Markup[]}
export type Original={text:string;hash:string;comic:Comic}
export type Revision={text:string;comic:Comic;changes:(PageRef&{fields:string[];lineIds?:string[];panelIds?:string[]})[]}
const limit=MAX_MANIFEST*4
function checked(text:string) {
  const {report,comic}=inspectComic({scope:'manifest',text})
  if (!comic||!report.ok) throw new Error(report.issues.find(i=>i.severity==='error')?.message||'请先检查 comic.json。')
  return comic
}
export async function original(text:string):Promise<Original> {
  text=text.replace(/^\uFEFF/,'')
  const comic=checked(text)
  return {text,comic,hash:await digest(text.replace(/\r\n?/g,'\n'))}
}
export function parseChanges(text:string):unknown {
  if (new TextEncoder().encode(text).length>limit) throw new Error('标注超过 16 MiB，请按话处理。')
  const stripped=text.replace(/^\uFEFF/,'')
  const data=JSON.parse(stripped)
  const repeated=repeatedKey(stripped)
  if (repeated) throw new Error('标注第 '+repeated+' 行有重复字段。')
  return data
}
export function changeSet(base:Original,pages:Markup[]):ChangeSet {
  return {version:1,manifestSha256:base.hash,pages}
}
export function* pagesOf(comic:Comic,chapter?:number) {
  if (chapter!==undefined&&(!Number.isSafeInteger(chapter)||chapter<1||chapter>comic.chapters.length)) {
    throw new Error('话数超出范围。')
  }
  for (const [c,ch] of comic.chapters.entries()) {
    if (chapter!==undefined && chapter!==c+1) continue
    for (const [p,item] of ch.pages.entries()) yield {ref:{chapter:c+1,page:p+1,src:item.src},item}
  }
}
export function templateFor(base:Original,chapter?:number):ChangeSet {
  const pages:Markup[]=[]
  for (const {ref,item} of pagesOf(base.comic,chapter)) {
    const {panels,dialogue}=item
    pages.push({...ref,...(panels&&{panels}),
      ...(dialogue&&{positions:dialogue.lines.map(({id,at,tail})=>({id,...(at&&{at}),...(tail&&{tail})}))})})
  }
  return changeSet(base,pages)
}

function fields(value:unknown,allowed:string[],where:string):asserts value is Record<string,unknown> {
  if (!isObject(value)||Object.keys(value).some(k=>!allowed.includes(k))) throw new Error(where+' 格式错误或含未允许的字段。')
}
const positive=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=1
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
export function applyChanges(base:Original,input:unknown):Revision {
  fields(input,['version','manifestSha256','pages'],'标注文件')
  if (input.version!==1) throw new Error('只支持标注版本 1。')
  if (input.manifestSha256!==base.hash) throw new Error('原清单已变化或标注不属于这本书。请重新载入最新清单并核对差异。')
  if (!Array.isArray(input.pages)||input.pages.length>MAX_PAGES) throw new Error('pages 应为不超过 20000 项的标注数组。')
  // Always start from the input, never from a normalized reader model. Only patch the allow-listed keys.
  const raw=JSON.parse(base.text)
  const changes:Revision['changes']=[]
  const seen=new Set<string>()
  for (const [n,row] of input.pages.entries()) {
    fields(row,['chapter','page','src','panels','positions','dialogue'],'标注第 '+(n+1)+' 项')
    const {chapter,page,src,panels,positions,dialogue}=row
    if (!positive(chapter)||!positive(page)) throw new Error('话数与页码从 1 开始。')
    const where='第 '+chapter+' 话第 '+page+' 页'
    const item=base.comic.chapters[chapter-1]?.pages[page-1]
    if (!item||src!==item.src) throw new Error(where+' 与原页路径不一致。')
    if (seen.has(where)) throw new Error(where+' 重复标注，请合并为一项。')
    seen.add(where)
    const target=raw.chapters[chapter-1].pages
    const before=target[page-1]
    const next=typeof before==='string'?{src:before}:{...before}
    if (panels!==undefined) {
      if (Array.isArray(panels)&&!panels.length) delete next.panels
      else next.panels=panels
    }
    if (dialogue!==undefined) {
      if (item.dialogue||positions!==undefined) throw new Error(where+' 已有对白请只用 positions 调整位置，不能替换原对白。')
      next.dialogue=dialogue
    }
    if (positions!==undefined) {
      if (!item.dialogue||!Array.isArray(positions)||positions.length>256) throw new Error(where+' 的 positions 须对应已有对白。')
      next.dialogue={...next.dialogue,lines:next.dialogue.lines.map((l:unknown)=>isObject(l)?{...l}:l)}
      const lineIds=new Set<string>()
      for (const entry of positions) {
        fields(entry,['id','at','tail'],where+' 的对白定位')
        const {id}=entry
        const i=item.dialogue.lines.findIndex(l=>l.id===id)
        if (typeof id!=='string'||i<0||lineIds.has(id)) throw new Error(where+' 的对白编号不存在或重复。')
        lineIds.add(id)
        const line=next.dialogue.lines[i]
        for (const k of ['at','tail'] as const) {
          if (entry[k]===null) delete line[k]
          else if (entry[k]!==undefined) line[k]=entry[k]
        }
      }
    }
    const parsed=parsePage(next,where)
    const keys:string[]=[]
    if (!same(item.panels,parsed.panels)) keys.push('panels')
    if (!same(item.dialogue,parsed.dialogue)) keys.push(item.dialogue?'positions':'dialogue')
    if (keys.length) {
      target[page-1]=next
      const detail:Revision['changes'][number]={chapter,page,src,fields:keys}
      if (keys.includes('panels')) {
        const nextPanels=parsed.panels??[]
        const prevPanels=item.panels??[]
        const ids=new Set(nextPanels.filter((panel,i)=>!same(prevPanels[i],panel)).map(panel=>panel.id))
        for (const old of prevPanels) if (!nextPanels.some(p=>p.id===old.id)) ids.add(old.id)
        detail.panelIds=[...ids]
      }
      if (keys.includes('positions')||keys.includes('dialogue')) {
        detail.lineIds=parsed.dialogue!.lines.filter((line,i)=>!same(item.dialogue?.lines[i],line)).map(line=>line.id)
      }
      changes.push(detail)
    }
  }
  if (!changes.length) return {text:base.text,comic:base.comic,changes}
  let text=JSON.stringify(raw,null,2)+'\n'
  if (new TextEncoder().encode(text).length>MAX_MANIFEST) text=JSON.stringify(raw)
  return {text,comic:checked(text),changes}
}

export function adjustments(ref:PageRef,source:Page,panels:ArtPanel[],lines:Dialogue['lines'],cleanSrc?:string):Markup|undefined {
  const patch:Markup={...ref}
  if (!same(panels,source.panels??[])) patch.panels=panels
  const original=source.dialogue
  if (original) {
    const positions:Placement[]=[]
    if (lines.length!==original.lines.length) throw new Error('请保留已有对白及编号。')
    for (const [i,prev] of original.lines.entries()) {
      const line=lines[i]
      if (!line||line.id!==prev.id||line.text!==prev.text||line.speaker!==prev.speaker||
         line.src!==prev.src||line.follow!==prev.follow) throw new Error('请保留已有对白及编号。')
      const change:Placement={id:line.id}
      for (const k of ['at','tail'] as const) if (!same(prev[k],line[k])) change[k]=line[k]??null
      if (change.at!==undefined||change.tail!==undefined) positions.push(change)
    }
    if (positions.length) patch.positions=positions
  } else if (lines.length) {
    patch.dialogue={lines,...(cleanSrc&&{cleanSrc})}
  }
  return patch.panels||patch.positions||patch.dialogue?patch:undefined
}

// Distinct image bytes to read every page once in a mode, excluding cover-only files,
// translations, preloads and retries. These are file totals, never production costs.
export function assess(comic:Comic,size:(path:string)=>number,chapter?:number) {
  const paths={page:new Set<string>(),still:new Set<string>(),story:new Set<string>(),layers:new Set<string>()}
  const notes:(PageRef & {check:string;id?:string;language?:string})[]=[]
  let pages=0,allNotes=0
  for (const {ref,item} of pagesOf(comic,chapter)) {
    pages++
    const add=(check:string,id?:string,language?:string)=>{
      if (++allNotes<=100) notes.push({...ref,check,...(id&&{id}),...(language&&{language})})
    }
    paths.page.add(item.src)
    const d=item.dialogue
    const start=d?.cleanSrc||item.src
    paths.still.add(start)
    paths.story.add(start)
    paths.layers.add(d?.background||start)
    if (!d) continue
    if (start===item.src) add('check_plain_page_text')
    for (const line of d.lines) {
      if (line.src) {
        paths.story.add(line.src)
        if (!d.background) paths.layers.add(line.src)
      }
      const long=(s:string)=>s.length>72||s.split('\n').length>3
      if (long(line.text)) add('check_bubble_fit',line.id)
      for (const [language,t] of Object.entries(item.translations??{})) {
        if (t.lines && long(t.lines[line.id])) add('check_bubble_fit',line.id,language)
      }
      if (line.tail&&line.at&&Math.hypot(line.at[0]-line.tail[0],line.at[1]-line.tail[1])<.05) add('check_tail',line.id)
    }
    for (const layer of d.layers??[]) {
      paths.layers.add(layer.src)
      const [x,,w]=layer.rect??[0,0,1,1]
      if (layer.shift&&w>=1&&(x+layer.shift>0 || x+w-layer.shift<1)) add('check_layer_edges',layer.id)
    }
  }
  function total(set:Set<string>) {
    let bytes=0
    for (const name of set) bytes+=size(name)
    return {images:set.size,bytes}
  }
  return {pages,estimates:{page:total(paths.page),still:total(paths.still),story:total(paths.story),layers:total(paths.layers)},
    notes,omitted:allNotes-notes.length}
}
