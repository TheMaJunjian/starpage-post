import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronLeft, ExternalLink, Mail, MapPin } from 'lucide-react'
import { CopyButton, Modal } from './ui.tsx'
import { destination, draftLink, feedbackDraft, reportPosition, topics, visiblePanel, type Destination, type Topic } from './feedback.ts'
import type { Book, Edition, Position } from './model.ts'
import './feedback.css'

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
      if (live) set(data.has_issues===false||data.archived||data.disabled||data.private?'closed':data.has_issues===true?'open':'unknown')
    }).catch(()=>{if (live) set('unknown')}).finally(()=>clearTimeout(timer))
    return ()=>{live=false;controller.abort();clearTimeout(timer)}
  },[repo])
  return status
}

type Draft=ReturnType<typeof feedbackDraft>
function Review({to,draft,edit}:{to:Destination;draft:Draft;edit:()=>void}) {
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
          <p>{status==='unknown'?'暂时无法确认仓库是否开放 Issue。':''}GitHub Issue 公开可见。登录后点创建才发布，也可复制转交。</p>}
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

type Props={book:Book;pos:Position;edition:Edition;lite:boolean;proof:boolean;close:()=>void}

export default function FeedbackDialog({book,pos,edition,lite,proof,close}:Props) {
  const {comic}=book
  const page=comic.chapters[pos.chapter].pages[pos.page]
  const [topic,choose]=useState<Topic>(comic.feedback===false?'阅读器故障':topics[0])
  const [panel,select]=useState(()=>visiblePanel(page,pos))
  const [detail,locate]=useState('')
  const [message,write]=useState('')
  const [review,show]=useState(false)
  const section=useRef<HTMLDivElement>(null)
  const to=destination(book,topic,proof)!
  const reader=topic==='阅读器故障'
  const target=reader?'星页邮局':book.source.kind==='sample'?'星页邮局 · 样例作者':'作品作者'
  const draft=feedbackDraft({book,pos:reportPosition(page,pos,panel),edition,lite,proof,topic,detail,message})
  useLayoutEffect(()=>{
    const dialog=section.current?.closest('dialog')
    if (dialog?.open) {
      dialog.scrollTop=0
      section.current?.focus({preventScroll:true})
    }
  },[review])
  return <Modal title={review?'预览反馈':'读者反馈'} close={close} variant="feedback-dialog">
    <div className="feedback-fields" ref={section} tabIndex={-1} aria-label={review?'预览反馈':'编辑反馈'} role="group">
      <div className="feedback-locator">
        <MapPin size={17}/><div><strong>{review?'交给'+target:'《'+comic.title+'》'}</strong><span>{draft.where}</span></div>
      </div>
      {review?<Review to={to} draft={draft} edit={()=>show(false)}/>:<>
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
          <input maxLength={60} placeholder="例如右下角第二个气泡" value={detail} onChange={e=>locate(e.target.value)} autoComplete="off"/>
        </label>
        <label className="field">问题或建议
          <textarea rows={4} value={message} onChange={e=>write(e.target.value)} maxLength={600} required
            placeholder={reader?'请描述遇到了什么问题，以及如何重现。':'哪里让你觉得不对？也可以写下疑问或修改建议。'}/>
        </label>
        <p className="feedback-hint">给{target} · {to.kind==='github'?'公开 Issue':to.kind==='form'?'作者表单':to.kind==='email'?'作者邮箱':'仅复制'}。请勿填写隐私信息。预览不会发送内容。</p>
        <button className="primary" disabled={!message.trim()} onClick={()=>show(true)}>预览反馈<ArrowRight size={16}/></button>
      </>}
    </div>
  </Modal>
}
