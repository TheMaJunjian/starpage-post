import { useEffect, useRef, useState } from 'react'
import { Download, ShieldCheck } from 'lucide-react'
import { message, type Book } from './model.ts'
import { chapterLabel, downloadBlob } from './library.ts'
import { createArchive, prepareVolume } from './publish.ts'
import { availableLanguages } from './editions.ts'
import { Modal, Spinner } from './ui.tsx'

export function PublishDialog({book, close}: {book: Book; close: () => void}) {
  const {comic} = book
  const [selected, setSelected] = useState(() => comic.chapters.map(() => true))
  const [title, setTitle] = useState(comic.title)
  const [author, setAuthor] = useState(comic.author)
  const [hasTranslations] = useState(() => availableLanguages(comic).length > 0)
  const [includeTranslations, setIncludeTranslations] = useState(true)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState('')
  const [finished, setFinished] = useState(false)
  const task = useRef<AbortController | null>(null)
  useEffect(() => () => task.current?.abort(), [])
  const pages = comic.chapters.reduce((n, ch, i) => n + (selected[i] ? ch.pages.length : 0), 0)
  const all = selected.every(Boolean)
  const busy = !!progress
  async function exportZip() {
    const aborter = new AbortController()
    task.current = aborter
    setError('')
    try {
      const bundle = prepareVolume(book, selected, title, author, includeTranslations)
      setProgress('正在准备图片…')
      const blob = await createArchive(bundle, aborter.signal, n => setProgress(`正在打包 ${n} / ${bundle.images.size}`))
      if (!aborter.signal.aborted) {
        downloadBlob(blob, title.trim().replace(/[<>:"/\\|?*\r\n]/g,'-').slice(0,75)+'.zip')
        setFinished(true)
      }
    } catch (e) {
      if (!aborter.signal.aborted) setError(message(e))
    } finally {
      if (!aborter.signal.aborted) setProgress('')
    }
  }
  return <Modal title="导出发布包" close={close} variant="publish-dialog">
    {finished ? <>
      <p>发布包已生成。解压后先用本地文件夹检查内容，确认无误再将文件放进你的公开仓库。</p>
      <div className="modal-actions"><button className="primary" onClick={close}>完成</button></div>
    </> : <>
      <div className="publish-meta">
        <label className="field">作品名<input maxLength={120} disabled={busy} value={title} onChange={e=>setTitle(e.target.value)}/></label>
        <label className="field">作者（可选）<input maxLength={100} disabled={busy} value={author} onChange={e=>setAuthor(e.target.value)}/></label>
      </div>
      <div className="publish-select"><strong>选择章节 · {pages} 页</strong>
        <button className="link" disabled={busy} onClick={()=>setSelected(selected.map(()=>!all))}>{all ? '清空选择' : '全选'}</button>
      </div>
      <div className="publish-list">
        {comic.chapters.map((ch, i) => <label key={i}>
          <input type="checkbox" disabled={busy} checked={selected[i]} onChange={() => setSelected(selected.map((v,j)=>i===j?!v:v))}/>
          <span>{chapterLabel(ch.title,i)}</span><small>{ch.pages.length} 页</small>
        </label>)}
      </div>
      {hasTranslations && <label className="include-translations">
        <input type="checkbox" disabled={busy} checked={includeTranslations}
          onChange={e => setIncludeTranslations(e.target.checked)}/>同时导出所选章节的译文和译图
      </label>}
      <p className="hint">ZIP 只收录清单、封面和所选章节图片，按话和页码统一命名。图片原有的元数据会保留，发布前请核对。</p>
      <p className="hint"><ShieldCheck size={16}/> 在浏览器内生成，不上传或修改原文件。</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions">
        <button className="secondary" onClick={close}>取消</button>
        <button className="primary" disabled={!pages || !title.trim() || busy} onClick={exportZip}>
          {busy ? <><Spinner/>{progress}</> : <><Download size={17}/>下载 ZIP</>}
        </button>
      </div>
    </>}
  </Modal>
}
