import { comicLocation } from './comicLabels.ts'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronLeft, ExternalLink, Mail, MapPin, MailCheck } from 'lucide-react'
import { CopyButton, Modal } from './ui.tsx'
import { destination, draftLink, feedbackDraft, reportPosition, topics, visiblePanel, type Destination, type Topic } from './feedback.ts'
import type { Book, Edition, Position } from './model.ts'
import { inspectLetter } from './letter.ts'
import { INBOX_ID, mayExposeDetails } from './postman.ts'
import { PROJECT } from './sources.ts'
import './feedback.css'
import { listedByKey } from './library.ts'
import type { LiteImages } from './lite.ts'
import { bakedRevision, checkRevision } from './revision.ts'

type Availability = 'checking'|'open'|'closed'|'unknown'
function useIssues(repo?:string) {
  const [status,set]=useState<Availability>('checking')
  useEffect(()=>{
    if (!repo) return
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),4000)
    let live=true
    // Only check public repository settings. The draft stays on this device.
    fetch('https://api.github.com/repos/'+repo,{
      credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal,
    }).then(async res=>{
      if (!live) return
      if (!res.ok) return set(res.status===404?'closed':'unknown')
      const data=await res.json()
      if (repo===PROJECT && (res.redirected || data.id!==INBOX_ID || data.full_name!==PROJECT)) {
        if (live) set('closed')
        return
      }
      if (live) set(data.has_issues===false||data.archived||data.disabled||data.private?'closed':data.has_issues===true?'open':'unknown')
    }).catch(()=>{if (live) set('unknown')}).finally(()=>clearTimeout(timer))
    return ()=>{live=false;controller.abort();clearTimeout(timer)}
  },[repo])
  return status
}

type Draft=ReturnType<typeof feedbackDraft>
function Rehearsal({book,draft,edit}:{book:Book;draft:Draft;edit:()=>void}) {
  const checked=inspectLetter(book,draft.body)
  return <>
    <div className="feedback-notice" role="status">
      <strong><MailCheck size={17}/>本机演练 · 未发送</strong>
      {!checked?<p>未能核对这封信的位置或格式。请返回修改。</p>:checked.sensitive?
        <p>来信可能包含联系方式、链接或敏感信息。请先删去这些内容。</p>:
        <p>模拟收件成功，位置已核对。正式来信逐条审核，通过后星页邮差会在原帖 @ 作者。演练不会通知任何人。</p>}
    </div>
    <label className="field">模拟来信
      <textarea readOnly rows={7} value={draft.body} spellCheck={false}/>
    </label>
    <p className="feedback-hint">免登录收件尚未开放。这次只在本机检查，没有提交表单或创建 Issue。关闭后不保存草稿。</p>
    <button className="secondary" onClick={edit}><ChevronLeft size={16}/>返回修改</button>
  </>
}
function Review({to,draft,edit,warn}:{to:Destination;draft:Draft;edit:()=>void;warn:boolean}) {
  const status=useIssues(to.kind==='github'?to.repo:undefined)
  const link=to.kind==='github' && (status==='closed'||status==='checking') ? undefined : draftLink(to,draft)
  const preview=useRef<HTMLTextAreaElement>(null)
  const label=to.kind==='github'?'前往 GitHub':to.kind==='email'?'打开邮件草稿':'打开作者表单'
  return <>
    <div className="feedback-notice" role="status">
      {to.kind==='github' && <>
        <strong>{to.repo}</strong>
        {status==='checking'?<p>正在确认仓库能否接收 Issue…</p>:status==='closed'?
          <p>该仓库暂时无法接收 Issue。请复制反馈，通过已有的联系方式转交。</p>:
          <p>{status==='unknown'?'暂时无法确认仓库是否开放 Issue。':''}
            {draft.recipient?'草稿会进入网址。登录 GitHub 并创建后，来信和账号立即公开。星页逐条审核，通过后自动在原帖 @ 作者。':
              'GitHub Issue 公开可见。登录后点创建才发布，也可复制转交。'}</p>}
        {warn&&<p className="feedback-warning">检测到可能的联系方式、链接或敏感信息。请在公开前返回检查。</p>}
      </>}
      {to.kind==='copy'&&<p>本地试读只提供复制，不附本地地址。请自行交给作者或维护者。</p>}
      {to.kind==='email'&&<><strong>{to.email}</strong><p>在你的邮件应用中核对并发送，收件人会看到你的发件地址。</p></>}
      {to.kind==='form'&&<><strong>{new URL(to.form).hostname}</strong><p>这是作者指定的外部表单。请先复制反馈，确认网站可信后再粘贴提交。星页邮局不会向表单传递草稿。</p></>}
      {link?.paste&&to.kind!=='form'&&<p>内容较长，只会预填标题。请先复制，再粘贴完整反馈。</p>}
    </div>
    <label className="field">反馈内容
      <textarea ref={preview} readOnly rows={8} value={draft.copy} spellCheck={false}/>
    </label>
    <div className="feedback-actions">
      <CopyButton text={draft.copy} label="复制反馈" className={link?'secondary':'primary'}
        onFail={()=>{preview.current?.focus();preview.current?.select()}}/>
      {link&&<a className="primary" href={link.href} target={to.kind==='email'?undefined:'_blank'} rel="noreferrer noopener">
        {label}{to.kind==='email'?<Mail size={16}/>:<ExternalLink size={16}/>}
      </a>}
    </div>
    <button className="link feedback-edit" onClick={edit}><ChevronLeft size={16}/>返回修改</button>
  </>
}

type Props={book:Book;pos:Position;edition:Edition;lite:boolean;images?:LiteImages;proof:boolean;close:()=>void}

export default function FeedbackDialog({book,pos,edition,lite,images,proof,close}:Props) {
  const {comic}=book
  const page=comic.chapters[pos.chapter].pages[pos.page]
  const [topic,choose]=useState<Topic>(comic.feedback===false?'阅读器故障':topics[0])
  const [panel,select]=useState(()=>visiblePanel(page,pos))
  const [detail,locate]=useState('')
  const [message,write]=useState('')
  const [step,show]=useState<'edit'|'review'|'demo'>('edit')
  const section=useRef<HTMLDivElement>(null)
  const to=destination(book,topic,proof)!
  const reader=topic==='阅读器故障'
  const [revision,lock]=useState(()=>proof?undefined:bakedRevision(book,lite))
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const job=useRef<AbortController|null>(null)
  useEffect(()=>()=>job.current?.abort(),[])
  async function check(){
    const controller=job.current=new AbortController()
    setBusy(true);setError('')
    try{
      if(lite&&!images)throw Error('省流版清单尚未载入。')
      const ref=history.state?.liteRef
      const config=typeof ref==='string'&&/^[a-f0-9]{40}$/.test(ref)?{ref}:listedByKey.get(book.key)?.lite??{}
      const value=await checkRevision(book,config,lite?images:undefined,controller.signal)
      if(!controller.signal.aborted)lock(value)
    }catch{if(!controller.signal.aborted)setError('未能核对版本，可能是清单已变化或网络不可用。仍可使用当前链接。')}
    finally{if(!controller.signal.aborted)setBusy(false)}
  }
  const draft=feedbackDraft({book,pos:reportPosition(page,pos,panel),edition,lite,proof,topic,detail,message,revision})
  const target=draft.recipient?'星页公开收件箱':reader?'星页邮局':book.source.kind==='sample'?'星页邮局 · 样例作者':'作品作者'
  const title=step==='demo'?'免登录演练':step==='review'?'预览反馈':'读者反馈'
  useLayoutEffect(()=>{
    const dialog=section.current?.closest('dialog')
    if (dialog?.open) {
      dialog.scrollTop=0
      section.current?.focus({preventScroll:true})
    }
  },[step])
  return <Modal title={title} close={close} variant="feedback-dialog">
    <div className="feedback-fields" ref={section} tabIndex={-1} aria-label={step==='edit'?'编辑反馈':title} role="group">
      <div className="feedback-locator">
        <MapPin size={17}/><div><strong>{step==='review'?'交给'+target:'《'+comic.title+'》'}</strong><span>{!book.inferred&&(page.title||page.episode!==undefined||/^(?:番外|附录|特别篇)/.test(comic.chapters[pos.chapter].title))?
          comicLocation(comic.chapters[pos.chapter].title,pos.chapter,page,pos.page):draft.where}</span></div>
      </div>
      {step==='demo'?<Rehearsal book={book} draft={draft} edit={()=>show('edit')}/>:
      step==='review'?<Review to={to} draft={draft} edit={()=>show('edit')} warn={!!draft.recipient&&mayExposeDetails(message+'\n'+detail)}/>:<>
        <div className="feedback-row">
          {comic.feedback===false?<p>作者已关闭作品反馈。这里只受理阅读器故障。</p>:
            <label className="field">问题类型
              <select value={topic} onChange={e=>choose(e.target.value as Topic)}>
                {topics.map(t=><option key={t}>{t}</option>)}
              </select>
            </label>}
          {page.panels&&<label className="field">画格
            <select value={panel} onChange={e=>select(e.target.value)}>
              <option value="">整页</option>
              {page.panels.map((p,i)=><option value={p.id} key={p.id}>第 {i+1} 格</option>)}
            </select>
          </label>}
        </div>
        <label className="field">补充位置（可选）
          <input maxLength={60} placeholder="例如右下角第二个气泡" value={detail} onChange={e=>locate(e.target.value)} autoComplete="off" spellCheck={false}/>
        </label>
        <label className="field">问题或建议
          <textarea rows={4} value={message} onChange={e=>write(e.target.value)} maxLength={600} required autoComplete="off" spellCheck={false}
            placeholder={reader?'请描述遇到了什么问题，以及如何重现。':'哪里让你觉得不对？也可以写下疑问或修改建议。'}/>
        </label>
        {draft.recipient?<p className="feedback-hint">星页公开收件箱 · 登录 GitHub 后提交。预览不发送，请勿填写隐私。</p>:
          <p className="feedback-hint">给{target} · {to.kind==='github'?'公开 Issue':to.kind==='form'?'作者表单':to.kind==='email'?'作者邮箱':'仅复制'}。请勿填写隐私信息。预览不会发送内容。</p>}
        {draft.version?<p className="feedback-hint">
          <a className="link" href={draft.version} target="_blank" rel="noreferrer">查看核对快照 · {revision?.sha.slice(0,8)}</a>
          {revision?.lite?' · 省流 '+revision.lite.slice(0,8):''}　仅核对清单，若画面已变化请
          <button className="link" onClick={()=>lock(undefined)}>移除快照</button>
        </p>:book.source.kind==='github'&&!proof&&!book.inferred&&<div>
          <button className="link" disabled={busy} onClick={()=>void check()}>{busy?'正在核对版本…':'核对并附上版本'}</button>
          <p className="feedback-hint">{error||'可选。只向 GitHub 查询公开提交和清单，便于比对更新前后。不会发送草稿。'}</p>
        </div>}
        <button className="primary" disabled={!message.trim()||busy} onClick={()=>show('review')}>预览反馈<ArrowRight size={16}/></button>
        {draft.recipient&&<button className="link feedback-edit" disabled={!message.trim()} onClick={()=>show('demo')}>
          <Mail size={16}/>免登录演练（仅本机）
        </button>}
      </>}
    </div>
  </Modal>
}
