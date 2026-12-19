import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, ChevronDown, ChevronRight, FolderOpen, ShieldCheck, Sparkles } from 'lucide-react'
import { message, type RepoSource } from './model.ts'
import type { LibraryWork as Work } from './video.ts'
import { example, novelExample, videoExample, sourcePath, loadLocal, loadRepo, parseRepo, PickDirectory, repoSource } from './sources.ts'
import { GitHub, Modal, Spinner } from './ui.tsx'

export function ImportDialog({close, opened, guide, initial}: {
  close: () => void
  opened: (b: Work) => void
  guide: () => void
  initial?: { source?: RepoSource; error?: string; choices?: string[]; local?: boolean }
}) {
  const [tab, setTab] = useState<'github' | 'local'>(initial?.local ? 'local' : 'github')
  const [address, setAddress] = useState(initial?.source?.repo ?? '')
  const [ref, setRef] = useState(initial?.source?.ref === 'HEAD' ? '' : initial?.source?.ref ?? '')
  const [path, setPath] = useState(initial?.source ? sourcePath(initial.source) : '')
  const [advanced, setAdvanced] = useState(!!ref || !!path)
  const [error, setError] = useState(initial?.error ?? '')
  const [busy, setBusy] = useState(false)
  const [choices, setChoices] = useState<string[]>(initial?.choices ?? [])
  const files = useRef<File[]>([])
  const picker = useRef<HTMLInputElement>(null)
  const textPicker = useRef<HTMLInputElement>(null)
  const link = useRef<HTMLInputElement>(null)
  const task = useRef<AbortController | null>(null)

  useEffect(() => () => task.current?.abort(), [])
  useEffect(() => { if (tab === 'github' && !initial) link.current?.focus() }, [tab, initial])
  const reset = () => { setError(''); setChoices([]) }
  function switchTab(next: typeof tab) {
    if (tab === next) return
    task.current?.abort()
    setBusy(false)
    setTab(next)
    reset()
  }
  async function load(directory = '') {
    task.current?.abort()
    const aborter = new AbortController()
    task.current = aborter
    setError(''); setBusy(true)
    try {
      let book: Work
      if (tab === 'github') {
        const source = parseRepo(address, ref, path)
        book = await loadRepo(directory ? repoSource(source.repo, source.ref, [source.path, directory].filter(Boolean).join('/')) :
          source, aborter.signal)
      } else book = await loadLocal(files.current, directory)
      if (aborter.signal.aborted) book.release?.()
      else opened(book)
    } catch (e) {
      if (!aborter.signal.aborted) {
        if (e instanceof PickDirectory) setChoices(e.paths)
        else setError(message(e))
      }
    } finally {
      if (!aborter.signal.aborted) setBusy(false)
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!busy) void load()
  }
  return <Modal title="打开漫画、小说或视频" close={close} variant="import-dialog">
    <div className="segments">
      <button className={tab === 'github' ? 'active' : ''} aria-pressed={tab === 'github'} onClick={() => switchTab('github')}>
        <GitHub size={18}/> GitHub 仓库
      </button>
      <button className={tab === 'local' ? 'active' : ''} aria-pressed={tab === 'local'} onClick={() => switchTab('local')}>
        <FolderOpen size={18}/> 本地文件夹
      </button>
    </div>
    {tab === 'github' ?
      <form onSubmit={submit}>
        <label className="field">公开仓库或作品目录
          <input ref={link} spellCheck={false} autoCapitalize="none" autoComplete="off" value={address} disabled={busy}
            onChange={e => { setAddress(e.target.value); reset() }}
            placeholder="https://github.com/用户名/仓库名" required maxLength={2300} />
        </label>
        <div className="form-note import-examples">
          <span>也可输入「用户名/仓库名」</span>
          <button type="button" className="link" disabled={busy} onClick={() => {
            setAddress(novelExample); setRef(''); setPath(''); setAdvanced(false); reset(); link.current?.focus()
          }}>小说示例</button>
          <button type="button" className="link" disabled={busy} onClick={() => {
            setAddress(example); setRef(''); setPath(''); setAdvanced(false); reset(); link.current?.focus()
          }}>漫画示例</button>
          <button type="button" className="link" disabled={busy} onClick={() => {
            setAddress(videoExample); setRef(''); setPath(''); setAdvanced(false); reset(); link.current?.focus()
          }}>视频示例</button>
        </div>
        <p className="hint import-formats">支持漫画、小说和视频目录，也可粘贴 GitHub 上的清单、TXT 或 Markdown 链接。</p>
        <button type="button" className="advanced-toggle" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>
          <ChevronDown size={15}/> 分支与子目录{!advanced && (ref || path) ? '（已指定）' : '（可选）'}
        </button>
        {advanced && <div className="advanced">
          <label className="field">分支、标签或提交号<input value={ref} autoCapitalize="none" disabled={busy} placeholder="默认分支" maxLength={255} onChange={e => {setRef(e.target.value); reset()}}/></label>
          <label className="field">子目录<input value={path} autoCapitalize="none" disabled={busy} placeholder="例如 stories/book-1" maxLength={1024} onChange={e => {setPath(e.target.value); reset()}}/></label>
        </div>}
        {!choices.length && <button className="primary full" type="submit" disabled={busy || !address.trim()}>
          {busy ? <><Spinner/> 正在读取仓库…</> : <>打开阅读 <ArrowRight size={18}/></>}
        </button>}
      </form> :
      <div className="folder-picker">
        <input type="file" hidden multiple ref={input => {
          picker.current = input
          input?.setAttribute('webkitdirectory', '')
        }} onChange={e => {
          files.current = Array.from(e.currentTarget.files || [])
          e.currentTarget.value = ''
          if (files.current.length) { reset(); void load() }
        }}/>
        <FolderOpen size={40} strokeWidth={1.5}/>
        <strong>打开漫画、小说或视频</strong>
        <p>选择含图片、comic.json、novel.json 或 video.json 的文件夹。也可直接试读 UTF-8 的 TXT 或 Markdown 文件。</p>
        <button type="button" disabled={busy} className="primary" onClick={() => picker.current?.click()}>
          {busy ? <><Spinner/> 正在读取…</> : '选择文件夹'}
        </button>
        <input type="file" hidden accept=".txt,.md,.markdown" ref={textPicker} onChange={e=>{
          files.current=Array.from(e.currentTarget.files || [])
          e.currentTarget.value=''
          if (files.current.length) { reset(); void load() }
        }}/>
        <button type="button" disabled={busy} className="link single-story" onClick={()=>textPicker.current?.click()}>打开单本 TXT / Markdown</button>
      </div>}
    {choices.length > 0 && <div className="choices"><strong>发现多部作品，选择一个目录</strong>
      <div>{choices.map(dir => <button key={dir} disabled={busy} onClick={() => void load(dir)}>
        <FolderOpen size={17}/><span>{dir}</span><ChevronRight size={16}/>
      </button>)}</div>
    </div>}
    {error && <p role="alert" className="form-error">{error}</p>}
    {tab === 'github' && <p className="local-tip">私有仓库请先下载到本机，<button type="button" className="link" onClick={()=>switchTab('local')}>打开本地副本</button>。请勿输入令牌。</p>}
    <p className="privacy"><ShieldCheck size={16}/>{tab === 'github' ?
      '仅访问公开内容，书架和进度保存在此浏览器。' :
      '文件仅在此页面读取，不会上传，刷新后需重新选择。'}</p>
    <footer><button className="link" onClick={guide}><Sparkles size={16}/> 用 AI 发布漫画或小说 <ChevronRight size={15}/></button></footer>
  </Modal>
}
