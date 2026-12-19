import { ArrowUpRight, UsersRound } from 'lucide-react'
import { commissionPath, type Attribution } from './attribution.ts'
import './credits.css'

export function Credits({work}:{work:Attribution}) {
  const {credits,commission}=work
  if (!credits&&!commission) return null
  return <div className="work-credits">
    {credits&&<details>
      <summary><UsersRound size={16}/>创作分工 <small>{credits.length} 项</small></summary>
      <dl>{credits.map(({role,name,kind},i)=><div key={i}>
        <dt><bdi>{role}</bdi></dt>
        <dd>{kind==='ai'&&<span>AI</span>}<bdi>{name}</bdi></dd>
      </div>)}</dl>
    </details>}
    {commission&&<a href={commissionPath(commission)} target="_blank" rel="noreferrer">
      关联委托 #{commission}<ArrowUpRight size={15}/></a>}
    <small>由作品方填写{commission?'，关联不代表委托人已采纳':''}</small>
  </div>
}
