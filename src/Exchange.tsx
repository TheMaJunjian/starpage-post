import {useMemo,useRef,useState} from 'react'
import {Download,FileUp} from 'lucide-react'
import type {Work} from './novel.ts'
import {downloadBlob} from './library.ts'
import {spotLabel} from './notebook.ts'
import {anchorId,readAnchor} from './readerAnchors.ts'
import {mergeEntries,pack,unpack,type Change,type PacketKind,type PrivateEntry} from './personalLibrary.ts'
import type {PrivateLibrary} from './usePrivateLibrary.ts'

type Props={book:Work;library:PrivateLibrary}
export function entryLabel(book:Work,item:PrivateEntry){
  const located=readAnchor(book,item)
  if(!located)return '原位置已变动'
  const at=located.at
  const cut=at.cut?.split('.')
  return spotLabel(book,at)+(cut?' · '+(Number(cut[0])+1)+'–'+cut[1]:'')+(at.language?' · '+at.language:'')
}
const kinds={notes:'批注',voices:'配音'}
export function Exchange({book,library}:Props){
  const [kind,setKind]=useState<PacketKind>('voices')
  return <div className="exchange">
    <div className="studio-buttons">{(['voices','notes'] as const).map(k=>
      <button key={k} className="secondary" aria-pressed={kind===k} onClick={()=>setKind(k)}>{kinds[k]}包</button>)}</div>
    <p>{kind==='voices'?'只打包选中的个人录音及其位置。声音和导入音频中的元数据可能识别身份，分享前请确认已获授权。':'批注包含私人文字、划线和位置。请妥善保管，单独导出配音包不会附带批注。'}</p>
    <p>选择同一作品的星页 JSON 包，单包最多 40 MiB。只导入可信文件。导入会先预览，内容有变动时请核对原位置。</p>
    <Transfer key={kind} kind={kind} book={book} library={library}/>
  </div>
}
function Transfer({kind,book,library}:Props&{kind:PacketKind}){
  const file=useRef<HTMLInputElement>(null)
  const list=useMemo(()=>Array.from(library.items.values()).filter(e=>kind==='voices'?e.voice:e.note||e.ink),[library.items,kind])
  const [checked,select]=useState(()=>new Set<string>())
  const [review,preview]=useState<Change[]>()
  const [overwrite,setOverwrite]=useState(false)
  const [busy,wait]=useState(false)
  const [notice,info]=useState('')
  const [error,fail]=useState('')
  const [count,more]=useState(50)
  const changes=review?mergeEntries(Array.from(library.items.values()),review,kind,overwrite):[]
  const conflicts=review?review.length-mergeEntries(Array.from(library.items.values()),review,kind,false).length:0
  async function run(job:()=>Promise<void>){
    wait(true);info('');fail('')
    try{await job()}catch(e){fail(e instanceof SyntaxError?'文件不是有效的星页 JSON 包。':e instanceof Error?e.message:'未完成，请重试。')}
    finally{wait(false)}
  }
  function exportFile(){
    void run(async()=>{
      const blob=await pack(book,kind,list.filter(i=>checked.has(anchorId(i))),library.load)
      downloadBlob(blob,'starpage-'+kind+'.json')
      info('已生成 '+checked.size+' 处'+kinds[kind]+'，请检查下载文件。')
    })
  }
  function importFile(){
    void run(async()=>{
      await library.save(changes)
      info('已导入 '+changes.length+' 处，跳过 '+(review!.length-changes.length)+' 处。')
      preview(undefined)
    })
  }
  return <>
    <input hidden ref={file} type="file" accept=".json,application/json" aria-label={'选择'+kinds[kind]+'包'} onChange={e=>{
      const input=e.currentTarget.files?.[0]
      e.currentTarget.value=''
      if(input)void run(async()=>{
        preview(undefined);setOverwrite(false)
        preview(await unpack(book,kind,input))
      })
    }}/>
    <button className="secondary" disabled={busy} onClick={()=>file.current?.click()}><FileUp size={16}/>导入{kinds[kind]}包</button>
    {review&&<div className="studio-preview">
      <strong>待导入 {review.length} 处 · 已有 {conflicts} 处</strong>
      <ul>{review.slice(0,6).map(({entry})=><li key={anchorId(entry)}>{entryLabel(book,entry)}</li>)}</ul>
      {review.length>6&&<p>另有 {review.length-6} 处</p>}
      {!!conflicts&&<label><input type="checkbox" checked={overwrite} disabled={busy} onChange={e=>setOverwrite(e.target.checked)}/> 替换本机同位置的{kinds[kind]}（默认跳过）</label>}
      <div className="studio-buttons"><button className="ink-button" disabled={!changes.length||busy} onClick={importFile}>确认导入 {changes.length} 处</button>
        <button className="link" disabled={busy} onClick={()=>preview(undefined)}>取消导入</button></div>
    </div>}
    {error&&<p role="alert">{error}</p>}
    {notice&&<p role="status">{notice}</p>}
    <div className="studio-title"><h3>选择要导出的{kinds[kind]} · {list.length}</h3>
      {!!list.length&&<button className="link" disabled={busy} onClick={()=>select(new Set(checked.size===list.length?[]:list.map(anchorId)))}>{checked.size===list.length?'取消全选':'全选'}</button>}
    </div>
    {!list.length?<p>本书还没有保存的{kinds[kind]}。</p>:<>
      <button className="ink-button" disabled={!checked.size||busy} onClick={exportFile}><Download size={15}/>导出{kinds[kind]}包 · {checked.size}</button>
      <div className="studio-list">{list.slice(0,count).map(item=>{
        const id=anchorId(item)
        return <label key={id}><input type="checkbox" checked={checked.has(id)} disabled={busy} onChange={()=>{
          const next=new Set(checked)
          if(!next.delete(id))next.add(id)
          select(next)
        }}/>{entryLabel(book,item)}</label>
      })}</div>
      {count<list.length&&<button className="link" onClick={()=>more(count+50)}>继续加载</button>}
    </>}
  </>
}
