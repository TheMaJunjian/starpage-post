import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, FileInput, ScanEye } from 'lucide-react'
import { comicPassages } from './readingText.ts'
import { comicLocation, pageLabel } from './comicLabels.ts'
import { languageName } from './editions.ts'
import { assess, type Revision } from './annotations.ts'
import { outstanding, previewBook, type Desk } from './annotationDesk.ts'
import { reviewPrompt } from './AiGuide.tsx'
import { linkedSteps, type Focus } from './guided.ts'
import { download, type Preferences } from './library.ts'
import { byteLabel } from './lite.ts'
import type { Edition, Position } from './model.ts'
import { Reader } from './Reader.tsx'
import { CopyButton, IconButton, Modal } from './ui.tsx'

export function PageTurner({desk,turn,read,inspect,invalid,busy}:{
  desk:Desk;turn:(n:number)=>void;read:(file:File)=>void;inspect:()=>void;invalid:boolean;busy:boolean
}) {
  const picker=useRef<HTMLInputElement>(null)
  const {cursor,list,base}=desk
  const {chapter,page}=list[cursor].ref
  const chapters=base.comic.chapters
  const options=chapters[chapter-1].pages
  const start=cursor-page+1
  return <div className="desk-bar">
    <div className="desk-selection">
      <IconButton label="上一页" disabled={!cursor||invalid} onClick={()=>turn(cursor-1)}><ChevronLeft/></IconButton>
      <select aria-label="选择话数" value={chapter} disabled={invalid} onChange={e=>turn(list.findIndex(a=>a.ref.chapter===Number(e.target.value)))}>
        {chapters.map((ch,i)=><option key={i} value={i+1}>{i+1} · {ch.title}</option>)}
      </select>
      <select aria-label="选择页码" value={page} disabled={invalid} onChange={e=>turn(start+Number(e.target.value)-1)}>
        {options.map((p,i)=><option value={i+1} key={i}>{p.episode!==undefined||p.title?pageLabel(p,i):(i+1)+' / '+options.length+' 页'}{desk.edits.has(start+i)?desk.pending.has(start+i)?' 待核对':' *':''}</option>)}
      </select>
      <IconButton label="下一页" disabled={invalid||cursor>=list.length-1} onClick={()=>turn(cursor+1)}><ChevronRight/></IconButton>
    </div>
    <div className="desk-tools">
      <button className="link" disabled={busy} onClick={()=>picker.current?.click()}><FileInput size={16}/>导入标注</button>
      <input ref={picker} aria-label="选择标注文件" type="file" hidden accept=".json" onChange={e=>{
        const file=e.target.files?.[0]
        if (file) read(file)
        e.target.value=''
      }}/>
      <button className="ink-button" disabled={invalid} onClick={inspect}><ScanEye size={17}/>预览与核对</button>
    </div>
  </div>
}

export function ExportPlan({count,save,dirty,problem,reset,canReset}:{
  count:number;save:()=>void;dirty:boolean;problem:string;reset:()=>void;canReset:boolean
}) {
  const [manual,setManual]=useState(false)
  return <div className="marker-export">
    <h2>交给 AI 复核</h2>
    <p aria-live="polite">{count?'共改动 '+count+' 页'+(dirty?'，尚未保存。':'，已有标注文件。'):dirty?'已还原，可以另存空标注。':'还没有改动。'}可以继续翻页，离开前一起保存。</p>
    {problem&&<p role="status" className="form-error">{problem}</p>}
    <div>
      <button className="primary" disabled={(!dirty&&!count)||!!problem} onClick={save}><Download size={16}/>下载标注</button>
      <CopyButton className="secondary" label="复制复核要求" text={reviewPrompt} onFail={()=>setManual(true)}/>
    </div>
    {manual&&<textarea readOnly autoFocus aria-label="复核要求" onFocus={e=>e.currentTarget.select()} value={reviewPrompt}/>}
    <p className="marker-foot">把 annotations.json 和复核要求交给能读取原目录的 AI。标注含路径、图片摘要、坐标及新增的对白或文字稿，不含图片。下次打开原目录后可导入继续。</p>
    {canReset&&<button className="link" onClick={reset}>还原本页标注</button>}
  </div>
}

const modes={page:'整页',still:'固定原画',story:'关键句换画',layers:'分层'}
const actions:Record<string,string>={panels:'画格',positions:'气泡定位',textPositions:'原字定位',transcript:'新增文字稿',scenePositions:'画内文字定位',dialogue:'新增旁读'}
const reminders:Record<string,string>={
  check_panel_bounds:'气泡中心或尾巴在对应画格外，请核对裁切后的说话人与对白',
  check_panel_order:'关联不全或顺序不一致，可分别逐格与旁读。请核对关联，无需改动原作顺序',
  check_plain_page_text:'核对整页是否有字，旁读是否叠字',
  check_bubble_fit:'句子较长，在手机上核对气泡',
  check_tail:'尾巴离气泡中心很近，核对说话人',
  check_layer_edges:'拖到两端，核对图层边缘',
}
export function DeskReview({desk,result,close,read}:{
  desk:Desk;result:Revision;close:()=>void;read:(focus:Focus)=>void
}) {
  const {chapter,page}=desk.list[desk.cursor].ref
  const [all,setAll]=useState(false)
  const item=result.comic.chapters[chapter-1].pages[page-1]
  const stats=useMemo(()=>assess(result.comic,path=>desk.files.get(path)!.size,all?undefined:chapter),[result,desk.files,all,chapter])
  const [language,select]=useState('')
  const [expand,show]=useState(false)
  const label=(c:number,p:number)=>{
    const ch=result.comic.chapters[c-1]
    return comicLocation(ch.title,c-1,ch.pages[p-1],p-1)
  }
  const preview=expand?comicPassages(result,{chapter:chapter-1,page:page-1,focus:'page'},language,true):[]
  const locked=!!outstanding(desk).length
  const available=Object.keys(modes) as (keyof typeof modes)[]
  return <Modal title="发布前预览" variant="desk-report" close={close}>
    <p>《{result.comic.title}》{label(chapter,page)}。试读时可切换翻译和省流版，图片只在本机处理。</p>
    <div className="desk-tools">
      <button className="ink-button" onClick={()=>read('page')}>试读整页</button>
      {item.panels&&<button className="secondary" onClick={()=>read('panels')}>逐格</button>}
      {linkedSteps(item)&&<button className="secondary" onClick={()=>read('linked')}>逐句跟读</button>}
      {item.transcript&&<button className="secondary" onClick={()=>read('transcript')}>原图逐句</button>}
      {item.dialogue&&<button className="secondary" onClick={()=>read('dialogue')}>旁读</button>}
    </div>
    {(item.transcript||item.dialogue||item.text||item.sceneText||item.alt||result.comic.reading?.some(
      a=>a.kind==='description'&&a.at.ch===chapter&&a.at.page===page))&&
      <details className="desk-words" onToggle={e=>show(e.currentTarget.open)}>
        <summary>预览本页口述顺序</summary>
        {item.translations&&<label>预览语种 <select value={language} onChange={e=>select(e.target.value)}>
          <option value="">原文</option>
          {Object.keys(item.translations).map(code=><option key={code} value={code}>{languageName(code)}</option>)}
        </select></label>}
        {preview.length?<ol>{preview.map((r,i)=><li key={i}>
          <small>{r.panelId?'画格 '+r.panelId+' · ':''}{r.speaker||r.kind}</small>
          <bdi dir="auto">{r.text}</bdi>{r.ms?' · '+r.ms+' 毫秒':''}
        </li>)}</ol>:<p>这一语种暂无可口述的文字。</p>}
      </details>}
    <h3>本次改动 · {result.changes.length} 页</h3>
    {!!result.changes.length&&<ol>{result.changes.map(r=>
      <li key={r.chapter+'-'+r.page}>{label(r.chapter,r.page)} · {r.fields.map(k=>actions[k]).join('、')}
        {r.panelIds?.length?<small>画格编号 {r.panelIds.join('、')}</small>:null}
        {r.sceneIds?.length?<small>画内文字编号 {r.sceneIds.join('、')}</small>:null}
        {r.lineIds?.length?<small>对白编号 {r.lineIds.join('、')}</small>:null}</li>)}</ol>}
    <div className="desk-caption"><h3>图片用量 · {stats.pages} 页</h3>
      <select aria-label="估算范围" value={all?'all':'chapter'} onChange={e=>setAll(e.target.value==='all')}>
        <option value="chapter">当前话</option><option value="all">全书</option>
      </select>
    </div>
    <dl>{available.map(key=><div key={key}><dt>{modes[key]}</dt>
      <dd>{byteLabel(stats.estimates[key].bytes)} <small>· {stats.estimates[key].images} 张</small></dd></div>)}</dl>
    <p>用现有原文件按每种方式读一遍，重复图片只算一次。未提供的模式沿用已有画面。不含额外封面、译图和预加载，无法据此估算创作工时。</p>
    <h3>试读时留意</h3>
    {stats.notes.length>0&&<ul>{stats.notes.map((r,i)=><li key={i}>{r.chapter} 话 {r.page} 页 {r.id} {r.language} · {reminders[r.check]}</li>)}
      {stats.omitted>0&&<li>还有 {stats.omitted} 项，可按话核对。</li>}</ul>}
    <p>请确认整页文字、说话人、气泡遮挡和图层边缘。已核对文件路径和坐标范围。图意和公开许可需由作者判断。</p>
    <div className="desk-tools">
      <button className="secondary" disabled={locked} onClick={()=>download(result.text,'review.json')}><Download size={16}/>下载清单副本</button>
      <button className="link" onClick={close}>返回标注</button>
    </div>
    <p>{locked?'请先返回标注，核对换图或缺少摘要的页面后再导出。':'review.json 包含全书资料，仅供本地复核。请另存到原目录之外。'}</p>
  </Modal>
}

// Keep the book, progress, preferences and generated object URLs separate from a reader's library.
export function ProofReader({desk,result,initial,leave}:{
  desk:Desk;result:Revision;initial:Position;leave:()=>void
}) {
  const [book]=useState(()=>previewBook(desk,result.comic))
  const [pos,setPos]=useState(initial)
  const [edition,setEdition]=useState<Edition>({language:'',images:false})
  const [prefs,setPrefs]=useState<Preferences>({layout:'grid',dark:false,paper:'ink',mode:'paged'})
  const ref=useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const dialog=ref.current!
    dialog.showModal()
    return ()=>{dialog.close();book.release?.()}
  },[book])
  return <dialog className="desk-proof" ref={ref} aria-label="本机试读" onCancel={e=>e.preventDefault()}>
    <Reader proof={outstanding(desk).length?'inspect':true} book={book} pos={pos} edition={edition} prefs={prefs} setPrefs={setPrefs}
      saved={false} leave={leave} move={(to,language)=>{setPos(to);if(language)setEdition(language)}}/>
  </dialog>
}
