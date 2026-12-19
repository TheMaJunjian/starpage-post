import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, BookOpen, Clapperboard, Crosshair, ChevronDown, ClipboardCheck, Download, FolderOpen, Globe2, Heart, Link2, LockKeyhole, MessageSquarePlus, Sparkles } from 'lucide-react'
import { SupportFields } from './SupportPanel.tsx'
import { supportFromFields, type SupportLinks } from './support.ts'
import type { LibraryWork as Work } from './video.ts'
import { example, novelExample, videoExample, parseRepo, PROJECT_URL, readerLink } from './sources.ts'
import { CopyButton } from './ui.tsx'
import { inboxUrl } from './postman.ts'
import { downloadBlob } from './library.ts'
import { message, sourceKey, type RepoSource } from './model.ts'
import { AiGuide, GuidedCopy } from './AiGuide.tsx'
import { SceneLesson } from './SceneLesson.tsx'
import ListingCheck from './ListingCheck.tsx'
import type { Collection } from './listingPreview.ts'
import { VideoGuide } from './VideoGuide.tsx'
import { FirstListing } from './FirstListing.tsx'
import { CreditBuilder } from './CreditFields.tsx'

const NovelGuide=lazy(()=>import('./NovelGuide.tsx'))

declare const __PROMPT__: string
declare const __ART_PREP_PROMPT__: string
declare const __LITE_PROMPT__: string
declare const __TRANSLATE_PROMPT__: string
const manifest = JSON.stringify({
  version: 1,
  title: '风的来信',
  language: 'zh-Hans',
  cover: 'cover.webp',
  direction: 'ltr',
  mode: 'paged',
  chapters: [
    { title: '海风邮局', pages: [{
      src:'ch01/001.webp',text:'小满在海岛上送信。\n咦？',
      translations:{
        en:{text:'Xiaoman delivers mail on an island.\nHuh?',src:'translations/en/ch01/001.webp'},
        ja:'小満は島で手紙を配っている。\nあれ？',
      },
    },'ch01/002.webp'] },
    { title: '灯塔之夜', pages: ['ch02/001.webp','ch02/002.webp'] },
  ],
}, null, 2)
export function LinkBuilder({read, trailer=false, novel=false, video=false}: {novel?:boolean;video?:boolean; read: (s: RepoSource) => void; trailer?:boolean}) {
  const [address, setAddress] = useState('')
  const [attempt, setAttempt] = useState(false)
  const [collection,setCollection]=useState<Collection>()
  const [picked,pick]=useState('')
  const [isTrailer,confirmTrailer]=useState(false)
  const result = useRef<HTMLInputElement>(null)
  let source: RepoSource | undefined
  let error = ''
  try {
    const item=parseRepo(address)
    if(video&&(item.novel||/\/comic\.json$/.test(address.trim()))||novel&&item.video||trailer&&item.video)
      throw Error('请核对清单与本次选择的作品形式。')
    source=video?{...item,video:true}:novel?{...item,novel:true}:item
  }catch(e){error=message(e)}
  if(collection) source=collection.paths.find(s=>sourceKey(s)===picked)
  const link = source && readerLink(source)
  const explicit=/\/(?:comic|novel|video)\.json$/i.test(address.trim().split(/[?#]/)[0])
  const browse=collection||explicit?undefined:video?'video':novel?'novel':trailer?'comic':'all'
  const format=source?.video||video?'video':source?.novel||novel?'novel':trailer||isTrailer?'preview':'comic'
  return <div id="listing"><div className="guide-builder">
    <p className="hint">每本一份清单，漫画和预告用 comic.json，小说用 novel.json，视频用 video.json。同库多本可填父目录，点「检查能否上架」逐本选择。</p>
    <label className="field">GitHub 公开仓库或作品目录链接
      <input value={address} placeholder="https://github.com/用户名/仓库名" spellCheck={false}
        onChange={e => { setAddress(e.target.value); setAttempt(false); setCollection(undefined); pick(''); confirmTrailer(false) }} onBlur={() => setAttempt(true)}/>
    </label>
    {address && attempt && error && <p className="form-error">{error}</p>}
    {collection&&<div className="listing-collection">
      <label className="field">选择本次上架的作品
        <select value={picked} onChange={e=>{pick(e.target.value);confirmTrailer(false)}}>
          <option value="">找到 {collection.paths.length} 份作品清单，请选择</option>
          {collection.paths.map(s=><option key={sourceKey(s)} value={sourceKey(s)}>
            {[s.path,s.video?'video.json':s.novel?'novel.json':'comic.json'].filter(Boolean).join('/')}
          </option>)}
        </select>
      </label>
      <p className="hint" role="status">每次只检查并提交一本。其他作品可以稍后单独选择。</p>
    </div>}
    {link && source ? <>
      <label className="field">读者链接<input ref={result} readOnly value={link} onFocus={e => e.currentTarget.select()}/></label>
      <p className="hint">链接根据地址生成，请在分享前打开并检查作品内容。</p>
      <div className="guide-buttons">
        <button className="secondary" onClick={() => read(source)}><BookOpen size={17}/>{source.video?'试播':'试读'}</button>
        <CopyButton text={link} onFail={() => result.current?.select()}/>
      </div>
      <ListingCheck source={source} key={sourceKey(source)} browse={browse} collection={collection}
        discovered={setCollection} confirmTrailer={confirmTrailer}/>
  </> : !collection&&<button className="link" onClick={() => setAddress(video?videoExample:novel ? novelExample : trailer ? PROJECT_URL+'/tree/main/public/samples/fog' : example)}>
      用《{video?'灯塔来信':novel?'借星人':trailer?'雾里多了一站':'风的来信'}》试一试
    </button>}
  </div>
  <CreditBuilder/>
  {(!collection||source)&&<FirstListing key={source?sourceKey(source):'generic'} source={source}
    format={format}/>}
  </div>
}

export default function Guide({add, read, check, preview}: {preview:(work:Work)=>void; add: () => void; read: (s: RepoSource) => void; check:()=>void}) {
  const [novel,setNovel]=useState(()=>location.hash==='#novel')
  const [video,setVideo]=useState(()=>location.hash==='#video')
  function switchFormat(next:boolean,screen=false) {
    setVideo(screen)
    setNovel(next)
    history.replaceState(history.state,'',location.pathname+location.search+(screen?'#video':next?'#novel':''))
    window.scrollTo(0,0)
  }
  const prompt = useRef<HTMLTextAreaElement>(null)
  const expanded = useRef<HTMLDetailsElement>(null)
  const [translate,setTranslate] = useState(false)
  const [languages,setLanguages]=useState('')
  const [chapters,setChapters]=useState('')
  const [release,setRelease]=useState('')
  const [destination,setDestination]=useState('')
  const [profiles,setProfiles]=useState<SupportLinks>({})
  const {links,problem}=supportFromFields(profiles)
  const fragment=links?'"support": '+JSON.stringify(links,null,2):''
  const snippet=useRef<HTMLTextAreaElement>(null)
  const artPrompt=useRef<HTMLTextAreaElement>(null)
  const artBox=useRef<HTMLDetailsElement>(null)
  const supportBox=useRef<HTMLDetailsElement>(null)
  useEffect(()=>{
    const reveal=()=>{
      setNovel(location.hash==='#novel')
      setVideo(location.hash==='#video')
      if (location.hash==='#feedback') {
        const feedback=document.querySelector<HTMLDetailsElement>('details#feedback')
        if (feedback) {feedback.open=true;feedback.scrollIntoView({block:'start'})}
      }
      if (location.hash==='#support' && supportBox.current) {
        supportBox.current.open=true
        supportBox.current.scrollIntoView({block:'start'})
      }
      if (location.hash==='#printed'||location.hash==='#dialogue'||location.hash==='#ai'||location.hash==='#scene-text') document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'start'})
      if (location.hash==='#catalog'||location.hash==='#listing') {
        const entry=document.getElementById(location.hash.slice(1))
        const section=location.hash==='#listing'?entry?.closest('.guide-step'):entry
        section?.scrollIntoView({block:'start'})
      }
    }
    reveal()
    window.addEventListener('hashchange',reveal)
    return ()=>window.removeEventListener('hashchange',reveal)
  },[])
  let target:RepoSource|undefined
  try { if (destination.trim()) target=parseRepo(destination) } catch { /* Inline feedback below. */ }
  const settings=[
    chapters.trim() && '本次处理范围为 '+chapters.trim()+'。',
    languages.trim() && '本次翻译需求为 '+languages.trim()+'。',
    release.trim() && '允许公开的内容仅限于 '+release.trim()+'。处理范围内其余内容只保留在本地。此范围不代表推送授权。',
    links && '请在公开版清单顶层按我填写的地址配置作者赞助主页。发布前列出目标主页供我核对。仅使用这一组地址 '+JSON.stringify({support:links})+'。',
    target && '目标公开作品仓库为 '+target.repo+'，使用'+(target.ref==='HEAD'?'默认分支':'分支 '+target.ref)+'，作品放在'+(target.path?'目录 '+target.path:'仓库根目录')+'。推送以我明确授权的范围为准。',
  ].filter(Boolean).join('\n')
  const selected = (settings?settings+'\n\n':'')+(translate ? __TRANSLATE_PROMPT__ : __PROMPT__)
  return <main className="shell guide">
    <div className="guide-switch segments" role="group" aria-label="发布形式">
      <button aria-pressed={!novel&&!video} className={!novel&&!video?'active':''} onClick={()=>switchFormat(false)}>发布漫画</button>
      <button aria-pressed={novel} className={novel?'active':''} onClick={()=>switchFormat(true)}>发布小说</button>
      <button aria-pressed={video} className={video?'active':''} onClick={()=>switchFormat(false,true)}>发布视频</button>
    </div>
    {video?<VideoGuide check={check}><LinkBuilder read={read} video/></VideoGuide>:novel ? <Suspense fallback={<p role="status">正在打开小说发布工具…</p>}>
      <NovelGuide preview={preview} check={check}><LinkBuilder read={read} novel/></NovelGuide>
    </Suspense> : <>
    <div className="guide-intro comic-intro">
      <div>
        <span className="recommend"><Pen/>发布指南</span>
        <h1>把漫画分享给读者</h1>
        <p>你决定作品怎么画。AI 按授权整理和发布，星页邮局负责阅读和分发。<a className="link" href="#listing">直接准备首次上架</a></p>
        <div className="guide-buttons">
          <a href="#ai" className="primary"><Sparkles size={17}/>交给我的 AI</a>
          <a href="./kit/manga-template.zip" className="link" download><Download size={17}/>下载样例包</a>
          <button className="link" onClick={check}><ClipboardCheck size={17}/>发布前检查</button>
          <a className="link" href="#dialogue"><BookOpen size={17}/>逐格与旁读</a>
          <a className="link" href="?view=updates"><Sparkles size={17}/>上架作品更新</a>
          <a className="link" href="?view=studio"><Clapperboard size={17}/>发布漫画预告</a>
          <a className="link" href="#feedback" onClick={()=>{document.getElementById('feedback')?.setAttribute('open','')}}><MessageSquarePlus size={17}/>接收反馈</a>
          <a className="link" href="#support" onClick={()=>{if(supportBox.current) supportBox.current.open=true}}><Heart size={17}/>接收打赏</a>
        </div>
      </div>
      <div className="guide-books" aria-hidden="true">
        {['neon', 'tanuki', 'wind'].map(id => <img key={id} src={'./samples/' + id + '/thumb.webp'} alt=""/>)}
      </div>
    </div>
    <AiGuide/>
    <article className="guide-step">
      <div className="step-num">01</div>
      <div>
        <h2>整理漫画图片</h2>
        <p>已有公开图片可以保留原来的文件名和目录。在作品目录加一份 <code>comic.json</code>，按原作顺序列出图片，填好署名、简介和题材，就能检查是否可以上架。只想试读时，也可以直接打开按话和页码整理的图片目录。</p>
        <section className="prompt-box">
          <div className="segments prompt-tabs">
            <button className={!translate ? 'active':''} aria-pressed={!translate} onClick={()=>setTranslate(false)}>整理仓库</button>
            <button className={translate ? 'active':''} aria-pressed={translate} onClick={()=>setTranslate(true)}>翻译漫画</button>
          </div>
          <div>
            <h3><Sparkles size={18}/>{translate ? '为已有作品补充翻译' : '让 AI 整理、翻译并检查作品'}</h3>
            <p>{translate ? '让能读图的 AI 整理对白、招牌和菜单译文，也能接入已有的译图。' : '包含可选翻译、发布检查和阅读链接。需要 AI 记住后续维护约定时，另行告诉它。'}</p>
          </div>
          <CopyButton text={selected} label={translate ? '复制翻译提示词' : '复制 AI 提示词'} className="ink-button" onFail={() => {
            if (expanded.current) expanded.current.open = true
            prompt.current?.focus(); prompt.current?.select()
          }}/>
          <details className="custom-prompt">
            <summary>填写翻译需求与发布目标（可选）<ChevronDown size={16}/></summary>
            <div>
              <label className="field">章节范围
                <input value={chapters} onChange={e=>setChapters(e.target.value)} maxLength={100} placeholder="例如 第 1 至 3 话"/>
              </label>
              <label className="field">翻译需求
                <input value={languages} onChange={e=>setLanguages(e.target.value)} maxLength={160} placeholder="例如 英语、日语，已有英文译图"/>
              </label>
              <label className="field">允许公开的内容
                <input value={release} onChange={e=>setRelease(e.target.value)} maxLength={400} autoComplete="off" placeholder="例如 第 1 话前 8 页和英文译文，不含译图"/>
              </label>
              <label className="field">准备发布到哪个公开作品仓库
                <input value={destination} onChange={e=>setDestination(e.target.value)} maxLength={2300}
                  autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="用户名/仓库名，或作品目录地址"/>
              </label>
            </div>
            {destination.trim() && !target && <p className="form-error" role="alert">地址无法识别，已从提示词中排除。请检查仓库或文件夹链接。</p>}
            <p>填写的内容会加入提示词，网页不会提交文件。只填写公开仓库地址，请勿输入令牌。</p>
          </details>
          <details ref={expanded}>
            <summary>查看完整提示词<ChevronDown size={16}/></summary>
            <textarea aria-label="AI 提示词" readOnly ref={prompt} value={selected}/>
            {settings ? <button className="link" onClick={()=>downloadBlob(new Blob([selected],{type:'text/plain;charset=utf-8'}),
              translate?'TRANSLATE_PROMPT.txt':'AI_PROMPT.txt')}><Download size={15}/>下载文本</button> :
              <a className="link" href={translate ? './kit/TRANSLATE_PROMPT.txt' : './kit/AI_PROMPT.txt'} download><Download size={15}/>下载文本</a>}
          </details>
          {translate && <a className="link demo-translation" href="?sample=wind&ch=1&page=1&lang=en"><BookOpen size={16}/>试读中英对照版</a>}
        </section>
        <SceneLesson/>
        <p>已有动画时，可只关联原稿中的一格或一句。<a className="link" href="?sample=tide&ch=1&page=1&focus=panels&cue=dawn">试播《纸船的回信》第二格</a> · <a className="link" href="#video">查看视频发布说明</a></p>
        <section id="dialogue"  className="guided-example" aria-labelledby="guided-heading">
          <div className="guided-intro">
            <a className="guided-cover" href="?sample=ferry&ch=1&page=1" aria-label="打开旁读样例">
              <img loading="lazy" src="./samples/ferry/pier.webp" alt="黄昏码头，阿宁看见了林舟" width="764" height="508"/>
            </a>
            <div>
              <span className="guided-kicker">可选阅读方式 · AI 辅助创作</span>
              <h3 id="guided-heading">用《明早的船》试试旁读</h3>
              <p><a className="link" href="?sample=ferry&ch=1&page=1&focus=linked&cue=boat">体验逐格配音</a>，点「播放配音」听两幕共 9 句。千问 Qwen3-TTS 1.7B 在本地合成了两位角色和旁白的声音。想替一个角色说话，停在那句点「试配」。</p>
              <p>作者标出画格后，整页底部会出现「聚焦」。试试<a className="link" href="?sample=ferry&ch=1&page=1&focus=spotlight&cue=dusk">整页聚焦</a>，点当前格继续，点其他格跳转。想放大时点「逐格」。</p>
              <div className="guide-buttons">
                <a className="ink-button" href="?sample=ferry&ch=1&page=1"><BookOpen size={16}/>试读旁读版</a>
                <a className="link" href="?sample=ferry&ch=1&page=1&focus=panels&cue=dusk">逐格看原页</a>
                <a className="link" href="?sample=ferry&ch=1&page=1&focus=linked&cue=boat">逐句跟读</a>
              </div>
            </div>
          </div>
          <div className="pace-examples" id="printed">
            <h4>已有带字漫画和剧本</h4>
            <p>在《风的来信》三张成稿上试试「原图逐句」。点句听读，跟着原气泡看译文。无需无字图。节选含结局。</p>
            <div className="guide-buttons">
              <a className="secondary" href="?sample=printed&ch=1&page=1">整页试读</a>
              <a className="secondary" href="?sample=printed&ch=1&page=2&focus=transcript&cue=mine&lang=en&images=0">试读原字与译文</a>
              <a className="link" href="./kit/PRINTED_PROMPT.txt" target="_blank" rel="noreferrer">给 AI 的带字成稿教程<ArrowUpRight size={15}/></a>
              <a className="link" href="./kit/printed-template.zip" download><Download size={15}/>下载教学包</a>
            </div>
          </div>
          <div className="pace-examples">
            <h4>先看原画，再点出对白</h4>
            <p>同一话，三张画、五句对白。点画面逐句读，末句后再点一下收起气泡。可在「设置 → 阅读节奏」切回快速跟读。</p>
            <div className="guide-buttons">
              <a className="secondary" href="?sample=ferry&ch=1&page=1&focus=linked&pace=art">一页多格</a>
              <a className="secondary" href="?sample=ferry-pages&ch=1&page=1&focus=dialogue&pace=art">一格一页</a>
            </div>
          </div>
          <p>把教程交给 AI，按成稿原有的排版整理。带字图可标出画格，搭配剧本即可原图逐句。有无字画和原台词时也可做动态旁读，不用另备开场图或收尾图。</p>
          <div className="guide-buttons">
            <GuidedCopy/>
            <a className="secondary" href="?view=coordinates"><Crosshair size={16}/>标注画格与气泡</a>
            <a href="./kit/dialogue-template.zip" className="secondary" download><Download size={16}/>下载旁读教学包</a>
            <a className="link" href="./kit/GUIDED_PROMPT.txt" target="_blank" rel="noreferrer">AI 旁读教程<ArrowUpRight size={15}/></a>
            <a className="link" href="./kit/DUBBING_PROMPT.txt" target="_blank" rel="noreferrer">AI 配音接入教程<ArrowUpRight size={15}/></a>
            <a className="link" href="./samples/ferry/comic.json" target="_blank" rel="noreferrer">示例清单<ArrowUpRight size={15}/></a>
            <a className="link" href={PROJECT_URL+'/blob/main/docs/dialogue.md'} target="_blank" rel="noreferrer">旁读格式说明<ArrowUpRight size={15}/></a>
          </div>
          <div className="pace-examples">
            <h4>同一封信，换一种读法</h4>
            <p>打开《风的来信》，点顶部的「阅读工具」和「此处导读」。可以细看信封，也可以跳到小说写这封信的那一段。普通作品无需另做标注。</p>
            <div className="guide-buttons">
              <a className="secondary" href="?sample=wind&ch=1&page=2">看漫画原页</a>
              <a className="secondary" href="?sample=wind-text&ch=1&p=9">读小说同一幕</a>
              <a className="link" href="./kit/READING_PROMPT.txt" target="_blank" rel="noreferrer">AI 导读教程<ArrowUpRight size={15}/></a>
            </div>
          </div>
          <details className="guide-support" ref={artBox}>
            <summary>开画前可选 · 让创作 AI 保留素材<ChevronDown size={17}/></summary>
            <p>这份提示词只帮助创作者提前保留需要的本地素材。已经定稿的作品可以直接使用上方的发布提示词。</p>
            <textarea readOnly ref={artPrompt} aria-label="素材保留提示词" value={__ART_PREP_PROMPT__}/>
            <div className="guide-buttons">
              <CopyButton className="ink-button" text={__ART_PREP_PROMPT__} label="复制素材保留提示词"
                onFail={()=>{if(artBox.current) artBox.current.open=true;artPrompt.current?.select()}}/>
              <a className="link" href={PROJECT_URL+'/blob/main/docs/art-prep.md'} target="_blank" rel="noreferrer">开画前指南<ArrowUpRight size={15}/></a>
            </div>
          </details>
        </section>
        <details className="guide-support" id="feedback">
          <summary>接收漫画和预告的读者反馈<ChevronDown size={18}/></summary>
          <p>读者从「设置」或「目录」点「反馈问题」，草稿会带当前页、阅读链接和已有的画格或对白编号。默认可复制，或在作品仓库确认提交公开 Issue。仓库无需开放 Issues 也能上架。</p>
          <p>想改用公开邮箱、表单或关闭作品反馈，可在「导出发布包 → 读者反馈」选择，或请你的 AI 配置清单顶层的 <code>feedback</code>。作者同意后再公开地址。阅读器故障会转给星页邮局。</p>
          <p>漫画和预告可在上架时单独申请<a className="link" href={inboxUrl} target="_blank" rel="noreferrer">星页公开收件箱<ArrowUpRight size={14}/></a>。读者登录 GitHub 提交后，来信和账号立即公开。维护者逐条审核，通过后星页邮差会在原帖 @ 作者。免登录演练只在本机检查，不会寄出。<a className="link" href={PROJECT_URL+'/blob/main/docs/postman.md'} target="_blank" rel="noreferrer">星页邮差说明<ArrowUpRight size={14}/></a></p>
          <p><a className="link" href="?sample=ferry&ch=1&page=1&focus=spotlight&cue=hesitate">在第 2 格试到预览<ArrowUpRight size={14}/></a>　<a className="link" href={PROJECT_URL+'/blob/main/docs/format.md#读者反馈'} target="_blank" rel="noreferrer">设置与隐私<ArrowUpRight size={14}/></a></p>
        </details>
        <details className="guide-support" id="support" ref={supportBox}>
          <summary><Heart size={17}/>让读者支持作者（可选）<ChevronDown size={16}/></summary>
          <p>先在爱发电或 Ko-fi 建立并确认自己的赞助主页。读者可在作品详情、章节目录和读完后点「支持作者」，自行前往该平台。星页邮局不经手资金、不抽成，费用与结算以相应平台为准。</p>
          <SupportFields fields={profiles} change={setProfiles}/>
          {links && <>
            <p>以下字段已加入上方 AI 提示词。手动编辑时，把它加到 <code>comic.json</code> 顶层的 <code>title</code> 旁，字段间用英文逗号分隔。</p>
            <textarea ref={snippet} aria-label="作者赞助字段" readOnly value={fragment} spellCheck={false}/>
            <div className="guide-buttons">
              <CopyButton text={fragment} label="复制赞助字段" className="secondary" onFail={()=>snippet.current?.select()}/>
              <CopyButton text={selected} label="复制含主页的提示词" className="ink-button" onFail={()=>{
                if (expanded.current) expanded.current.open=true
                prompt.current?.focus();prompt.current?.select()
              }}/>
            </div>
          </>}
          {problem && <p>当前赞助地址未加入提示词。请先修正地址。</p>}
          <p>也可以直接在「阅读设置 → 导出发布包」填写。请在发布前核对收款人，并如实说明作品使用 AI 的情况。<a className="link" href={PROJECT_URL+'/blob/main/docs/support.md'} target="_blank" rel="noreferrer">收款与费用说明<ArrowUpRight size={14}/></a></p>
        </details>
        <details className="guide-support">
          <summary>允许读者制作漫画明信片（可选）<ChevronDown size={18}/></summary>
          <p>读者可以选同页一至三格，分享带书名、作者和阅读二维码的图片。默认关闭。用「导出发布包」选择公开署名并分别填写原图和译图的授权页码，或请 AI 只为指定图片添加 <code>"postcard": true</code>。</p>
          <p><a className="link" href="?sample=wind&ch=1&page=1">试读后点「分享漫画」<ArrowUpRight size={14}/></a>　<a className="link" href={PROJECT_URL+'/blob/main/docs/format.md#漫画明信片'} target="_blank" rel="noreferrer">授权示例<ArrowUpRight size={14}/></a></p>
        </details>
        <details className="manual">
          <summary>手动编写清单和目录<ChevronDown size={18}/></summary>
          <p>每部漫画一个目录。封面可以省略，默认使用第一页。图片路径相对于清单，文件名大小写需一致。</p>
          <pre>{'comic.json\ncover.webp\nch01/\n  001.webp\n  002.webp\nch02/\n  001.webp\n  002.webp\ntranslations/en/ch01/\n  001.webp'}</pre>
          <pre>{manifest}</pre>
          <p>有文字翻译时填入 <code>translations</code>。只有译文可以直接写字符串，已有排好字的译图再填对应的 <code>src</code>。未翻译的页继续使用原图路径。</p>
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
        <h2>只发布选中的成稿</h2>
        <div className="guide-release">
          <section>
            <h3><LockKeyhole size={17}/>私有创作库</h3>
            <p>保留原稿、草稿、生成提示词和未校对的翻译。将作品下载或克隆到本机，通过「本地文件夹」试读，无需向星页邮局提供令牌。</p>
          </section>
          <section>
            <h3><Globe2 size={17}/>独立公开库</h3>
            <p>只放选定的成稿和新清单。任何人都能查看和下载公开库里的文件，包括清单没有列出的内容。请勿公开原仓库或复制它的 Git 历史。</p>
          </section>
        </div>
        <p>本地试读时，打开「阅读设置 → 导出发布包」。选好章节、页码和要公开的译文或译图，核对后下载 ZIP。默认只做一份适合阅读的 WebP，原稿留在本地。需要让读者切换画质时，选「双画质 WebP」并下载两个包。</p>
        <p>把 ZIP 解压到新空目录，用<a className="link" href="?view=check&release=1">发布目录检查</a>核对多余文件、缺图和翻译。确认后，把解压出的文件放入<a className="link" href="https://github.com/new" target="_blank" rel="noreferrer">另建的公开仓库<ArrowUpRight size={14}/></a>，无需为它启用 Pages。</p>
        <div className="guide-buttons">
          <button className="primary" onClick={check}><ClipboardCheck size={17}/>检查漫画</button>
          <button className="secondary" onClick={add}><FolderOpen size={17}/>打开本地文件夹</button>
          <a href={example} className="link" target="_blank" rel="noreferrer">查看样例仓库<ArrowUpRight size={16}/></a>
        </div>
      </div>
    </article>
    <article className="guide-step">
      <div className="step-num">03</div>
      <div>
        <h2><Link2 size={23}/>生成阅读链接与上架</h2>
        <p>粘贴仓库、子目录或清单的 GitHub 地址。想分享某一页，可以在阅读器里点「分享」。</p>
        <LinkBuilder read={read}/>
      </div>
    </article>
    <article className="guide-step" id="catalog">
      <div className="step-num">04</div>
      <div>
        <h2>让 AI 压缩并发布到你的仓库</h2>
        <p>把下面的提示词交给负责发布的 AI，告诉它成稿位置和允许公开的范围。新作默认一份 WebP。已发布原图的作品可以只补充省流分支。星页邮局不会写入你的仓库。</p>
        <div className="guide-buttons">
          <CopyButton text={__LITE_PROMPT__} label="复制压缩发布提示词" className="ink-button"/>
          <a className="link" href="./kit/LITE_PROMPT.txt" target="_blank" rel="noreferrer">查看完整压缩提示词<ArrowUpRight size={16}/></a>
          <a className="secondary" href="./kit/compress-comic.mjs" download><Download size={16}/>下载压缩工具</a>
          <a className="link" href={PROJECT_URL+'/blob/main/docs/compression.md'} target="_blank" rel="noreferrer">省流版教程<ArrowUpRight size={15}/></a>
        </div>
        <h3>让读者在书城发现作品</h3>
        <p>成稿交给 AI，选「发布并上架」。作品已经公开时，任何人都可以提交 comic.json、novel.json 或 video.json 的 GitHub 文件链接。通过检查后会自动收录，处理结果回到原帖。</p>
        <p>署名从清单读取，封面与正文留在原仓库。自动收录不会开通提醒或进入首页推荐。作品仓库无需开启 Issues。<a className="link" href="?view=updates">作品更新清单</a>。</p>
        <div className="guide-buttons">
          <a className="primary" href="#listing">检查作品清单<ArrowUpRight size={16}/></a>
          <a className="link" href={PROJECT_URL+'/issues/new?template=listing.yml'} target="_blank" rel="noreferrer">人工申请上架、更新或撤回<ArrowUpRight size={16}/></a>
          <a className="link" href={PROJECT_URL+'/blob/main/docs/catalog.md'} target="_blank" rel="noreferrer">收录与下架说明<ArrowUpRight size={15}/></a>
        </div>
      </div>
    </article>
    </>}
  </main>
}
function Pen() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="m2 22 1-6L16 3l5 5L8 21zM18 1l5 5-1 1-5-5z"/>
  </svg>
}
