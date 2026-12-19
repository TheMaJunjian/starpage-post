import { creditText } from './attribution.ts'
import { CreditFields } from './CreditFields.tsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck, Download, ShieldCheck } from 'lucide-react'
import { imagePaths, message, type Book } from './model.ts'
import { chapterLabel, downloadBlob } from './library.ts'
import { byteLabel } from './lite.ts'
import { PROJECT_URL } from './sources.ts'
import { createPackages, pageIndices, prepareVolume, type OutputFormat, type ReleaseOptions, type TranslationSelection, type Volume } from './publish.ts'
import { availableLanguages, languageName } from './editions.ts'
import { IconButton, Modal, Spinner } from './ui.tsx'
import { SupportFields, SupportSummary } from './SupportPanel.tsx'
import { contactOptions, readFeedback, type Contact } from './feedbackChannel.ts'
import { supportFromFields, type SupportLinks } from './support.ts'
import { trailerLabel } from './trailer.ts'
import './publish.css'
import { createCbz } from './publish.ts'

function Review({volume}: {volume:Volume}) {
  const {comic, data, images, format, bytes} = volume
  const list = useMemo(()=>imagePaths(comic),[comic])
  const [index,setIndex] = useState(0)
  const [failed,setFailed] = useState(false)
  const preview = useRef<HTMLImageElement>(null)
  const current = list[index]
  useEffect(()=>{
    const url = URL.createObjectURL(images.get(current)!)
    const image = preview.current!
    image.src = url
    return ()=>{ image.removeAttribute('src'); URL.revokeObjectURL(url) }
  },[current,images])
  const languages = useMemo(()=>availableLanguages(comic),[comic])
  const pageCount = comic.chapters.reduce((n,ch)=>n+ch.pages.length,0)
  const pages=comic.chapters.flatMap(ch=>ch.pages)
  const guided=pages.filter(p=>p.dialogue)
  const scenes=pages.reduce((n,p)=>n+(p.sceneText?.length||0),0)
  const panels=pages.reduce((n,p)=>n+(p.panels?.length||0),0)
  const cards=comic.chapters.flatMap((chapter,i)=>chapter.pages.flatMap((page,j)=>{
    const names=Object.entries(page.translations??{}).filter(([,art])=>art.postcard).map(([name])=>name+' 译图')
    if (page.postcard) names.unshift('原图')
    return names.length?['第 '+(i+1)+' 话第 '+(j+1)+' 页（'+names.join('、')+'）']:[]
  }))
  const size = byteLabel(bytes)
  const show = (n:number) => { setIndex(n); setFailed(false) }
  return <div className="release-review">
    <h3>{comic.title}{comic.author && <small>　{comic.author}</small>}</h3>
    {creditText(comic)&&<p>{creditText(comic)}</p>}
    {comic.trailer && <p>漫画预告 · {trailerLabel(comic.trailer)}</p>}
    <p>{comic.chapters.length} 话 · {pageCount} 页 · {list.length} 张图片 · 1 份清单</p>
    <p>{languages.map(l=>[l.name,l.textCount ? l.textCount+' 页译文':'',l.imageCount ? l.imageCount+' 页译图':'',l.sceneCount?l.sceneCount+' 处画内译文':''].filter(Boolean).join(' ')).join('，') || '未包含译文或译图'}</p>
    {pages.some(p=>p.clips)&&<p>包含 {pages.reduce((n,p)=>n+(p.clips?.length??0),0)} 个动画片段，随包附 {volume.media.size} 个原视频与字幕文件。外站保留原直链。请核对完整视频与内嵌信息的公开授权。</p>}
    {!!volume.audio.size&&<p>包含 {volume.audio.size} 份原始配音和文件内的元数据。请核对来源和声音公开授权。省流包与 CBZ 不另附音频。</p>}
    {scenes>0&&<p>包含 {scenes} 处画内文字的原文与位置。</p>}
    {panels>0&&<p>包含 {panels} 个画格的位置与阅读顺序。</p>}
    {comic.routes&&<p>含 {comic.routes.length} 条作者路线。公开清单中的路线名和节点可被直接获取。</p>}
    {pages.some(p=>p.transcript)&&<p>含 {pages.reduce((n,p)=>n+(p.transcript?.length??0),0)} 条文字稿，含署名、口述和原字位置。请核对这些内容。</p>}
    {comic.reading&&<p>将公开 {comic.reading.length} 条导读，含其中所有文字与去向。请核对这些资料的公开范围。</p>}
    {guided.length>0&&<p>包含 {guided.length} 页旁读、{guided.reduce((n,p)=>n+(p.dialogue?.lines.length||0),0)} 句原文和 {guided.reduce((n,p)=>n+(p.dialogue?.layers?.length||0),0)} 个图层。请确认所有独立素材都允许公开下载。</p>}
    {!!cards.length && <p>允许制作漫画明信片的页码按发布包重新编号。{cards.join('，')}。</p>}
    <p>作品反馈 · {comic.feedback===false?'已关闭':!comic.feedback?'公开 Issue 草稿（默认作品仓库）':
      '将公开 '+('email' in comic.feedback?comic.feedback.email:comic.feedback.form)}</p>
    {comic.support && <SupportSummary links={comic.support}/>}
    <div className="release-preview">
      <IconButton label="上一张图片" disabled={index===0} onClick={()=>show(index-1)}><ChevronLeft/></IconButton>
      <img ref={preview} hidden={failed} alt={'待发布图片 '+current} onError={()=>setFailed(true)}/>
      {failed && <p>无法预览，请检查这张图片。</p>}
      <IconButton label="下一张图片" disabled={index===list.length-1} onClick={()=>show(index+1)}><ChevronRight/></IconButton>
    </div>
    <div className="release-path">
      <small>{index+1} / {list.length}</small>
      <select aria-label="查看图片" value={index} onChange={e=>show(Number(e.target.value))}>
        {list.map((path,i)=><option value={i} key={path}>{path===comic.cover?'封面 · ':''}{path}</option>)}
      </select>
    </div>
    <details>
      <summary>查看将要公开的 comic.json</summary>
      <textarea readOnly aria-label="待发布的 comic.json" value={data} spellCheck={false}/>
    </details>
    <p className="hint">正在预览所选源图，合计约 {size}。{deliveryOptions[format].hint} 请核对画面和清单中的文字。</p>
  </div>
}

const deliveryOptions={
  webp:{label:'阅读版 WebP（推荐）',hint:'仅导出一份，宽度最多 1280 像素。只复制画面，去掉内嵌信息，动画只保留一帧。'},
  dual:{label:'双画质 WebP',hint:'同时制作阅读版和 840 像素宽以内的省流版。只复制画面，动画只保留一帧。需要发布两个包。'},
  original:{label:'保留原文件',hint:'保留动画和原画质，也会保留原文件中内嵌的提示词、位置等信息。'},
  png:{label:'导出为静态 PNG',hint:'只复制画面，动画变成单帧，体积可能增大。'},
} as const

const extras = [
  ['cover','使用原封面'], ['chapterTitles','保留章节名'], ['intro','简介和标签'],
  ['transcripts','原文'], ['descriptions','图片说明'],
] as const

export function PublishDialog({book, close}: {book: Book; close: () => void}) {
  const {comic} = book
  const [selected, setSelected] = useState(() => comic.chapters.map(() => false))
  const [ranges,setRanges] = useState(()=>comic.chapters.map(()=>''))
  const [title, setTitle] = useState(book.inferred?'':comic.title)
  const [author, setAuthor] = useState('')
  const [profiles,setProfiles] = useState<SupportLinks>({})
  const support=supportFromFields(profiles)
  const [contact,setContact]=useState<Contact>(comic.feedback===undefined?'issues':'off')
  const [address,setAddress]=useState('')
  const feedback=readFeedback(contact==='issues'?undefined:contact==='off'?false:{[contact]:address.trim()})
  const [options,setOptions] = useState<ReleaseOptions>({format:'webp'})
  const [volume,setVolume] = useState<Volume>()
  const [error, setError] = useState('')
  const [progress, setProgress] = useState('')
  const [edition,selectEdition]=useState('')
  const [portable,done]=useState('')
  const [finished, setFinished] = useState<{main:Blob;lite?:Blob}>()
  const fileName=title.trim().replace(/[<>:"/\\|?*\r\n]/g,'-').slice(0,75)
  const task = useRef<AbortController | null>(null)
  const start = useRef<HTMLDivElement>(null)
  useEffect(() => () => task.current?.abort(), [])
  useEffect(()=>{
    start.current?.closest('dialog')?.scrollTo(0,0)
    start.current?.focus({preventScroll:true})
  },[volume,finished])
  const selection = useMemo(()=>{
    let pages = 0
    const errors:string[]=[]
    const chapters = comic.chapters.flatMap((ch,i)=>{
      if (!selected[i]) return []
      try {
        const positions=pageIndices(ranges[i],ch.pages.length)
        pages+=positions.length
        return [{title:ch.title,pages:positions.map(p=>ch.pages[p])}]
      } catch(e) { errors[i]=message(e); return [] }
    })
    const list=chapters.flatMap(ch=>ch.pages)
    return {pages,errors,languages:availableLanguages({...comic,chapters}),panels:list.some(p=>p.panels),
      scenes:list.reduce((n,p)=>n+(p.sceneText?.length||0),0),
      printed:list.filter(p=>p.transcript).length,pageNames:list.some(p=>p.title||p.episode!==undefined),
      clips:list.some(p=>p.clips),audio:list.some(p=>p.audio),dialogue:list.filter(p=>p.dialogue).length,layers:list.some(p=>p.dialogue?.layers)}
  },[comic,selected,ranges])
  const all = selected.every(Boolean)
  const fullSelection=all&&selection.pages===comic.chapters.reduce((n,ch)=>n+ch.pages.length,0)
  const busy = !!progress

  function translate(code:string, key:keyof TranslationSelection, value:boolean) {
    const postcards=key==='images' && !value && options.postcards?
      Object.fromEntries(Object.entries(options.postcards).map(([i,fields])=>[i,{...fields,[code]:''}])):options.postcards
    setOptions({...options,postcards,languages:{...options.languages,[code]:{...options.languages?.[code],[key]:value}}})
  }
  function selectChapters(next:boolean[]) {
    setSelected(next)
    const postcards=Object.fromEntries(Object.entries(options.postcards??{}).filter(([i])=>next[Number(i)]))
    setOptions({...options,postcards})
  }
  function cardField(i:number,code:string,name:string) {
    const chapter=options.postcards?.[i]
    const label='第 '+(i+1)+' 话 '+name
    return <label key={code} className="release-range"><span>{label}</span>
      <input aria-label={label+'明信片页码'} maxLength={4096} value={chapter?.[code]??''} placeholder="留空不开启"
        onChange={e=>setOptions({...options,postcards:{...options.postcards,[i]:{...chapter,[code]:e.target.value}}})}/>
    </label>
  }
  const sharing=Object.values(options.postcards??{}).some(fields=>Object.values(fields).some(value=>value.trim()))
  function review() {
    selectEdition('');done('')
    setError('')
    if (support.problem) {setError(support.problem.message);return}
    if (feedback.problem) {setError(feedback.problem);return}
    try { setVolume(prepareVolume(book, selected, title, author, {
      ...options,routes:fullSelection&&options.routes,reading:fullSelection&&options.reading,ranges,support:support.links,feedback:feedback.channel??'issues',
    })) }
    catch (e) { setError(message(e)) }
  }
  async function exportZip(bundle:Volume) {
    const aborter = new AbortController()
    task.current = aborter
    setError('')
    try {
      setProgress('正在准备图片…')
      const result = await createPackages(bundle, aborter.signal, n => setProgress(`正在处理 ${n} / ${bundle.images.size+bundle.audio.size+bundle.media.size}`))
      if (!aborter.signal.aborted) {
        downloadBlob(result.main,fileName+'.zip')
        setFinished(result)
      }
    } catch (e) {
      if (!aborter.signal.aborted) setError(message(e))
    } finally {
      if (!aborter.signal.aborted) setProgress('')
    }
  }
  async function cbz(bundle:Volume){
    const controller=task.current=new AbortController()
    setError('');done('');setProgress('正在准备漫画…')
    try{
      const file=await createCbz(bundle,edition,controller.signal,n=>setProgress('正在整理第 '+n+' 页'))
      if(controller.signal.aborted)return
      const name=fileName+(edition?'-'+edition:'')+'.cbz'
      downloadBlob(file,name);done('已生成 '+name+' · '+byteLabel(file.size))
    }catch(e){if(!controller.signal.aborted)setError(message(e))}
    finally{if(!controller.signal.aborted)setProgress('')}
  }

  return <Modal title={finished?'发布包已生成':volume?'核对发布内容':'导出发布包'} close={close} variant="publish-dialog">
    <div ref={start} tabIndex={-1} className="release-start">
      {finished ? <p><CheckCircle2 size={17}/> 文件已在本地打包，尚未上传。</p> :
        <p><ShieldCheck size={17}/>{volume?'确认以下内容都可以公开，再下载。':'只打包你选中的内容，原文件留在本机。'}</p>}
    </div>
    {finished ? <>
      <h3>下一步 · 发布到你的 GitHub 仓库</h3>
      <p>下载的作品包约 {byteLabel(finished.main.size)}，所选源图共 {byteLabel(volume!.bytes)}。把 ZIP 解压到空目录，检查后由你或你授权的 AI 发布到自己的公开仓库。原稿和创作历史留在本地。</p>
      {finished.lite && <div className="second-zip">
        <h3>还需要下载省流包 · {byteLabel(finished.lite.size)}</h3>
        <p>先将省流包中的 lite.json 和 images/ 发布到同一仓库的 starpage-lite 分支，保持作品目录相同。核对后再将常规包发布到主分支。请勿把两个包混在同一目录。</p>
        <button className="primary" onClick={()=>downloadBlob(finished.lite!,fileName+'-lite.zip')}><Download size={17}/>下载省流包</button>
      </div>}
      <div className="guide-buttons">
        <button className="link" onClick={()=>downloadBlob(finished.main,fileName+'.zip')}>重新下载作品包</button>
        <a className="link" href="./kit/LITE_PROMPT.txt" target="_blank" rel="noreferrer">交给 AI 发布到仓库</a>
        <a className="link" href={PROJECT_URL+'/blob/main/docs/compression.md'} target="_blank" rel="noreferrer">查看发布步骤</a>
      </div>
      <div className="modal-actions">
        <a className="secondary" href={'?view=check&release=1'+(comic.trailer?'&trailer=1':'')} target="_blank" rel="noreferrer"><ClipboardCheck size={17}/>检查发布目录</a>
        <button className="primary" onClick={close}>完成</button>
      </div>
    </> : volume ? <>
      <Review volume={volume}/>
      {!volume.comic.trailer&&<details className="nt-convert">
        <summary>另存为 CBZ 漫画</summary>
        <p>只导出已选的整页和文字。保留原图画格顺序（ACBF）和所选文字稿，译图缺页时用原图。动态气泡、视差、打赏和反馈入口不随包导出。仅供本地下载。</p>
        <div className="nt-buttons">
          {availableLanguages(volume.comic).length>0&&<select aria-label="CBZ 语言" value={edition} disabled={busy} onChange={e=>{selectEdition(e.target.value);done('')}}>
            <option value="">原版</option>
            {availableLanguages(volume.comic).map(t=><option value={t.code} key={t.code}>{t.name}</option>)}
          </select>}
          <button className="secondary" disabled={busy} onClick={()=>void cbz(volume)}><Download size={16}/>下载 CBZ</button>
        </div>
        {portable&&<p role="status">{portable}</p>}
      </details>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions">
        <button className="secondary" onClick={()=>{setError('');setVolume(undefined)}} disabled={busy}>上一步</button>
        <button className="primary" disabled={busy} onClick={()=>exportZip(volume)}>
          {busy ? <><Spinner/>{progress}</> : <><Download size={17}/>下载 ZIP</>}
        </button>
      </div>
    </> : <>
      <div className="publish-meta">
        <label className="field">作品名<input required maxLength={120} value={title} placeholder="公开书名" onChange={e=>setTitle(e.target.value)}/></label>
        <label className="field">{comic.trailer?'公开署名（必填）':'作者（可选）'}<input required={!!comic.trailer} maxLength={100} value={author} placeholder="笔名" onChange={e=>setAuthor(e.target.value)}/></label>
      </div>
      {comic.trailer && <section className="release-film">
        <h3>漫画预告 · {trailerLabel(comic.trailer)}</h3>
        <p>{comic.tags.join(' · ')}{comic.trailer.runtimeMinutes && ' · 正片 '+comic.trailer.runtimeMinutes+' 分钟'}</p>
        <p>{comic.trailer.hook}</p>
        <p>{comic.description}</p>
        <p>{comic.trailer.tone}</p>
        <p>{comic.trailer.audience}</p>
        {comic.trailer.contentNote && <p>{comic.trailer.contentNote}</p>}
        {comic.trailer.link && <p><bdi>{comic.trailer.link}</bdi></p>}
        <button className="link" onClick={()=>setAuthor(comic.author)}>使用原署名「{comic.author}」</button>
        <label><input type="checkbox" checked={!!options.trailer} onChange={e=>setOptions({...options,trailer:e.target.checked})}/>
          确认公开以上预告资料与声明</label>
      </section>}
      <CreditFields original={comic} value={options.attribution??{}} change={attribution=>setOptions({...options,attribution})}/>
      <div className="publish-select"><strong>选择章节和页码 · {selection.pages} 页</strong>
        <button className="link" onClick={()=>selectChapters(selected.map(()=>!all))}>{all ? '清空选择' : '全选'}</button>
      </div>
      <div className="publish-list">
        {comic.chapters.map((ch, i) => <div key={i}>
          <label>
            <input type="checkbox" checked={selected[i]} onChange={() => setSelected(selected.map((v,j)=>i===j?!v:v))}/>
            <span>{chapterLabel(ch.title,i)}</span><small>{ch.pages.length} 页</small>
          </label>
          {selected[i] && <div className="release-range">
            <span>页码</span>
            <input aria-label={'第 '+(i+1)+' 话页码'} maxLength={4096} placeholder="留空为全部，例 1-3,5" value={ranges[i]}
              aria-invalid={!!selection.errors[i]} aria-describedby={selection.errors[i]?'range-error-'+i:undefined}
              onChange={e=>setRanges(ranges.map((v,j)=>i===j?e.target.value:v))}/>
            {selection.errors[i] && <p id={'range-error-'+i} role="alert">{selection.errors[i]}</p>}
          </div>}
        </div>)}
      </div>
      {selection.languages.some(l=>l.textCount||l.imageCount) && <div className="release-languages">
        <h3>随页发布的翻译</h3>
        {selection.languages.filter(l=>l.textCount||l.imageCount).map(l=><div key={l.code}>
          <span>{l.name}</span>
          {(['text','images'] as const).map(key=>{
            const count=key==='text'?l.textCount:l.imageCount
            const label=key==='text'?'译文':'译图'
            return count ? <label className={'release-'+key} key={key}>
              <input type="checkbox" aria-label={l.name+' '+label} checked={!!options.languages?.[l.code]?.[key]}
                onChange={e=>translate(l.code,key,e.target.checked)}/>{label} {count} 页
            </label>:null
          })}
        </div>)}
      </div>}
      {selection.scenes>0 && <>
        <h3>画内文字（可选）</h3>
        <div className="release-extras">
          <label><input type="checkbox" checked={!!options.sceneText} onChange={e=>setOptions({...options,sceneText:e.target.checked,
            languages:Object.fromEntries(Object.entries(options.languages??{}).map(([code,l])=>[code,{...l,sceneText:false}]))})}/>
            原文与位置（{selection.scenes} 处）</label>
          {options.sceneText && selection.languages.filter(l=>l.sceneCount).map(l=><label key={l.code}>
            <input type="checkbox" checked={!!options.languages?.[l.code]?.sceneText}
              onChange={e=>translate(l.code,'sceneText',e.target.checked)}/>{l.name} 画内译文（{l.sceneCount} 处）</label>)}
        </div>
        <p className="hint">读者可点招牌、菜单等查看原文。勾选原文与位置后，可再选要公开的画内译文。</p>
      </>}
      {comic.reading&&<><h3>作品导读</h3><label><input type="checkbox" disabled={!fullSelection} checked={fullSelection&&!!options.reading}
        onChange={e=>setOptions({...options,reading:e.target.checked})}/>公开清单内的全部 {comic.reading.length} 条导读</label>
        <p className="hint">仅完整导出时可选。请核对旁注、角色、幕后和跳转等全部信息。如引用格或句，还需选中相应画格或对白。</p></>}
      {comic.routes&&<><h3>作者选读路线</h3><label><input type="checkbox" disabled={!fullSelection} checked={fullSelection&&!!options.routes}
        onChange={e=>setOptions({...options,routes:e.target.checked})}/>公开全部 {comic.routes.length} 条作者路线及节点</label>
        <p className="hint">仅完整导出时可选。引用的画格和句子请一同勾选。未读保护仅影响阅读界面。</p></>}
      {selection.clips&&<><label className="field"><span><input type="checkbox" checked={!!options.clips}
        onChange={e=>setOptions({...options,clips:e.target.checked})}/> 附上所选页的动画、字幕和视频直链（已确认可公开）</span></label>
        <p className="hint">请同时勾选已关联的画格、文字稿或旁读。起止时间只控制点播范围，原文件整段可下载。省流包和 CBZ 不附视频。</p></>}
      {(selection.panels || selection.dialogue>0 || selection.printed>0) && <>
        <h3>分格与旁读（可选）</h3>
        <div className="release-extras">
          {selection.panels && <label><input type="checkbox" checked={!!options.panels}
            onChange={e=>setOptions({...options,panels:e.target.checked})}/>画格范围与顺序</label>}
          {selection.printed>0 && <label><input type="checkbox" checked={!!options.printed}
            onChange={e=>setOptions({...options,printed:e.target.checked,audio:false})}/>带字原图文字稿和原字位置（{selection.printed} 页）</label>}
          {selection.dialogue>0 && <label><input type="checkbox" checked={!!options.dialogue}
            onChange={e=>setOptions({...options,dialogue:e.target.checked,layers:false,audio:false})}/>旁读对白与换画（{selection.dialogue} 页）</label>}
          {selection.audio&&<label><input type="checkbox" checked={!!options.audio} disabled={!options.dialogue&&!options.printed}
            onChange={e=>setOptions({...options,audio:e.target.checked})}/>附上所选对白或文字稿的作者配音（已确认可公开）</label>}
          {selection.layers && options.dialogue && <label><input type="checkbox" checked={!!options.layers}
            onChange={e=>setOptions({...options,layers:e.target.checked})}/>独立背景和图层</label>}
        </div>
        {selection.printed>0 && <p className="hint">文字稿含说话人、台词和动作说明。要保留每句的画格关联，请同时勾选画格。只选逐句译文会合成整页译文。</p>}
        {selection.dialogue>0 && <p className="hint">旁读会公开所选页的无字底图、逐句原文、角色、动作图和已勾选语言的逐句译文。图层需另选。只发整页时请确认原图能独立阅读。若勾选的语言只有逐句译文，将按顺序合为整页译文。</p>}
      </>}
      <h3>附加资料</h3>
      <div className="release-extras">
        {selection.pageNames&&<label><input type="checkbox" checked={!!options.pageNames}
          onChange={e=>setOptions({...options,pageNames:e.target.checked})}/>页面标题和原作话号</label>}
        {extras.filter(([key])=>!comic.trailer || key!=='intro').map(([key,label])=><label key={key}>
          <input type="checkbox" checked={!!options[key]} onChange={e=>setOptions({...options,[key]:e.target.checked})}/>{label}
        </label>)}
      </div>
      <p className="hint">{options.cover ? '若原封面来自未选的页面或译图，仍使用所选第一页。' : '默认用所选第一页作封面，章节和图片重新编号。'}</p>
      {!comic.trailer && selection.pages>0 && <details className="release-cards">
        <summary>漫画明信片（可选）<span>{sharing?'已指定页码':'默认关闭'}</span></summary>
        <p className="hint">填写导出前每话的页码，如 1-3,5，表示允许读者截取这些图片，制作并分享带署名和阅读二维码的明信片。请只填写已授权且选中发布的图片。译图需单独填写。</p>
        {comic.chapters.map((ch,i)=>selected[i] && <div key={i}>
          {cardField(i,'original','原图')}
          {Object.keys(options.languages??{}).filter(code=>options.languages?.[code]?.images && ch.pages.some(p=>p.translations?.[code]?.src))
            .map(code=>cardField(i,code,languageName(code)+'译图'))}
        </div>)}
        {sharing && !author.trim() && <p className="hint">开启明信片需要填写公开署名。</p>}
      </details>}
      <details className="publish-feedback" open={feedback.problem?true:undefined}>
        <summary>读者反馈（可选）<span>{contactOptions[contact]}</span></summary>
        <div className="contact-fields">
          <label className="field">接收作品反馈
            <select value={contact} onChange={e=>{setContact(e.target.value as Contact);setAddress('')}}>
              {Object.entries(contactOptions).map(([key,label])=><option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          {comic.feedback&&<button className="link" onClick={()=>{
            const original=comic.feedback
            if (!original) return
            const email='email' in original
            setContact(email?'email':'form')
            setAddress(email?original.email:original.form)
          }}>填入原清单的联系方式</button>}
          {(contact==='email'||contact==='form')&&<label className="field">{contact==='email'?'公开邮箱地址':'公开表单地址'}
            <input value={address} maxLength={contact==='form'?512:254} dir="ltr" autoComplete="off" spellCheck={false}
              placeholder={contact==='email'?'reader@example.com':'https://example.com/feedback'} onChange={e=>setAddress(e.target.value)}/>
          </label>}
          {feedback.problem&&<p className="form-error" role="alert">{feedback.problem}</p>}
          <p>{contact==='issues'?'默认在作品仓库公开提问。已开通星页邮差的作品使用星页公开收件箱，审核通过后在原帖 @ 作者。':
            contact==='off'?'仅保留阅读器故障反馈。原清单里的联系方式不会自动公开。':
            '地址会写入公开清单。仅使用作者已同意公开的联系方式，不要填写私人地址或密钥。'}</p>
        </div>
      </details>
      <details className="publish-support" open={support.problem || support.links ? true : undefined}>
        <summary>支持作者（可选）<span>{support.problem?'请检查地址':support.links?'已填写':'爱发电 / Ko-fi'}</span></summary>
        <SupportFields fields={profiles} change={setProfiles} original={comic.support}/>
      </details>
      <fieldset className="release-format">
        <legend>发布画质</legend>
        <div>{(Object.keys(deliveryOptions) as OutputFormat[]).map(format=>
          <label key={format}><input type="radio" name="delivery" value={format} checked={options.format===format}
            onChange={()=>setOptions({...options,format})}/>{deliveryOptions[format].label}</label>)}</div>
        <p>{deliveryOptions[options.format!].hint} 导出不上传文件，核对后再发布到你自己的公开仓库。</p>
      </fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions">
        <button className="secondary" onClick={close}>取消</button>
        <button className="primary" disabled={!selection.pages || !title.trim() || !!selection.errors.length || !!support.problem || !!feedback.problem ||
          (!!comic.trailer && (!options.trailer || !author.trim()))} onClick={review}>
          核对发布内容<ArrowRight size={17}/>
        </button>
      </div>
    </>}
  </Modal>
}
