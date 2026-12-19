import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, ArrowUpRight, BookOpen, Check, ChevronDown, CircleAlert, CircleCheck, ClipboardCheck, CodeXml,
  Download, FileJson, FolderOpen, Languages, RotateCcw, ShieldCheck, Sparkles, Terminal, TriangleAlert,
} from 'lucide-react'
import { contactOptions } from './feedbackChannel.ts'
import { attributionNotice } from './attribution.ts'
import { inspectVideo, looksLikeVideo } from './videoChecks.ts'
import { inspectNovel, looksLikeNovel } from './novelChecks.ts'
import { inspectComic, locationOf, requiredLanguages, type Coverage, type Report, type Scope } from './checks.ts'
import {
  checkTarget, commandFor, folderTarget, repairRequest, repositoryTarget, roots, sourceFor, type Target,
} from './checkInputs.ts'
import { example, loadLocal, parseRepo, PROJECT_URL, readerLink, sourcePage } from './sources.ts'
import type { LibraryWork as Work } from './video.ts'
import { message, serialize } from './model.ts'
import { beacon, download, listedByKey, novels, samples, trailerDemo } from './library.ts'
import { languageName } from './editions.ts'
import { CopyButton, GitHub, Spinner } from './ui.tsx'
import './check.css'

const choices = [
  {kind:'local',name:'本地文件夹',Icon:FolderOpen},
  {kind:'repository',name:'公开仓库',Icon:GitHub},
  {kind:'manifest',name:'粘贴清单',Icon:FileJson},
] as const
const checks = {
  local:'文件只在当前浏览器内读取，不会上传。检查结束后可试读或试播。',
  repository:'核对公开仓库的清单、文件名和文件大小。不会下载正文、图片、视频或字幕。编码和文件内容请在本地检查。',
  manifest:'仅核对 JSON 格式、章节与翻译声明。核实文件请再选择作品目录。',
}
const policyNames: Record<Coverage,string> = {any:'译文或译图',text:'必须有译文',images:'必须有译图',scene:'每处画内文字都有译文'}
function ReportView({report,scopeNote,preview,previewing,url}:{
  report:Report;scopeNote:string;preview?:()=>void;previewing:boolean;url?:string
}) {
  const s=report.summary
  const unit=report.video?'集':report.novel?'章':'页'
  const count=report.video||report.novel?s.chapters:s.pages
  const [limit,setLimit]=useState(12)
  const [showPrompt,setShowPrompt]=useState(false)
  const prompt=useRef<HTMLTextAreaElement>(null)
  const [filter,setFilter]=useState('all')
  const issues=report.issues.filter(item=>filter==='all'||item.severity===filter)
  const success=report.ok && !s.warnings
  const repair=report.issues.length?repairRequest(report):''
  const title=!report.ok?'检查未通过':s.warnings?'检查通过，有提醒':report.scope==='manifest'?'清单格式通过':'检查通过'
  const Icon=success?CircleCheck:report.ok?TriangleAlert:CircleAlert
  const tone=success?'good':report.ok?'notice':'bad'
  return <section aria-label="检查报告" className={'check-result check-panel '+tone}>
    <div className="result-head">
      <div>
        <h2 aria-live="polite"><Icon size={24}/>{title}</h2>
        <p>{s.errors} 个错误　{s.warnings} 个提醒{report.strict && '　严格模式'}{report.release && '　发布目录检查'}</p>
      </div>
      <div className="result-actions">
        <button className="secondary" onClick={()=>download(JSON.stringify(report,null,2)+'\n',report.video?'video-report.json':report.novel?'novel-report.json':'comic-report.json')}>
          <Download size={16}/>下载 JSON 报告</button>
        {repair && <CopyButton className="ink-button" label="复制 AI 修复提示词" text={repair} onFail={()=>{
          setShowPrompt(true); requestAnimationFrame(()=>prompt.current?.select())
        }}/>}
        {!s.errors && preview && <button className="primary" disabled={previewing} onClick={preview}>
          {previewing?<Spinner/>:<BookOpen size={17}/>}预览{report.video?'视频':report.novel?'小说':'漫画'}</button>}
        {!s.errors && url && <a className="primary" href={url}><BookOpen size={17}/>打开{report.video?'视频':report.novel?'小说':'漫画'}</a>}
      </div>
    </div>
    {showPrompt && <textarea className="review-text" aria-label="AI 修复提示词" ref={prompt} readOnly value={repair}/>}
    <p className="result-note">{count?scopeNote:'请先修复清单，再核对素材和翻译。'}</p>
    {s.title && <div className="result-book">
      <h3>{s.title}</h3>
      {report.video?<p>动画短剧 · {s.chapters} 集{report.scope!=='manifest'&&' · 找到 '+s.checkedFiles+' 个文件'}</p>:report.novel?<p>小说 · {s.chapters} 章{report.scope!=='manifest' && ' · 找到 '+s.checkedFiles+' 个文件'}</p>:<p>{s.chapters} 话 · {s.pages} 页 · {s.transcripts} 页原文 · {s.images} 张引用图片
        {report.scope!=='manifest' && ' · 找到 '+s.checkedFiles+(s.audioFiles?' 个文件':' 张')}</p>}
        {report.media&&<div className="video-report"><p>{report.video?'分集':'漫画动画'} {report.media.items} · 作品内视频 {report.media.videoFiles} · 字幕文件 {report.media.subtitleFiles}
          {report.media.externalUnverified>0&&' · 外部直链 '+report.media.externalUnverified+' 个（未联网核实）'}</p>
          {report.media.languages.map(l=><p key={l.code}>{l.code} 字幕覆盖 {l.covered} / {report.media!.items}</p>)}
          <p>请试播确认能否解码，核对画面、声音、字幕与片段起止时间。</p></div>}
        {report.trailer && <p>漫画预告 · {report.trailer}。请人工核对上映资料、授权、片方声明、链接，以及每张画面和译文是否剧透。</p>}
        {report.sceneText && <p>画内文字 · {report.sceneText.pages} 页，共 {report.sceneText.regions} 处。请点原图核对位置、原文和译文。</p>}
        {report.attribution&&<p>{attributionNotice(report.attribution)}</p>}
        {report.reading && <p>作品导读 · {Object.values(report.reading).reduce((sum,n)=>sum+n,0)} 项。请试读揭晓位置、去向和跨版本对应关系。小说段号需要在本机选择正文文件才能核对。</p>}
        {report.printed&&<p>带字成稿 · {report.printed.pages} 页文字稿，{report.printed.entries} 步，{report.printed.regions} 个原字定位框，{report.printed.routes} 条作者路线。请在本地试读核对台词顺序与遮挡。</p>}
        {!!s.audioFiles&&<p>作者配音 · {s.audioFiles} 份音频。请试听台词、切格时机和停顿，核对公开授权。</p>}
        {report.guided && <p>分格与旁读 · {report.guided.panels} 格，{report.guided.dialoguePages} 页旁读，{report.guided.lines} 句，{report.guided.frames} 次换画，{report.guided.layers} 个图层。请核对公开范围和实际位置。</p>}
        {report.postcards && <p>漫画明信片 · 原图 {report.postcards.original} 页 · 译图 {report.postcards.translations} 张。请逐张确认作者同意读者摘图分享。</p>}
        {report.feedbackChannel && <p>读者反馈 · {contactOptions[report.feedbackChannel]}。请核对接收方式与公开授权，无需发送测试消息。</p>}
        {report.supportProviders && <p>支持作者 · {report.supportProviders.join('、')}。仅检查地址格式，发布前请打开主页核对收款人。</p>}
    </div>}
    {report.sceneText && report.sceneText.languages.length>0 && <div className="coverage">
      <h3><Languages size={18}/>画内文字翻译</h3>
      {report.sceneText.languages.map(l=><div className="language-stat" key={l.code}>
        <div><strong>{languageName(l.code)} <small>{l.code}</small></strong>
          <span>{l.translated} / {report.sceneText!.regions} 处 {l.missing ? '· 缺 '+l.missing+' 处':<Check size={15}/>}</span>
        </div>
        <progress value={l.translated} max={report.sceneText!.regions} aria-label={l.code+' 画内文字覆盖率'}/>
      </div>)}
      <p className="result-note">仅统计已标注的区域，和整页翻译分开计算。</p>
    </div>}
    {report.languages.length>0 && <div className="coverage">
      <h3><Languages size={18}/>翻译覆盖情况</h3>
      {report.languages.map(l=><div className="language-stat" key={l.code}>
        <div><strong>{languageName(l.code)} <small>{l.code}</small></strong>
          <span>{l.covered} / {count} {unit} {l.missing ? '· 缺 '+l.missing+' '+unit : <Check size={15}/>}</span>
        </div>
        <progress value={l.covered} max={count||1} aria-label={l.code+' 翻译覆盖率'}/>
        {!report.novel && <p>译文 {l.textPages} 页 · 译图 {l.imagePages} 页</p>}
      </div>)}
      <p className="result-note">{report.novel?'按清单统计章节译文，缺译时阅读器显示原文。':'按清单统计。每页有译文或译图即算覆盖，翻译内容和排字仍需人工校对。'}</p>
    </div>}
    {report.issues.length>0 && <div className="findings">
      <div className="findings-head"><h3>检查明细</h3>
        <select aria-label="筛选问题" value={filter} onChange={e=>{setLimit(12);setFilter(e.target.value)}}>
          <option value="all">全部问题</option><option value="error">错误</option><option value="warning">提醒</option>
        </select>
      </div>
      <ol>{issues.slice(0,limit).map((item,i)=><li key={i}>
        <div className="finding-title"><span className={'level '+item.severity}>{item.severity==='error'?'错误':'提醒'}</span>
          <strong>{locationOf(item,report.novel,report.video)||item.field||'作品'}</strong>
        </div>
        {item.path && <code>{item.path}</code>}
        <p>{item.message}</p>
        {item.suggestion && <p>建议使用 <code>{item.suggestion}</code></p>}
        {item.positions && <p className="finding-meta">
          {item.positions.slice(0,8).map(pos=>locationOf(pos,report.novel,report.video)).join('，')}{(item.missing??0)>8 && ' 等'}
        </p>}
        <p className="finding-meta">{locationOf(item,report.novel,report.video) && item.field ? item.field+' · ':''}{item.code}</p>
      </li>)}</ol>
      {!issues.length && <p className="result-note">没有符合条件的问题。</p>}
      {issues.length>limit && <button className="link" onClick={()=>setLimit(n=>n+30)}>查看更多问题<ChevronDown size={16}/></button>}
      {!!report.omitted && <p className="result-note">还有 {report.omitted} 项未列出，修复后请再次检查。</p>}
      <p className="result-note">修复提示词含前 50 项问题和相关文件名，不含图片、对白或正文。发给 AI 前请确认可以分享。</p>
    </div>}
    {url && !s.errors && <div className="checked-link">
      <label className="field">读者链接<input readOnly value={url} onFocus={e=>e.currentTarget.select()}/></label>
      <CopyButton text={url} className="secondary"/>
    </div>}
  </section>
}

type Props = {guide:()=>void; open:(book:Work)=>void}
export default function CheckPage({guide,open}:Props) {
  // Only prefill a known public listing. No network access until the creator starts the check.
  const listed=listedByKey.get(new URLSearchParams(location.search).get('book')||'')?.source
  const preset=listed?.kind==='github'?listed:undefined
  const suggested=preset?sourcePage(preset):''
  const [mode,setMode]=useState<Scope>(preset?'repository':'local')
  const [target,setTarget]=useState<Target>()
  const [dir,setDir]=useState('')
  const [address,setAddress]=useState(suggested)
  const [text,setText]=useState('')
  const [languages,setLanguages]=useState('')
  const [policy,setPolicy]=useState<Coverage>('any')
  const [strict,setStrict]=useState(false)
  const [releaseOnly,setReleaseOnly]=useState(()=>new URLSearchParams(location.search).get('release')==='1')
  const [requireTrailer,setRequireTrailer]=useState(()=>new URLSearchParams(location.search).get('trailer')==='1')
  const release=mode==='local' && releaseOnly
  const [decode,setDecode]=useState(true)
  const [error,setError]=useState('')
  const [report,setReport]=useState<Report>()
  const [busy,setBusy]=useState('')
  const [previewing,setPreviewing]=useState(false)
  const [progress,setProgress]=useState<number>()
  const picker=useRef<HTMLInputElement>(null)
  const task=useRef<AbortController|null>(null)
  const results=useRef<HTMLDivElement>(null)
  useEffect(()=>()=>task.current?.abort(),[])
  useEffect(()=>{
    if (report && results.current) {
      results.current.focus({preventScroll:true})
      results.current.scrollIntoView({block:'start',behavior:'instant'})
    }
  },[report])
  function reset() {
    task.current?.abort()
    setError('');setReport(undefined);setBusy('');setProgress(undefined);setPreviewing(false)
  }
  function tab(next:Scope) {
    if (next===mode) return
    reset();setTarget(undefined);setDir('');setMode(next)
  }
  const dirs=target && !release?roots(target):[]
  async function run(folder?:Target) {
    reset()
    const job=new AbortController()
    task.current=job
    const signal=job.signal
    setBusy('正在检查清单…')
    try {
      const settings={strict,release,requireTrailer,required:requiredLanguages(languages,policy)}
      if (mode==='manifest') {
        setReport((looksLikeVideo(text)?inspectVideo:looksLikeNovel(text)?inspectNovel:inspectComic)({...settings,scope:'manifest',text}).report)
        return
      }
      let source=folder||target
      if (mode==='repository') {
        setBusy('正在读取仓库目录…')
        source=await repositoryTarget(preset && suggested===address?preset:parseRepo(address),signal)
      }
      if (!source || signal.aborted) return
      setTarget(source)
      const options=release?[]:roots(source)
      let current=folder?'':dir
      if (options.length===1) current=options[0]
      else if (!options.length) current=''
      else if (folder || !target || !options.includes(current)) {
        setDir(options[0])
        return
      }
      setDir(current)
      const report=await checkTarget(source,current,{...settings,signal,decode,progress:(done,total)=>{
        if (signal.aborted) return
        setProgress(done/Math.max(1,total))
        setBusy('正在检查文件 '+done+' / '+total)
      }})
      if (!signal.aborted) setReport(report)
    } catch(e) {
      if (!signal.aborted) setError(message(e))
    } finally {
      if (!signal.aborted) {setBusy(''); setProgress(undefined)}
    }
  }
  async function preview(infer=false) {
    if (target?.kind!=='local') return
    const job=new AbortController()
    task.current=job
    setPreviewing(true);setError('')
    try {
      const book=await loadLocal(target.files,dir)
      if (job.signal.aborted) book.release?.()
      else if (infer && 'comic' in book) {download(serialize(book.comic));book.release?.()}
      else open(book)
    } catch(e) {if(!job.signal.aborted) setError(message(e))}
    finally {if(!job.signal.aborted) setPreviewing(false)}
  }
  const note=mode==='manifest'?'只检查了清单内容，尚未核实引用文件。':mode==='repository'?
    '依据 GitHub 文件树检查路径和文件大小，未下载正文、图片、视频或字幕。': report?.video?'已在本地检查引用文件、视频文件头和 WebVTT 时间轴。':report?.novel?'已在本地检查章节编码、正文内容是否为空、译文路径和封面。':
    '在本地核对清单、路径、文件大小和图片文件头。'+(decode?'同时尝试逐张解码。':'未解码图片。')+
    (release?'已核对浏览器提供的目录文件。请另行确认图片元数据、文字和画面都可以公开。':'')
  const missing=report?.issues.some(item=>item.code==='missing_manifest')
  let command=''
  try {
    command=commandFor({video:report?.video,novel:report?.novel,required:requiredLanguages(languages,policy),strict,release,requireTrailer})
  } catch { /* The form displays language errors on submission. Never interpolate unvalidated flags. */ }
  return <main className="shell checker">
    <button className="link check-back" onClick={guide}><ArrowLeft size={16}/>发布指南</button>
    <div className="check-title">
      <div><h1>发布前检查</h1><p>核对漫画或小说的清单、文件路径和翻译进度。</p></div>
      <a className="secondary" href={report?.video?"./kit/check-video.mjs":report?.novel?"./kit/check-novel.mjs":"./kit/check-comic.mjs"} download><Download size={17}/>下载命令行工具</a>
    </div>
    <section className="check-panel check-form" aria-label="选择检查内容">
      <div className="segments check-tabs">
        {choices.map(({kind,name,Icon})=><button key={kind} className={kind===mode?'active':''} aria-pressed={kind===mode}
          onClick={()=>tab(kind)}><Icon size={17}/>{name}</button>)}
      </div>
      {mode==='local' && <>
        <input type="file" hidden multiple ref={el=>{picker.current=el;el?.setAttribute('webkitdirectory','')}}
          onChange={e=>{
            const files=Array.from(e.currentTarget.files||[])
            e.currentTarget.value=''
            if (!files.length) return
            const fresh=folderTarget(files)
            setTarget(fresh);setDir('');void run(fresh)
          }}/>
        <div className="local-check">
          <div className="check-symbol" aria-hidden="true"><FolderOpen size={44} strokeWidth={1.5}/><CircleCheck size={21}/></div>
          <div><h2>{target?.title||'选择作品目录'}</h2>
            <p>{target?'修改文件后，请重新选择文件夹。':'选择含 comic.json、novel.json 或 video.json 及对应文件的文件夹。'}</p></div>
          <button className={target?'secondary':'primary'} disabled={!!busy} onClick={()=>picker.current?.click()}>
            {target?'重新选择':'选择文件夹'}</button>
        </div>
      </>}
      {mode==='repository' && <div className="field">
        <span><label htmlFor="check-url">GitHub 公开仓库或作品目录</label><button className="link" type="button"
          onClick={()=>{reset();setAddress(requireTrailer?PROJECT_URL+'/tree/main/public/samples/fog':example);setTarget(undefined);setDir('')}}>填入示例</button></span>
        <input id="check-url" value={address} autoCapitalize="none" autoComplete="off" spellCheck={false}
          placeholder="用户名/仓库名，或粘贴 GitHub 文件夹链接" maxLength={2300}
          onChange={e=>{reset();setAddress(e.target.value);setTarget(undefined);setDir('')}}
          onKeyDown={e=>{if(e.key==='Enter' && address.trim() && !busy)void run()}}/>
      </div>}
      {mode==='manifest' && <div className="field">
        <span><label htmlFor="check-json">清单内容</label>
          {!requireTrailer && <button type="button" className="link" onClick={()=>{
            reset();setText(JSON.stringify({version:1,...novels[1].novel},null,2))
          }}>小说示例</button>}{!requireTrailer&&<button type="button" className="link" onClick={()=>{
            reset();setText(JSON.stringify({version:1,...beacon.video},null,2))
          }}>视频示例</button>}<button type="button" className="link"
          onClick={()=>{reset();setText(serialize((requireTrailer ? trailerDemo : samples[0]).comic))}}>
          {requireTrailer?'填入预告示例':'填入翻译示例'}</button></span>
        <textarea className="review-text" id="check-json" value={text} spellCheck={false}
          placeholder='{"title":"我的漫画","chapters":[{"pages":["ch01/001.webp"]}]}'
          onChange={e=>{reset();setText(e.target.value)}}/>
      </div>}
      <div className="check-note"><ShieldCheck size={16}/><span>{checks[mode]}</span></div>
      {mode==='local' && <div className="release-check">
        <label><input type="checkbox" checked={releaseOnly} onChange={e=>{reset();setDir('');setReleaseOnly(e.target.checked)}}/>
          检查独立发布目录</label>
        <p>{release ? '请选择直接包含 comic.json、novel.json 或 video.json 的成稿文件夹。多余文件或清单字段会报错。浏览器可能遗漏隐藏文件，完整检查可使用下方命令。' :
          '发布前启用，可发现未写入清单的草稿、笔记等文件。'}</p>
      </div>}
      <div className="release-check">
        <label><input type="checkbox" checked={requireTrailer} onChange={e=>{reset();setRequireTrailer(e.target.checked)}}/>
          要求漫画预告资料</label>
        {requireTrailer && <p>必须有 trailer 和电影简介。检查上映字段格式，实际档期、剧透及授权需人工核实。</p>}
      </div>
      {dirs.length>1 && <label className="field check-dirs">
        发现 {dirs.length} 部作品，请选择要检查的目录
        <select value={dir} onChange={e=>{reset();setDir(e.target.value)}}>
          {dirs.map(item=><option key={item} value={item}>{item||'仓库根目录'}</option>)}
        </select>
      </label>}
      {dirs.length===1 && dir && <p className="check-path">作品目录　{dir}</p>}
      <details className="check-settings">
        <summary><span><Languages size={17}/>翻译要求与检查选项</span><ChevronDown size={16}/></summary>
        <div className="check-fields">
          <label className="field">要求完整的语言（可选）
            <input placeholder="例如 en, ja, zh-Hant" autoCapitalize="none" spellCheck={false} maxLength={180}
            value={languages} onChange={e=>{reset();setLanguages(e.target.value)}}/>
          </label>
          <label className="field">每页需要提供
            <select value={policy} onChange={e=>{reset();setPolicy(e.target.value as Coverage)}}>
              {Object.entries(policyNames).map(([value,name])=><option key={value} value={value}>{name}</option>)}
            </select>
          </label>
        </div>
        <p>{policy==='scene'?'填写语言后，所有标注的招牌、菜单等都须有该语言的译文。仅适用于漫画和预告。':'视频按集检查字幕，小说按章、漫画按页检查。留空时允许分批翻译。指定语言后，缺译将计为错误。'}</p>
        {mode==='local' && <label><input type="checkbox" checked={decode} onChange={e=>{reset();setDecode(e.target.checked)}}/>
          在本机逐张解码，检查损坏图片</label>}
        <label><input type="checkbox" checked={strict} onChange={e=>{reset();setStrict(e.target.checked)}}/>
          严格模式（有提醒也不通过）</label>
      </details>
      {error && <div className="form-error" role="alert">{error}</div>}
      {busy ? <div className="check-busy"><span role="status"><Spinner/>{busy}</span>
        {progress!==undefined && <progress value={progress} max={1} aria-label="检查进度"/>}
        <button className="link" onClick={reset}>取消检查</button></div> :
        (mode!=='local'||target) && <div className="check-submit">
          <button className="primary" disabled={mode==='repository'?!address.trim():mode==='manifest'?!text.trim():false}
            onClick={()=>void run()}>{report?<RotateCcw size={17}/>:<ClipboardCheck size={17}/>}{report?'重新检查':'开始检查'}</button>
        </div>}
    </section>
    <div ref={results} tabIndex={-1} className="report-slot">
      {report && <ReportView report={report} scopeNote={note} previewing={previewing}
        preview={target?.kind==='local'?()=>void preview():undefined}
        url={target?.kind==='repository'?readerLink(sourceFor(target,dir)):undefined}/>}
      {missing && !release && target?.kind==='local' && <div className="infer-note">
        <button className="secondary" disabled={previewing} onClick={()=>void preview(true)}><Sparkles size={16}/>生成参考清单</button>
        <p>按现有图片顺序生成，保存为 comic.json 后再检查。翻译信息需要补充。</p>
      </div>}
    </div>
    <section className="cli-help">
      <h2><Terminal size={19}/>让 AI 在作品目录检查</h2>
      <p>{release?'将脚本放在发布目录的上一级，在发布目录中运行。':'在作品目录运行下载的单文件脚本。'}命令会跟随上方检查选项更新。脚本只读本地文件，不联网。</p>
      {command?<pre><code>{command}</code></pre>:<p className="form-error">请检查语言代码再生成命令。</p>}
      <div>{command && <CopyButton text={command} className="link" label="复制命令"/>}
        <a className="link" href={report?.video?"./kit/check-video.mjs":report?.novel?"./kit/check-novel.mjs":"./kit/check-comic.mjs"} download><CodeXml size={16}/>下载脚本</a>
        <a className="link" href={PROJECT_URL+'/blob/main/docs/check.md'} target="_blank" rel="noreferrer">使用说明<ArrowUpRight size={15}/></a>
        {report?.video?<a className="link" href="?view=guide#video">获取视频提示词<ArrowUpRight size={15}/></a>:report?.novel?<a className="link" href="?view=guide#novel">获取小说提示词<ArrowUpRight size={15}/></a>:
          <button className="link" onClick={guide}>获取 AI 提示词<ArrowUpRight size={15}/></button>}
      </div>
      <p>准备更新或已发布的作品，可以让 AI 比较本地快照，或按指定的公开链接验收。</p>
      <div>
        <a className="link" href="./kit/RELEASE_PROMPT.txt" target="_blank" rel="noreferrer">增量与验收提示词<ArrowUpRight size={15}/></a>
        <a className="link" href="./kit/release-review.mjs" download><CodeXml size={16}/>下载验收工具</a>
      </div>
    </section>
  </main>
}
