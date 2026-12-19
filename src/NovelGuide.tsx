import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpRight, BookOpen, Check, ClipboardCheck, Download, FileText, Sparkles, X } from 'lucide-react'
import { IconButton, CopyButton, Spinner } from './ui.tsx'
import { AiGuide } from './AiGuide.tsx'
import { message } from './model.ts'
import { loadLocal, PROJECT_URL } from './sources.ts'
import { downloadBlob } from './library.ts'
import { arrange, novelPackage, packNovel, type BookFields, type Draft } from './novelExport.ts'
import type { LibraryWork as Work } from './video.ts'
import { CreditFields } from './CreditFields.tsx'
import './novelGuide.css'

declare const __NOVEL_PROMPT__: string
type Props={check:()=>void;preview:(work:Work)=>void;children:ReactNode}
const defaults:BookFields={title:'',author:'',description:'',tags:'',status:'ongoing',language:'zh-Hans'}
function Studio({preview}:{preview:Props['preview']}) {
  const [fields,setFields]=useState(defaults)
  const [split,setSplit]=useState(true)
  const [parts,setParts]=useState<Draft[]>([])
  const [cover,setCover]=useState<File>()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [done,setDone]=useState(false)
  const input=useRef<HTMLInputElement>(null)
  const selected=useRef<File[]>([])
  const task=useRef(0)
  useEffect(()=>()=>{task.current++},[])
  const reset=()=>{setError('');setDone(false)}
  function update(patch:Partial<BookFields>) {
    reset(); setFields({...fields,...patch})
  }
  async function select(files:File[],auto:boolean) {
    if (!files.length) return
    selected.current=files
    const id=++task.current
    reset(); setBusy(true); setParts([])
    try {
      const {title,chapters}=await arrange(files,auto)
      if (id!==task.current) return
      setParts(chapters)
      setFields(f=>({...f,title:f.title||title}))
    } catch (e) {if (id===task.current) setError(message(e))}
    finally {if (id===task.current) setBusy(false)}
  }
  function move(i:number,step:number) {
    reset()
    const copy=parts.slice()
    const [part]=copy.splice(i,1)
    if (step) copy.splice(i+step,0,part)
    setParts(copy)
  }
  async function prepare(read:boolean,portable?:'epub'|'txt') {
    const id=++task.current
    reset();setBusy(true)
    try {
      const {files,novel}=await novelPackage(fields,parts,cover)
      if(portable){
        const {portableNovel}=await import('./portable.ts')
        const file=await portableNovel(novel,files,portable)
        if(id===task.current)downloadBlob(file,'starpage-novel.'+portable)
      }else if (read) {
        const work=await loadLocal(files)
        if (id===task.current) preview(work)
        else work.release?.()
      } else {
        const zip=await packNovel(files)
        if (id!==task.current) return
        downloadBlob(zip,'starpage-novel.zip')
        setDone(true)
      }
    } catch (e) {if (id===task.current) setError(message(e))}
    finally {if (id===task.current) setBusy(false)}
  }
  return <div className="story-studio">
    <input hidden ref={input} type="file" accept=".txt,.md,.markdown" multiple onChange={e=>{
      const files=Array.from(e.currentTarget.files||[])
      e.currentTarget.value=''
      void select(files,split)
    }}/>
    <div className="choose-text">
      <button className="ink-button" disabled={busy} onClick={()=>input.current?.click()}>
        {busy?<Spinner/>:<FileText size={18}/>}{parts.length?'重选正文':'选择 TXT 或 Markdown'}
      </button>
      <label><input type="checkbox" checked={split} disabled={busy || selected.current.length>1}
        onChange={e=>{setSplit(e.target.checked);void select(selected.current,e.target.checked)}}/>单文件按标题分章</label>
    </div>
    {!parts.length && <p className="hint">整本选一个文件，或一次选择多份章节。请使用 UTF-8，多份文件按文件名中的数字排序。文件只在本机处理。</p>}
    {!!parts.length && <>
      <div className="story-fields">
        <label className="field">书名<input required value={fields.title} maxLength={120} onChange={e=>update({title:e.target.value})}/></label>
        <label className="field">公开署名<input value={fields.author} maxLength={120} onChange={e=>update({author:e.target.value})}/></label>
        <label className="field wide">简介<input value={fields.description} maxLength={4000} placeholder="用一两句话介绍故事" onChange={e=>update({description:e.target.value})}/></label>
        <label className="field wide">题材标签<input value={fields.tags} placeholder="奇幻、日常" onChange={e=>update({tags:e.target.value})}/></label>
        <label className="field">原文语言<input value={fields.language} maxLength={35} placeholder="zh-Hans、en 等" onChange={e=>update({language:e.target.value})}/></label>
        <label className="field">连载状态<select value={fields.status} onChange={e=>update({status:e.target.value==='completed'?'completed':'ongoing'})}>
          <option value="ongoing">连载中</option><option value="completed">已完结</option>
        </select></label>
        <label className="field wide">封面（可选，保留原图及元数据）
          <input type="file" accept=".png,.webp,.jpg,.jpeg,.gif,.avif" onChange={e=>{reset();setCover(e.target.files?.[0])}}/>
        </label>
      </div>
      <CreditFields value={fields} change={update}/>
      <h3>发布目录 · {parts.length} 章</h3>
      <p className="hint">请核对分章与顺序，可在这里改章名或移除未公开章节。源文件保持原样。</p>
      <div className="edit-parts">{parts.map((part,i)=><div key={i}>
        <span>{i+1}</span>
        <label><input aria-label={'第 '+(i+1)+' 章标题'} value={part.title} maxLength={160} onChange={e=>{
          const title=e.target.value
          reset();setParts(parts.map((p,j)=>i===j?{...p,title}:p))
        }}/><small>{part.name} · {part.body.slice(0,38)}</small></label>
        <IconButton label={'上移第 '+(i+1)+' 章'} disabled={!i} onClick={()=>move(i,-1)}><ArrowUp/></IconButton>
        <IconButton label={'下移第 '+(i+1)+' 章'} disabled={i===parts.length-1} onClick={()=>move(i,1)}><ArrowDown/></IconButton>
        <IconButton label={'移除第 '+(i+1)+' 章'} onClick={()=>move(i,0)}><X/></IconButton>
      </div>)}</div>
      <p className="hint">首次发布可用此工具。更新已有连载请沿用原清单中的章节 id，避免重新编号。正文和封面请先去掉私密信息。</p>
      <div className="guide-buttons">
        <button className="secondary" disabled={busy} onClick={()=>void prepare(true)}><BookOpen size={17}/>试读成稿</button>
        <button className="primary" disabled={busy} onClick={()=>void prepare(false)}><Download size={17}/>导出小说发布包</button>
      </div>
    </>}
    {parts.length>0&&<details className="nt-convert">
      <summary>另存为 EPUB 或 TXT</summary>
      <p>按上面的正文和顺序下载。EPUB 保留目录和可选封面，TXT 仅含文字。请先核对所选内容。</p>
      <div className="nt-buttons">{(['epub','txt'] as const).map(id=>
        <button key={id} className="secondary" disabled={busy} onClick={()=>void prepare(false,id)}><Download size={16}/>下载 {id.toUpperCase()}</button>)}</div>
    </details>}
    {error && <p role="alert" className="form-error">{error}</p>}
    {done && <p role="status"><Check size={16}/> 已生成 starpage-novel.zip。解压后检查 release 文件夹，再由你或获得授权的 AI 上传到作品仓库。</p>}
  </div>
}

export default function NovelGuide({preview,check,children}:Props) {
  const [notes,setNotes]=useState('')
  const request=(notes.trim()?notes.trim()+'\n\n':'')+__NOVEL_PROMPT__
  return <>
    <div className="guide-intro story-intro">
      <div>
        <span className="recommend">✦　网文发布</span>
        <h1>把小说寄给读者</h1>
        <p>在自己的公开仓库连载。读者点开一条链接，就能从第一章读到最新一章。</p>
        <div className="guide-buttons">
          <a className="primary" href="./kit/novel-template.zip" download><Download size={17}/>下载双语样例包</a>
          <a className="link" href="?sample=wind-text"><BookOpen size={17}/>试读小说</a>
        </div>
      </div>
    </div>
    <AiGuide format="novel"/>
    <article className="guide-step"><div className="step-num">01</div><div>
      <h2>交给创作会话整理</h2>
      <p>把已定稿的章节交给你的 AI。它会按原有分章整理正文和译文，检查文件并生成阅读链接。已有公开章节只需加清单，后续维护约定可另行选择。</p>
      <section className="prompt-box story-prompt">
        <label className="field">交给 AI 的说明（可选）
          <input value={notes} maxLength={1200} placeholder="例如，整理前三章，保留英文译文，只准备本地发布包" onChange={e=>setNotes(e.target.value)}/>
        </label>
        <div className="guide-buttons">
          <CopyButton text={request} label="复制小说发布提示词" className="ink-button"/>
          <a href="./kit/NOVEL_PROMPT.txt" className="link" target="_blank" rel="noreferrer"><Sparkles size={16}/>查看完整提示词</a>
        </div>
        <details className="manual"><summary>查看 novel.json 格式示例</summary>
          <pre>{JSON.stringify({version:1,title:'山城来信',language:'zh-Hans',status:'ongoing',
            chapters:[{id:'first',title:'末班车',src:'chapters/01.md',translations:{en:'en/01.md'}}]},null,2)}</pre>
          <p>每章用独立的 UTF-8 文本，路径相对 novel.json。章节按数组顺序阅读。缺译时会显示原文。</p>
        </details>
      </section>
      <div className="guide-buttons">
        <a className="link" href={PROJECT_URL+'/blob/main/docs/novel.md'} target="_blank" rel="noreferrer">小说发布教程<ArrowUpRight size={15}/></a>
        <a className="link" href="./kit/novel.schema.json" download>下载 JSON Schema</a>
      </div>
    </div></article>
    <article className="guide-step"><div className="step-num">02</div><div>
      <h2>也可以在本机打包</h2>
      <p>已有 AI 整理好的 novel.json 可以直接进入下一步。只想读一份文本，可从「打开仓库」打开本地文件或粘贴 GitHub 文件链接。</p>
      <Studio preview={preview}/>
    </div></article>
    <article className="guide-step"><div className="step-num">03</div><div>
      <h2>检查，然后发布到自己的仓库</h2>
      <p>只把检查过的 release 目录内容放到独立的公开 GitHub 仓库。公开仓库的文件和历史都可能被访问，草稿与未来剧情请留在私有创作库。星页邮局只读公开内容。</p>
      <div className="guide-buttons">
        <button className="ink-button" onClick={check}><ClipboardCheck size={17}/>发布前检查</button>
        <a className="link" href="./kit/check-novel.mjs" download><Download size={17}/>下载小说检查器</a>
      </div>
    </div></article>
    <article className="guide-step"><div className="step-num">04</div><div>
      <h2>生成阅读链接</h2>
      <p>填入含 novel.json 的作品目录，或直接粘贴公开的 TXT、Markdown 文件地址。读者可凭链接直接阅读。希望进入书城时，先用 novel.json 列出章节。</p>
      {children}
      <div className="guide-buttons">
        <span className="hint">检查 novel.json 通过后可提交上架。</span>
        <a className="link" target="_blank" rel="noreferrer" href={PROJECT_URL+'/issues/new?template=listing.yml'}>人工处理与撤回<ArrowUpRight size={16}/></a>
        <a className="link" href="?view=updates">上架作品更新<ArrowUpRight size={16}/></a>
        <a className="link" href="?format=novel">逛小说书城<ArrowUpRight size={16}/></a>
      </div>
    </div></article>
  </>
}
