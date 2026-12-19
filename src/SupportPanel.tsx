import { useId, useState } from 'react'
import { ArrowUpRight, ChevronDown, Heart } from 'lucide-react'
import type { LibraryWork as Work } from './video.ts'
import { providers, readSupport, supportFromFields, type SupportLinks } from './support.ts'
import './support.css'

// No provider scripts, redirects, payment data or requests on page load.
// Only render external links after a reader chooses to inspect the recipients.
export function SupportPanel({book}: {book:Work}) {
  const [expanded,setExpanded]=useState(false)
  const id=useId()
  const links=readSupport('video' in book ? book.video.support : 'novel' in book ? book.novel.support : book.comic.support).links
  if (!links) return null
  const options=providers.filter(p=>links[p.key])
  return <div className="patron">
    <button type="button" aria-label="支持作者" aria-expanded={expanded} aria-controls={id} onClick={()=>setExpanded(!expanded)}>
      <Heart size={17}/>支持作者
      <span>{options.map(p=>p.name).join(' · ')}</span><ChevronDown size={16}/>
    </button>
    <div id={id} hidden={!expanded}>
      {expanded && <>
        <p>{book.source.kind==='github' ? <>主页由作品仓库 <bdi>{book.source.repo}</bdi> 提供。</> : '主页由作品清单提供。'}
          星页邮局未核实收款人身份，请在外部平台确认作者、金额和赞助周期。</p>
        {options.map(p=><a href={links[p.key]} key={p.key} target="_blank" rel="noopener noreferrer nofollow"
          referrerPolicy="no-referrer">
          <span><strong>前往{p.name}</strong><bdi dir="ltr">{links[p.key]}</bdi></span>
          <ArrowUpRight size={18}/>
        </a>)}
        <p>赞助完全自愿。星页邮局不经手资金、不抽成。手续费和到账时间以外部平台为准。</p>
      </>}
    </div>
  </div>
}

type Props={fields:SupportLinks;change:(fields:SupportLinks)=>void;original?:SupportLinks}
export function SupportFields({fields,change,original}:Props) {
  const {problem}=supportFromFields(fields)
  const id=useId()
  return <div className="patron-fields">
    {original && <button type="button" className="link" onClick={()=>change({...original})}>填入原清单的赞助主页</button>}
    {providers.map(p=>{
      const invalid=problem?.field==='support.'+p.key
      return <label className="field" key={p.key}>{p.name}主页
        <input type="url" dir="ltr" placeholder={p.base+'主页名'} maxLength={128} spellCheck={false}
          autoCapitalize="none" autoComplete="off" value={fields[p.key]||''} aria-invalid={invalid}
          aria-describedby={invalid?id:undefined} onChange={e=>change({...fields,[p.key]:e.target.value})}/>
      </label>
    })}
    {problem && <p className="form-error" role="alert" id={id}>{problem.message}</p>}
    <p>可填一个或两个，仅限本人或获授权的公开主页。留空即不显示。请勿输入密码、密钥或付款订单。</p>
  </div>
}

export function SupportSummary({links}:{links:SupportLinks}) {
  return <div className="patron-summary">
    <strong><Heart size={15}/>将公开以下赞助主页</strong>
    {providers.map(p=>links[p.key] && <bdi key={p.key} dir="ltr">{links[p.key]}</bdi>)}
    <p>请核对每个地址对应的作者。星页邮局只检查格式。</p>
  </div>
}
