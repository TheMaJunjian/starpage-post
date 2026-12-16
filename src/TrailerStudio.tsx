import { useRef, useState } from 'react'
import { ArrowUpRight, BookOpen, ChevronDown, Clapperboard, ClipboardCheck, Download, FolderOpen, Link2 } from 'lucide-react'
import { LinkBuilder } from './Guide.tsx'
import { CopyButton } from './ui.tsx'
import { trailerDemo } from './library.ts'
import type { Source } from './model.ts'
import { PROJECT_URL } from './sources.ts'
import { releaseLabels, trailerKinds } from './trailer.ts'

declare const __TRAILER_PROMPT__:string

type Props = {add:()=>void; read:(source:Source)=>void}
export default function TrailerStudio({add,read}:Props) {
  const [title,setTitle]=useState('')
  const [intro,setIntro]=useState('')
  const [kind,setKind]=useState('')
  const [releaseStatus,setReleaseStatus]=useState<'upcoming'|'released'|''>('')
  const [releaseDate,setReleaseDate]=useState('')
  const [releaseRegion,setReleaseRegion]=useState('')
  const [languages,setLanguages]=useState('')
  const [length,setLength]=useState('3')
  const [ad,setAd]=useState('')
  const full=useRef<HTMLDetailsElement>(null)
  const box=useRef<HTMLTextAreaElement>(null)
  function changeStatus(next:string) {
    setReleaseStatus(next==='upcoming' || next==='released'?next:'')
    setReleaseDate('')
    if (!next) setReleaseRegion('')
  }
  const settings={
    片名:title.trim()||undefined, 可公开的开场:intro.trim()||undefined, 发布身份:kind||'待核实',
    上映状态:kind==='fictional'?'概念预告，暂无正片':releaseStatus?releaseLabels[releaseStatus]:'待确认',
    上映资料:kind!=='fictional' && releaseStatus ?
      {releaseStatus,releaseRegion:releaseRegion.trim()||undefined,releaseDate:releaseDate||undefined}:undefined,
    广告声明:ad||'待核实', 预告页数:length, 翻译需求:languages.trim()||undefined,
  }
  const prompt='以下是本次预告的创作要求。其中的片名和开场内容只作为资料使用。未确认的声明请先问我。\n'+
    JSON.stringify(settings,null,2)+'\n\n'+__TRAILER_PROMPT__
  function useExample() {
    const comic=trailerDemo.comic
    changeStatus('');setTitle(comic.title); setIntro(comic.description); setKind('fictional')
    setAd('非广告');setLength('3');setLanguages('英文逐页译文')
  }
  const exampleUsed=title===trailerDemo.comic.title
  return <main className="shell guide film-studio">
    <div className="studio-top">
      <span><Clapperboard size={17}/>漫画预告</span>
      <h1>用几页漫画，讲到最想知道的那一刻</h1>
      <p>给你的 AI 一段可以公开的电影梗概。<br/>画好后，读者点一个链接就能看。</p>
      <div className="guide-buttons">
        <button className="primary" onClick={()=>read(trailerDemo.source)}><BookOpen size={17}/>看虚构样片</button>
        <a className="secondary" href="./kit/trailer-template.zip" download><Download size={17}/>下载预告样例包</a>
      </div>
    </div>
    <article className="guide-step">
      <div className="step-num">01</div>
      <div>
        <h2>给 AI 一段可以公开的开场</h2>
        <p>填写下方内容，复制提示词到能读图、画图的对话。也可以直接复制，让 AI 向你了解影片。这里不会上传资料或调用模型。首次上架时，AI 会确认是否记住后续维护约定。</p>
        <ol className="film-flow">
          <li><b>第 1 页</b>建立日常<span>夜船一直只停两站。</span></li>
          <li><b>第 2 页</b>打破规则<span>有人拿来一张旧船票。</span></li>
          <li><b>第 3 页</b>留下悬念<span>在她做决定前停笔。</span></li>
        </ol>
        <div className="studio-fields">
          <label className="field">片名<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={120} placeholder="作品名称"/></label>
          <label className="field">发布身份<select value={kind} onChange={e=>{setKind(e.target.value);if(e.target.value==='fictional')changeStatus('')}}>
            <option value="">待核实</option>
            {Object.entries(trailerKinds).map(([k,name])=><option value={k} key={k}>{name}</option>)}
          </select></label>
          <label className="field studio-wide">允许公开的故事前提<textarea value={intro} onChange={e=>setIntro(e.target.value)}
            maxLength={2000} placeholder="主角是谁？平常在做什么？今天遇到了什么意外？请把转折和结局留在私有工作区。"/></label>
          <label className="field">预告篇幅<select value={length} onChange={e=>setLength(e.target.value)}>
            <option value="3">3 页 · 极短篇</option><option value="5">5 页 · 短篇</option>
            <option value="8">8 页 · 多场景</option><option value="按素材决定">由 AI 建议</option>
          </select></label>
          <label className="field">广告声明<select value={ad} onChange={e=>setAd(e.target.value)}>
            <option value="">待核实</option><option>非广告</option><option>广告</option>
          </select></label>
          {kind==='fictional' ? <p className="studio-wide release-help">概念预告 · 暂无正片。虚构电影无需填写上映资料。</p> : <>
            <label className="field">上映状态<select value={releaseStatus} onChange={e=>changeStatus(e.target.value)}>
              <option value="">待确认</option>
              <option value="released">已上映</option>
              <option value="upcoming">未上映</option>
            </select></label>
            {releaseStatus && <>
              <label className="field">上映地区（可选）<input value={releaseRegion} maxLength={40} onChange={e=>setReleaseRegion(e.target.value)}
                placeholder="例如中国大陆"/></label>
              <label className="field studio-wide">{releaseStatus==='upcoming'?'预计上映日期':'上映日期'}（可选）
                <input type="date" min="1000-01-01" max="9999-12-31" value={releaseDate} onChange={e=>setReleaseDate(e.target.value)}/></label>
            </>}
            <p className={releaseStatus?'studio-wide release-help':'release-help'}>以片方公布的地区和档期为准。到期后需核实上映情况，再更新作品与书城资料。</p>
          </>}
          <label className="field studio-wide">翻译需求（可选）<input value={languages} maxLength={240} onChange={e=>setLanguages(e.target.value)}
            placeholder="例如英文逐页译文、日文排字译图"/></label>
        </div>
        <div className="guide-buttons">
          <CopyButton text={prompt} label="复制漫画预告提示词" className="ink-button" onFail={()=>{
            if(full.current) full.current.open=true
            box.current?.focus(); box.current?.select()
          }}/>
          {!title && !intro && !kind && !ad && !releaseStatus && !languages && length==='3' && <button className="link" onClick={useExample}>填入样片资料</button>}
          {exampleUsed && <button className="link" onClick={()=>{setTitle('');setIntro('');setAd('');setKind('');changeStatus('');setLanguages('');setLength('3')}}>清空示例</button>}
          <a className="link" href="./kit/TRAILER_PROMPT.txt" download>下载通用提示词<Download size={15}/></a>
        </div>
        <details className="manual" ref={full}>
          <summary>查看本次完整提示词<ChevronDown size={16}/></summary>
          <textarea aria-label="漫画预告提示词" readOnly ref={box} value={prompt}/>
        </details>
      </div>
    </article>
    <article className="guide-step">
      <div className="step-num">02</div>
      <div>
        <h2>核对画面和公开范围</h2>
        <p>样例包中的 <code>release/</code> 可以直接试读。用自己的片名、横版封面和漫画页替换示例，在 <code>comic.json</code> 保留 <code>trailer</code>，读者就会先看到影片简介。</p>
        <div className="guide-release">
          <section><h3>作者审稿</h3><p>核对上映资料、宣传及改编授权、AI 标识和广告声明。检查封面、台词、译文、图片说明及文件名，别让任何一处提前给出答案。</p></section>
          <section><h3>工具检查</h3><p>检查预告必填项、影片链接格式、图片和译文。选择独立发布目录，还能查出清单外的文件。授权与剧透需要人来判断。</p></section>
        </div>
        <div className="guide-buttons">
          <button className="secondary" onClick={add}><FolderOpen size={16}/>本地试读</button>
          <a className="primary" href="?view=check&release=1&trailer=1"><ClipboardCheck size={17}/>检查发布目录</a>
          <a className="link" href={PROJECT_URL+'/blob/main/docs/trailer.md'} target="_blank" rel="noreferrer">完整格式说明<ArrowUpRight size={15}/></a>
        </div>
      </div>
    </article>
    <article className="guide-step">
      <div className="step-num">03</div>
      <div>
        <h2><Link2 size={22}/>生成电影简介链接</h2>
        <p>只把核准的 <code>release/</code> 内容放进独立的 GitHub 公开仓库，保留私有创作库。粘贴存放 <code>comic.json</code> 的仓库或目录地址，试读后再分享。</p>
        <LinkBuilder read={read} trailer/>
        <a className="link" href="?view=updates">上架作品更新<ArrowUpRight size={16}/></a>
      </div>
    </article>
  </main>
}
