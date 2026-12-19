import { useEffect, useId, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from 'react'
import { BookOpen, Check, Copy, ImagePlus, LoaderCircle, X } from 'lucide-react'

export function GitHub({size = 20}: {size?: number}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 .7a11.6 11.6 0 0 0-3.67 22.6c.58.11.79-.25.79-.55v-2.16c-3.22.7-3.9-1.37-3.9-1.37-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.71.08-.71 1.17.08 1.78 1.2 1.78 1.2 1.04 1.77 2.72 1.26 3.39.96.1-.75.4-1.26.74-1.55-2.57-.29-5.27-1.28-5.27-5.73 0-1.26.45-2.3 1.2-3.11-.12-.3-.52-1.48.12-3.08 0 0 .98-.31 3.19 1.19a11 11 0 0 1 5.8 0c2.21-1.5 3.18-1.19 3.18-1.19.64 1.6.24 2.78.12 3.08.75.81 1.2 1.85 1.2 3.11 0 4.46-2.71 5.43-5.29 5.72.42.36.79 1.07.79 2.15l-.01 3.19c0 .31.21.67.8.55A11.6 11.6 0 0 0 12 .7Z"/>
  </svg>
}
export function IconButton({ label, children, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" aria-label={label} title={label} className={'icon-btn ' + className} {...props}>{children}</button>
}
export function Modal({title, children, close, action, variant = ''}: {
  title: string; children: ReactNode; close: () => void; action?:ReactNode; variant?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return <dialog ref={ref} className={'modal ' + variant} aria-labelledby={id}
    onCancel={e => { e.preventDefault(); e.stopPropagation(); close() }}
    onClick={e => { if (e.target === ref.current) close() }}>
    <div className="modal-inside">
      <header><h2 id={id}>{title}</h2>{action}<IconButton label="关闭" onClick={close}><X/></IconButton></header>
      {children}
    </div>
  </dialog>
}

export function Spinner() {
  return <LoaderCircle className="spin" aria-hidden="true" />
}
export function Cover({url, title, eager = false}: {url?: string; title: string; eager?: boolean}) {
  const [bad, setBad] = useState(false)
  const matte = useRef<HTMLCanvasElement>(null)
  if (bad || !url) return <div className="missing-cover"><BookOpen /><span>{title}</span></div>
  const responsive = url.startsWith('./samples/') && !url.includes('/wind-text/') && url.endsWith('/cover.webp')
  // Use a tiny, softly scaled copy behind covers that differ from the frame without fetching the image twice.
  function fillMargins(image: HTMLImageElement) {
    const canvas = matte.current
    if (!canvas) return
    const ratio = image.clientHeight ? image.clientWidth / image.clientHeight : 2/3
    canvas.hidden = Math.abs(image.naturalWidth / image.naturalHeight - ratio) < 0.01
    if (!canvas.hidden) canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height)
  }
  return <>
    <canvas ref={matte} className="cover-matte" width="12" height="18" aria-hidden="true" hidden/>
    <img className="cover" src={url} alt={title + ' 封面'} loading={eager ? 'eager' : 'lazy'} fetchPriority="low"
      srcSet={responsive ? url.replace('/cover.webp','/thumb.webp') + ' 320w, ' + url + ' 500w' : undefined}
      sizes={responsive ? '(max-width: 515px) 46vw, (max-width: 640px) 30vw, (max-width: 780px) 22vw, (max-width: 1340px) 17vw, 216px' : undefined}
      decoding="async" onLoad={e => fillMargins(e.currentTarget)} onError={() => setBad(true)} referrerPolicy="no-referrer" />
  </>
}
export function CopyButton({text, label = '复制链接', className = 'primary', onFail, onCopied}: {
  text: string; label?: string; className?: string; onFail?: () => void; onCopied?: () => void
}) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => {
    if (copied) {
      const id = setTimeout(() => setCopied(false), 2100)
      return () => clearTimeout(id)
    }
  }, [copied])
  useEffect(() => { setCopied(false); setError(false) }, [text])
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true); setError(false); onCopied?.()
    } catch {
      setError(true); onFail?.()
    }
  }
  return <button type="button" className={className} onClick={copy}>
    {copied ? <Check size={17}/> : <Copy size={17}/>}
    <span aria-live="polite">{copied ? '已复制' : error ? '请手动复制' : label}</span>
  </button>
}
export function Share({url, first, close, pitch, novel, video, postcard, locationLabel}: {locationLabel?:string; video?:boolean; novel?:boolean; postcard?:()=>void; url: string; first: string; close: () => void; pitch?:string}) {
  const [start, setStart] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const text = useRef<HTMLTextAreaElement>(null)
  const value = start ? first : url
  const invitation=pitch ? pitch+'\n'+value : ''
  return <Modal title={video?'分享视频':novel ? '分享小说' : pitch ? '分享漫画预告' : '分享漫画'} close={close} variant="share-dialog">
    {url !== first && <div className="segments">
      <button className={!start ? 'active' : ''} aria-pressed={!start} onClick={() => setStart(false)}>{novel||video ? '当前位置' : '当前页'}</button>
      <button className={start ? 'active' : ''} aria-pressed={start} onClick={() => setStart(true)}>{video?'从头观看':'从头阅读'}</button>
    </div>}
    <label className="field">{video?'观看链接':'阅读链接'}
      <input ref={input} type="text" readOnly value={value} onFocus={e => e.target.select()} />
    </label>
    {!!locationLabel&&!start&&!pitch&&<p className="hint share-place">{locationLabel}</p>}
    <p className="hint">{video?'打开链接后由对方点播，不会自动播放。':pitch?'对方会先看到电影简介。链接不包含你的阅读进度。':'收到链接的人可以直接打开阅读，无需登录。'}</p>
    {postcard && !start && <button className="postcard-entry secondary" onClick={postcard}>
      <ImagePlus size={18}/>制作漫画明信片
    </button>}
    {pitch && <label className="field film-invitation">推荐语和链接
      <textarea ref={text} readOnly value={invitation} onFocus={e=>e.currentTarget.select()}/>
    </label>}
    <div className="modal-actions">
      {typeof navigator.share === 'function' && <button className="secondary" onClick={() =>
        navigator.share({url:value,...(pitch?{text:pitch}:!start&&locationLabel?{text:locationLabel}:{})}).catch(() => input.current?.select())}>系统分享</button>}
      <CopyButton text={value} className={pitch?'secondary':'primary'} onFail={() => input.current?.select()}/>
      {pitch && <CopyButton text={invitation} label="复制推荐语" onFail={()=>text.current?.select()}/>}
    </div>
  </Modal>
}
