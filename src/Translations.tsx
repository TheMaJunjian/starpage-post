import { printedText } from './transcript.ts'
import { transcript } from './guided.ts'
import { useRef } from 'react'
import { Check, ChevronDown, Languages, RefreshCw, ScanText, X } from 'lucide-react'
import { languageName, ORIGINAL, type LanguageInfo } from './editions.ts'
import { CopyButton, IconButton, Modal } from './ui.tsx'
import type { Edition, Page } from './model.ts'

declare const __TRANSLATE_PROMPT__: string
type Choices = {
  languages: LanguageInfo[]
  original?: string
  edition: Edition
  change: (variant: Edition) => void
  close: () => void
}
export function TranslationChoices({languages, original, edition, change, close}: Choices) {
  const prompt = useRef<HTMLTextAreaElement>(null)
  const more = useRef<HTMLDetailsElement>(null)
  return <Modal title="漫画翻译" close={close} variant="language-dialog">
    {languages.length > 0 ? <>
      <p>选择作者提供的语言版本。缺少翻译的页面会显示原图。</p>
      <div className="language-list">
        <button className={!edition.language ? 'active' : ''} aria-pressed={!edition.language} onClick={() => change(ORIGINAL)}>
          <span>原版</span>{original && <small>{languageName(original)}</small>}
          {!edition.language && <Check size={18}/>}
        </button>
        {languages.map(l => <button key={l.code} aria-pressed={edition.language === l.code}
          className={edition.language === l.code ? 'active':''} onClick={() => change({
            language: l.code, images: !!l.imageCount && (edition.images || !l.textCount),
          })}>
          <span lang={l.code}>{l.name}</span>
          <small>{[l.textCount && l.textCount + ' 页译文',l.imageCount && l.imageCount + ' 页译图',l.sceneCount && l.sceneCount + ' 处画内译文'].filter(Boolean).join(' · ')}</small>
          {edition.language === l.code && <Check size={18}/>}
        </button>)}
      </div>
    </> : <p>作者还没有为这部漫画添加翻译。可以把下方提示词交给能读取作品仓库的 AI，准备逐页译文、译图或画内文字翻译。</p>}
    <details ref={more} className="add-language" open={languages.length === 0 || undefined}>
      <summary>为作品添加翻译 <ChevronDown size={16}/></summary>
      <textarea readOnly aria-label="翻译提示词" ref={prompt} value={__TRANSLATE_PROMPT__}/>
    </details>
    <div className="modal-actions">
      <CopyButton text={__TRANSLATE_PROMPT__} label="复制翻译提示词" className="secondary" onFail={()=>{
        if (more.current) more.current.open = true
        prompt.current?.select()
      }}/>
    </div>
  </Modal>
}

type CaptionProps = {
  edition: Edition
  original?: string
  page: Page
  index: number
  failed: boolean
  translated: boolean
  openScene: () => void
  select: () => void
  change: (edition: Edition) => void
  retry: (src: string) => void
}
export function Caption({edition, page, original, index, failed, translated, select, change, retry, openScene}: CaptionProps) {
  const lang = edition.language
  const entry = page.translations?.[lang]
  const language = languageName(lang)
  const text=printedText(page,edition.language)||entry?.text || (entry?.lines && page.dialogue ? transcript(page.dialogue,entry.lines):'')
  const originalText=printedText(page)||page.text || (page.dialogue ? transcript(page.dialogue):'')
  return <aside className="caption" aria-label="逐页译文">
    <header>
      <button className="language-trigger" onClick={select} aria-label={'选择翻译语言，当前为 ' + language}>
        <Languages size={17}/><span lang={lang}>{language}</span><ChevronDown size={15}/>
      </button>
      {entry?.src && !failed &&
        <div className="art-switch">
          <button aria-pressed={!translated} onClick={()=>change({...edition,images:false})}>原图</button>
          <button aria-pressed={translated} onClick={()=>change({...edition,images:true})}>译图</button>
        </div>}
      <IconButton label="关闭翻译" onClick={()=>change(ORIGINAL)}><X size={17}/></IconButton>
    </header>
    <div className="caption-body" key={lang+':'+index} tabIndex={0} aria-live="polite">
      {failed && entry?.src && <div className="caption-error">
        译图未能加载，已显示原图。
        <button onClick={()=>retry(entry.src!)}><RefreshCw size={13}/>重试译图</button>
      </div>}
      {text ?
        <div className="caption-text">
          <div className="caption-label">第 {index + 1} 页 · 译文</div>
          <p lang={lang} dir="auto">{text}</p>
        </div> :
        <p className="caption-hint">{!entry ? '本页暂无翻译，已显示原图。' :
          translated ? '本页为作者提供的译图。' : entry.sceneText ? '本页未提供整页译文。' : '本页仅提供译图。'}</p>}
      {page.sceneText && <button className="scene-caption" onClick={openScene} aria-haspopup="dialog">
        <ScanText size={16}/>{translated?'查看画内文字':'可点原图中的文字'} · {page.sceneText.length} 处
      </button>}
      {originalText && <div className="caption-original">
        <div className="caption-label">原文</div>
        <p lang={original} dir="auto">{originalText}</p>
      </div>}
    </div>
  </aside>
}
