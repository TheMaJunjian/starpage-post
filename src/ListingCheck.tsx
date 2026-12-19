import { Credits } from './Credits.tsx'
import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ClipboardCheck } from 'lucide-react'
import { acceptsSource, manualForm, submissionLink } from './autoListing.ts'
import { catalog } from './library.ts'
import { message, type RepoSource } from './model.ts'
import { PROJECT } from './sources.ts'
import type { BrowseKind, Collection, previewListing } from './listingPreview.ts'

export default function ListingCheck({source,browse,collection,discovered,confirmTrailer}:{
  confirmTrailer:(trailer:boolean)=>void
  source:RepoSource; browse?:BrowseKind; collection?:Collection; discovered:(result:Collection)=>void
}) {
  const task=useRef<AbortController|undefined>(undefined)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [preview,setPreview]=useState<Awaited<ReturnType<typeof previewListing>>['preview']>()
  const cached=useRef(collection)
  useEffect(()=>()=>task.current?.abort(),[])
  if (source.repo.toLowerCase()===PROJECT.toLowerCase()||source.file) return null
  const existing=catalog.find(({source:s})=>s.kind==='github'&&s.repo.toLowerCase()===source.repo.toLowerCase()&&
    s.path===source.path&&!!s.novel===!!source.novel&&!!s.video===!!source.video)
  const already=existing&&<p className="hint">《{existing.title}》已收录，无需重复提交。<a className="link" href={manualForm}
    target="_blank" rel="noreferrer">更新或撤回书目</a></p>
  if (existing&&!browse) return already
  if (!acceptsSource(source)) return <p className="hint">自动上架请使用分支上的作品目录或清单文件链接。</p>
  async function check(){
    const job=new AbortController()
    task.current=job
    setBusy(true);setError('');setPreview(undefined)
    try {
      const {previewListing}=await import('./listingPreview.ts')
      const result=await previewListing(source,job.signal,browse,cached.current)
      if(job.signal.aborted) return
      if(result.choices) discovered(result.choices)
      else if(existing) setError('这个目录里没有找到其他可上架的清单。')
      else {
        confirmTrailer(result.preview.trailer)
        setPreview(result.preview)
      }
    } catch (e) {
      if (!job.signal.aborted) setError(message(e))
    } finally {
      cached.current=undefined
      if (!job.signal.aborted) setBusy(false)
    }
  }
  return <div className="listing-check">
    {already}
    <button type="button" className="secondary" disabled={busy} onClick={check}>
      <ClipboardCheck size={16}/>{busy?'正在检查…':existing?'查找其他作品':preview?'重新检查':'检查能否上架'}
    </button>
    {!preview&&!error&&<p className="hint">只检查公开清单和目录，不下载正文或发帖。</p>}
    {error&&<p className="form-error" role="alert">{error}</p>}
    {preview&&<div role="status">
      <p><strong>《{preview.title}》</strong>　{preview.author} · {preview.kind} · {preview.length}</p>
      <Credits work={preview}/>
      <p className="hint">{preview.name} 可读取，目录检查通过。确认后可在 GitHub 公开提交，邮局会再核对仓库文件。{preview.external&&'外站片源只检查链接格式，请手动试播。'}</p>
      <a className="primary" href={submissionLink(source)} target="_blank" rel="noreferrer">提交作品清单<ArrowUpRight size={16}/></a>
    </div>}
  </div>
}
