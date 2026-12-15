import { useRef, useState } from 'react'
import { ArrowUpRight, BookOpen, ChevronDown, Download, FolderOpen, Link2, Sparkles } from 'lucide-react'
import { example, parseRepo, PROJECT_URL, readerLink } from './sources.ts'
import { CopyButton } from './ui.tsx'
import { message, type RepoSource } from './model.ts'

declare const __PROMPT__: string
declare const __TRANSLATE_PROMPT__: string
const manifest = JSON.stringify({
  version: 1,
  title: '风的来信',
  cover: 'cover.webp',
  direction: 'ltr',
  mode: 'paged',
  chapters: [
    { title: '海风邮局', pages: ['ch01/001.webp','ch01/002.webp'] },
    { title: '灯塔之夜', pages: ['ch02/001.webp','ch02/002.webp'] },
  ],
}, null, 2)
function LinkBuilder({read}: {read: (s: RepoSource) => void}) {
  const [address, setAddress] = useState('')
  const [attempt, setAttempt] = useState(false)
  const result = useRef<HTMLInputElement>(null)
  let source: RepoSource | undefined
  let error = ''
  try { source = parseRepo(address) } catch (e) { error = message(e) }
  const link = source && readerLink(source)
  return <div className="guide-builder">
    <label className="field">GitHub 公开仓库或作品目录链接
      <input value={address} placeholder="https://github.com/用户名/仓库名" spellCheck={false}
        onChange={e => { setAddress(e.target.value); setAttempt(false) }} onBlur={() => setAttempt(true)}/>
    </label>
    {address && attempt && error && <p className="form-error">{error}</p>}
    {link && source ? <>
      <label className="field">读者链接<input ref={result} readOnly value={link} onFocus={e => e.currentTarget.select()}/></label>
      <p className="hint">链接根据地址生成，请在分享前打开并检查漫画内容。</p>
      <div className="guide-buttons">
        <button className="secondary" onClick={() => read(source)}><BookOpen size={17}/>试读</button>
        <CopyButton text={link} onFail={() => result.current?.select()}/>
      </div>
    </> : <button className="link" onClick={() => setAddress(example)}>用《风的来信》试一试</button>}
  </div>
}

export function Guide({add, read}: {add: () => void; read: (s: RepoSource) => void}) {
  const prompt = useRef<HTMLTextAreaElement>(null)
  const expanded = useRef<HTMLDetailsElement>(null)
  const [translate,setTranslate] = useState(false)
  const selected = translate ? __TRANSLATE_PROMPT__ : __PROMPT__
  return <main className="shell guide">
    <div className="guide-intro">
      <div>
        <span className="recommend"><Pen/>创作指南</span>
        <h1>把漫画分享给读者</h1>
        <p>把成稿放进公开的 GitHub 仓库，就能用漫匣生成阅读链接。无需搭建网站。</p>
        <div className="guide-buttons">
          <a href="./kit/manga-template.zip" className="primary" download><Download size={18}/>下载样例包</a>
          <a href={example} className="link" target="_blank" rel="noreferrer">查看样例仓库<ArrowUpRight size={16}/></a>
        </div>
      </div>
      <div className="guide-books" aria-hidden="true">
        {['neon', 'tanuki', 'wind'].map(id => <img key={id} src={'./samples/' + id + '/thumb.webp'} alt=""/>)}
      </div>
    </div>
    <article className="guide-step">
      <div className="step-num">01</div>
      <div>
        <h2>整理漫画图片</h2>
        <p>已有图片？按话分文件夹，按页码命名。漫匣会按数字顺序读取。需要自定义书名、封面或分卷时，在作品目录加一个 <code>comic.json</code>。</p>
        <section className="prompt-box">
          <div className="segments prompt-tabs">
            <button className={!translate ? 'active':''} aria-pressed={!translate} onClick={()=>setTranslate(false)}>整理仓库</button>
            <button className={translate ? 'active':''} aria-pressed={translate} onClick={()=>setTranslate(true)}>翻译漫画</button>
          </div>
          <div>
            <h3><Sparkles size={18}/>{translate ? '让 AI 帮你翻译' : '让 AI 帮你整理'}</h3>
            <p>{translate ? '让能读图的 AI 逐页整理对白和译文，也能接入你已有的译图。' : '把提示词发给能读取作品文件的 AI 助手，让它生成并核对清单。'}</p>
          </div>
          <CopyButton text={selected} label={translate ? '复制翻译提示词' : '复制 AI 提示词'} className="ink-button" onFail={() => {
            if (expanded.current) expanded.current.open = true
            prompt.current?.focus(); prompt.current?.select()
          }}/>
          <details ref={expanded}>
            <summary>查看完整提示词<ChevronDown size={16}/></summary>
            <textarea aria-label="AI 提示词" readOnly ref={prompt} value={selected}/>
            <a className="link" href={translate ? './kit/TRANSLATE_PROMPT.txt' : './kit/AI_PROMPT.txt'} download><Download size={15}/>下载文本</a>
          </details>
          {translate && <a className="link demo-translation" href="?sample=wind&ch=1&page=1&lang=en"><BookOpen size={16}/>试读中英对照版</a>}
        </section>
        <details className="manual">
          <summary>手动编写清单和目录<ChevronDown size={18}/></summary>
          <p>每部漫画一个目录。封面可以省略，默认使用第一页。图片路径相对于清单，文件名大小写需一致。</p>
          <pre>{'comic.json\ncover.webp\nch01/\n  001.webp\n  002.webp\nch02/\n  001.webp\n  002.webp'}</pre>
          <pre>{manifest}</pre>
          <p>支持 JPG、PNG、WebP、AVIF 和 GIF。日漫可将 <code>direction</code> 设为 <code>rtl</code>，条漫可将 <code>mode</code> 设为 <code>scroll</code>。</p>
          <div className="guide-buttons">
            <CopyButton text={manifest} label="复制示例清单" className="secondary"/>
            <a className="link" href={PROJECT_URL + '/blob/main/docs/format.md'} target="_blank" rel="noreferrer">完整格式说明<ArrowUpRight size={15}/></a>
          </div>
        </details>
      </div>
    </article>
    <article className="guide-step">
      <div className="step-num">02</div>
      <div>
        <h2>在本地试读，再发布成稿</h2>
        <p>在「打开仓库」中选择「本地文件夹」，检查顺序和缺页。然后打开「阅读设置 → 导出发布包」，填写书名、选择要发布的章节。浏览器会在本地打包清单、封面和选中的漫画页。</p>
        <p>检查后，将准备公开的文件推送到 GitHub 公开仓库。私有仓库里的草稿和创作记录请另行保留。</p>
        <button className="secondary" onClick={add}><FolderOpen size={17}/>打开本地文件夹</button>
      </div>
    </article>
    <article className="guide-step">
      <div className="step-num">03</div>
      <div>
        <h2><Link2 size={23}/>生成阅读链接</h2>
        <p>粘贴仓库、子目录或清单的 GitHub 地址。想分享某一页，可以在阅读器里点「分享」。</p>
        <LinkBuilder read={read}/>
      </div>
    </article>
  </main>
}
function Pen() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="m2 22 1-6L16 3l5 5L8 21zM18 1l5 5-1 1-5-5z"/>
  </svg>
}
