import { useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { readAttribution, creditText, type Attribution, type Credit } from './attribution.ts'
import { CopyButton } from './ui.tsx'
import './credits.css'

export function CreditFields({value,change,original,copy=false,fixedIssue=false}:{
  value:Attribution;change:(value:Attribution)=>void;original?:Attribution;copy?:boolean;fixedIssue?:boolean
}) {
  const code=useRef<HTMLTextAreaElement>(null)
  const rows=value.credits??[]
  const setRows=(credits:Credit[])=>change({commission:value.commission,credits:credits.length?credits:undefined})
  function edit(i:number,patch:Partial<Credit>) {
    setRows(rows.map((row,n)=>n===i?{...row,...patch}:row))
  }
  let json='',error=''
  if (rows.length||value.commission!==undefined) {
    try { json=JSON.stringify(readAttribution(value),null,2) }
    catch (e) { if (e instanceof Error) error=e.message }
  }
  return <details className="credit-fields">
    <summary>创作分工与委托（可选）{rows.length>0&&' · '+rows.length+' 项'}{value.commission?' · #'+value.commission:''}</summary>
    <p className="hint">请只填获准公开的笔名或工具名。原有主署名仍用 author。只在本机整理，填写编号不会代发交付回复。</p>
    {original&&creditText(original)&&<div>
      <p>原清单　{creditText(original)}</p>
      <button className="link" type="button" onClick={()=>change(readAttribution(original))}>使用原分工与委托信息</button>
    </div>}
    {rows.map(({name,kind,role},i)=><div className="credit-row" key={i}>
      <label>类别<select aria-label={'第 '+(i+1)+' 项类别'} value={kind??'person'}
        onChange={e=>edit(i,{kind:e.target.value==='ai'?'ai':'person'})}>
        <option value="person">个人或团队</option><option value="ai">AI 工具</option></select></label>
      <label>分工<input aria-label={'第 '+(i+1)+' 项分工'} value={role} maxLength={32} placeholder="如故事构想、委托人" onChange={e=>edit(i,{role:e.target.value})}/></label>
      <label>{kind==='ai'?'工具或模型名':'公开署名'}<input aria-label={'第 '+(i+1)+' 项名称'} value={name} maxLength={100} onChange={e=>edit(i,{name:e.target.value})}/></label>
      <button className="icon-btn" type="button" aria-label={'移除第 '+(i+1)+' 项分工'} onClick={()=>setRows(rows.filter((_,n)=>n!==i))}><Trash2 size={17}/></button>
    </div>)}
    <button disabled={rows.length>=32} className="link" type="button" onClick={()=>setRows([...rows,{role:'',name:''}])}><Plus size={15}/>添加分工</button>
    <label className="credit-ref">委托原帖编号{fixedIssue&&"（当前委托）"}
      <input type="text" inputMode="numeric" placeholder="无委托就留空" maxLength={9} readOnly={fixedIssue} value={value.commission??''}
        onChange={e=>{const v=e.target.value;if (/^\d{0,9}$/.test(v)) change({credits:value.credits,commission:v?Number(v):undefined})}}/>
    </label>
    {error&&<p className="form-error">{error}</p>}
    {copy&&json&&<div>
      <p className="hint">把下列字段合并到作品清单顶层。保留原有书名、署名、章节和其他资料。</p>
      <textarea ref={code} readOnly rows={6} aria-label="署名字段" value={json} onFocus={e=>e.target.select()}/>
      <CopyButton label="复制署名字段" text={json} className="secondary" onFail={()=>code.current?.select()}/>
    </div>}
    <a className="link" href="?view=commissions" target="_blank" rel="noreferrer">查看委托大厅</a>
  </details>
}

export function CreditBuilder({commission}:{commission?:number}) {
  const [data,change]=useState<Attribution>({})
  return <CreditFields value={commission===undefined?data:{...data,commission}} change={change} fixedIssue={commission!==undefined} copy/>
}
