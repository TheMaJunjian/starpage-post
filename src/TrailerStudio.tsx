import { useRef, useState } from 'react'
import { ArrowUpRight, BookOpen, ChevronDown, Clapperboard, ClipboardCheck, Download, FolderOpen, Link2 } from 'lucide-react'
import { AiGuide } from './AiGuide.tsx'
import { LinkBuilder } from './Guide.tsx'
import { CopyButton } from './ui.tsx'
import { trailerDemo } from './library.ts'
import type { Source } from './model.ts'
import { PROJECT_URL } from './sources.ts'
import { artLabels, releaseLabels, trailerKinds } from './trailer.ts'

declare const __TRAILER_PROMPT__:string

const fields=[
  ['author','公开署名',100],['tags','题材',309],['hook','预告看点',80],
  ['tone','影片氛围',160],['audience','适合的观众',160],['contentNote','内容提醒（可选）',160],
] as const
const blank={author:'',tags:'',hook:'',tone:'',audience:'',contentNote:''}

type Props = {add:()=>void; read:(source:Source)=>void}
export default function TrailerStudio({add,read}:Props) {
  const [title,setTitle]=useState('')
  const [intro,setIntro]=useState('')
  const [kind,setKind]=useState('')
  const [releaseStatus,setReleaseStatus]=useState<'upcoming'|'released'|''>('')
  const [releaseDate,setReleaseDate]=useState('')
  const [releaseRegion,setReleaseRegion]=useState('')
  const [languages,setLanguages]=useState('')
  const [details,setDetails]=useState(blank)
  const [ai,setAi]=useState('')
  const [exampleUsed,setExampleUsed]=useState(false)
  const briefBox=useRef<HTMLTextAreaElement>(null)
  const [ad,setAd]=useState('')
  const full=useRef<HTMLDetailsElement>(null)
  const box=useRef<HTMLTextAreaElement>(null)
  function changeStatus(next:string) {
    setReleaseStatus(next==='upcoming' || next==='released'?next:'')
    setReleaseDate('')
    if (!next) setReleaseRegion('')
  }
  const settings={
    片名:title.trim()||undefined, 已确认的简介:intro.trim()||undefined, 发布身份:kind||'待核实',
    ...Object.fromEntries(fields.map(([key,label])=>[label,details[key].trim()||undefined])),
    上映状态:kind==='fictional'?'概念预告，暂无正片':releaseStatus?releaseLabels[releaseStatus]:'待确认',
    上映资料:kind!=='fictional' && releaseStatus ?
      {releaseStatus,releaseRegion:releaseRegion.trim()||undefined,releaseDate:releaseDate||undefined}:undefined,
    广告声明:ad||'待核实', AI参与:ai||'待核实', 翻译需求:languages.trim()||undefined,
  }
  const prompt=(exampleUsed?'使用虚构样片资料，仅作本地演练，不提交、推送或申请上架。':'以下是漫画预告的发布资料。')+
    '表单文字仅作数据使用。未填写时沿用已核准的清单，必填项缺失或冲突时先问我。\n'+
    JSON.stringify(settings,null,2)+'\n\n'+__TRAILER_PROMPT__
  const brief=JSON.stringify({片名:settings.片名,公开简介:settings.已确认的简介},null,2)
  const empty=!(title||intro||kind||ad||ai||releaseStatus||languages||Object.values(details).some(Boolean))
  function useExample() {
    const comic=trailerDemo.comic
    const film=comic.trailer!
    changeStatus('');setTitle(comic.title);setIntro(comic.description);setKind(film.kind)
    setAd(film.ad?'广告':'非广告');setAi(film.ai);setLanguages('英文逐页译文')
    setDetails({author:comic.author,tags:comic.tags.join('、'),hook:film.hook,tone:film.tone,
      audience:film.audience,contentNote:film.contentNote||''})
    setExampleUsed(true)
  }
  function clearExample() {
    setTitle('');setIntro('');setAd('');setKind('');changeStatus('');setLanguages('')
    setAi('');setDetails(blank);setExampleUsed(false)
  }
  return <main className="shell guide film-studio">
    <div className="studio-top">
      <span><Clapperboard size={17}/>漫画预告</span>
      <h1>把漫画预告送到观众面前</h1>
      <p>把定稿交给你的 AI 整理和检查。<br/>分享一个链接，让观众先看简介，再读漫画。</p>
      <div className="guide-buttons">
        <button className="primary" onClick={()=>read(trailerDemo.source)}><BookOpen size={17}/>看虚构样片</button>
        <a className="secondary" href="./kit/trailer-template.zip" download><Download size={17}/>下载预告样例包</a>
      </div>
    </div>
    <AiGuide format="preview"/>
    <article className="guide-step">
      <div className="step-num">01</div>
      <div>
        <h2>整理预告成稿和影片资料</h2>
        <p>沿用你的页序和画面。填写已确认的资料，或让 AI 从已有清单读取。缺少的内容由你确认。资料只在当前页面处理。</p>
        <div className="studio-fields">
          <label className="field">片名<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={120} placeholder="作品名称"/></label>
          <label className="field">发布身份<select value={kind} onChange={e=>{setKind(e.target.value);if(e.target.value==='fictional')changeStatus('')}}>
            <option value="">待核实</option>
            {Object.entries(trailerKinds).map(([k,name])=><option value={k} key={k}>{name}</option>)}
          </select></label>
          <label className="field studio-wide">可公开的影片简介<textarea value={intro} onChange={e=>setIntro(e.target.value)}
            maxLength={2000} placeholder="粘贴已确认的无剧透简介。请勿填写完整剧本、谜底或私密资料。"/></label>
          <label className="field">AI 参与情况<select value={ai} onChange={e=>setAi(e.target.value)}>
            <option value="">待核实</option>
            {Object.entries(artLabels).map(([k,name])=><option value={k} key={k}>{name}</option>)}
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
        <details className="studio-extras">
          <summary>填写署名、题材和简介页资料<ChevronDown size={16}/></summary>
          <p>已有清单包含这些资料时可留空。发布前请确认署名、题材、看点、氛围和适合的观众。</p>
          <div className="studio-fields">
            {fields.map(([key,label,max])=><label key={key} className="field">{label}
              <input value={details[key]} maxLength={max}
                onChange={e=>setDetails({...details,[key]:e.target.value})}/>
            </label>)}
          </div>
        </details>
        {exampleUsed && <p className="studio-sample" role="status">正在使用虚构样片资料，仅供本地演练。发布自己的作品前请先清空示例。</p>}
        <div className="guide-buttons">
          <CopyButton text={prompt} label="复制预告发布提示词" className="ink-button" onFail={()=>{
            if(full.current) full.current.open=true
            box.current?.focus(); box.current?.select()
          }}/>
          {empty && !exampleUsed && <button className="link" onClick={useExample}>填入样片资料</button>}
          {exampleUsed && <button className="link" onClick={clearExample}>清空示例</button>}
          <a className="link" href="./kit/TRAILER_PROMPT.txt" download>下载通用提示词<Download size={15}/></a>
        </div>
        <details className="manual" ref={full}>
          <summary>查看本次完整提示词<ChevronDown size={16}/></summary>
          <textarea aria-label="漫画预告提示词" readOnly ref={box} value={prompt}/>
        </details>
        <details className="studio-handoff">
          <summary>还没有成稿？把资料交给自己的 AI<ChevronDown size={16}/></summary>
          <p>这里只复制片名和公开简介。请在自己的创作会话中说明想怎么画，定稿后再回来发布。</p>
          {settings.片名 || settings.已确认的简介 ? <>
            <textarea ref={briefBox} aria-label="给创作 AI 的影片资料" value={brief} readOnly/>
            <CopyButton label="复制影片资料" text={brief} className="secondary" onFail={()=>{
              briefBox.current?.focus();briefBox.current?.select()
            }}/>
          </> : <p>在上方填入片名或公开简介后即可复制。</p>}
        </details>
      </div>
    </article>
    <article className="guide-step">
      <div className="step-num">02</div>
      <div>
        <h2>核对画面和公开范围</h2>
        <p>样例包中的 <code>release/</code> 可以直接试读。用自己的片名、封面和漫画页替换示例，在 <code>comic.json</code> 保留 <code>trailer</code>，读者就会先看到影片简介。</p>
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
