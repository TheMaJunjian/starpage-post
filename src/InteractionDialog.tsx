import {useState} from 'react'
import {BookmarkCheck,BookmarkPlus,Check,Mic,Trash2} from 'lucide-react'
import {type Navigation} from './NoteBar.tsx'
import {type PrivateLibrary} from './usePrivateLibrary.ts'
import {colors,type Ink,type PrivateEntry} from './personalLibrary.ts'
import {anchorId,readAnchor,type Piece} from './readerAnchors.ts'
import {asPlace,spotId,spotLabel} from './notebook.ts'
import {introductionLink,novelLink,readerLink} from './sources.ts'
import {CopyButton,Modal} from './ui.tsx'
import {TrialRecorder} from './TrialRecorder.tsx'
import {entryLabel,Exchange} from './Exchange.tsx'

type Props=Omit<Navigation,'at'>&{library:PrivateLibrary;choices:Piece[];initial?:number}
const tabs={here:'当前位置',list:'本书记录',exchange:'导入导出'}
function name(p:Piece,i:number){
  if(p.at.paragraph!==undefined)return !p.at.cut?'整段':'选句 · '+p.text.slice(0,30)
  return p.text?(p.role||'此句')+' · '+p.text.slice(0,24):p.panel?'当前画格':i?'整页':'当前页'
}
export default function InteractionDialog(props:Props){
  const {book,close,library,choices,initial=0}=props
  const [tab,set]=useState<keyof typeof tabs>('here')
  const [index,pick]=useState(initial)
  const [voiceDirty,voice]=useState(false)
  const [noteDirty,note]=useState(false)
  const p=choices[index]||choices[0]
  const move=(job:()=>void)=>{
    if((voiceDirty||noteDirty)&&!window.confirm('放弃尚未保存的批注或试配？'))return
    note(false);voice(false);job()
  }
  return <Modal title="批注与配音" variant="studio" close={()=>move(close)}>
    <nav className="studio-tabs" aria-label="私人阅读记录">{(Object.keys(tabs) as (keyof typeof tabs)[]).map(k=>
      <button key={k} aria-pressed={tab===k} onClick={()=>tab!==k&&move(()=>set(k))}>{tabs[k]}</button>)}</nav>
    {library.storage==='loading'?<p>正在读取本机记录…</p>:<>
      {library.storage!=='saved'&&<p role="status" className="studio-warning">{library.storage==='temporary'?'本地试读':'浏览器无法持久保存'}，关闭作品后记录将丢失。请先导出。</p>}
      {tab==='here'&&(!p?<p>这里没有可选的正文，请选中同一段中的文字再试。</p>:<>
        <div className="studio-locator">
          <strong>{spotLabel(book,p.at)}</strong>
          {choices.length>1&&<select aria-label="批注位置" value={index} onChange={e=>{const i=Number(e.target.value);move(()=>pick(i))}}>
            {choices.map((item,i)=><option key={anchorId(item)} value={i}>{name(item,i)}{library.items.has(anchorId(item))?'　●':''}</option>)}
          </select>}
        </div>
        <Editor {...props} key={anchorId(p)} p={p} note={note} voice={voice}/>
      </>)}
      {tab==='list'&&<Records {...props}/>}
      {tab==='exchange'&&<Exchange book={book} library={library}/>}
      <p className="studio-foot">仅在当前浏览器保存。分享链接只定位原作，不含批注和配音。清除网站数据会删除本机记录。</p>
    </>}
  </Modal>
}

type Dirty=(changed:boolean)=>void
function Editor({p,book,library,notes,note,voice}:Props&{p:Piece;note:Dirty;voice:Dirty}){
  const key=anchorId(p)
  const existing=library.items.get(key)
  const {at,stamp}=p
  const [body,type]=useState(existing?.note||'')
  const [ink,paint]=useState(existing?.ink)
  const [notice,say]=useState('')
  const [error,fail]=useState('')
  const [saving,wait]=useState(false)
  const [manual,show]=useState(false)
  const trailer='comic'in book&&book.comic.trailer
  const link=book.source.kind==='local'?'':'novel'in book?novelLink(book,asPlace(at),location.href):
    trailer?introductionLink(book.source,location.href):readerLink(book.source,at,location.href,{language:at.language||'',images:false})
  const pinned=notes.data.pins.some(s=>spotId(s)===spotId(at))
  const full=!pinned&&notes.data.pins.length>=500
  function update(text:string,color?:Ink){
    type(text);paint(color);say('');fail('')
    note(text!==(existing?.note||'')||color!==existing?.ink)
  }
  async function save(clear=false){
    const text=clear?undefined:body.trim()||undefined
    const color=clear?undefined:ink
    wait(true);fail('');say('')
    try{
      await library.save([{entry:{at,stamp,note:text,ink:color,voice:existing?.voice}}])
      type(text??'');paint(color);note(false)
      say(text||color?'已保存私人批注。':'已清除这处批注与标记。')
    }catch(e){fail(e instanceof Error?e.message:'保存未完成。')}
    finally{wait(false)}
  }
  async function saveVoice(clip?:Blob){
    await library.save([{entry:{at,stamp,note:existing?.note,ink:existing?.ink,voice:clip?'我的试配':undefined},clip}])
  }
  return <>
    {p.text&&<blockquote dir="auto" className={'studio-quote ink-'+(ink||'none')}>{p.role&&<b>{p.role}　</b>}{p.text}</blockquote>}
    <div className="studio-buttons">
      <button className="link" disabled={full} onClick={()=>notes.togglePin(at)}>{pinned?<BookmarkCheck size={16}/>:<BookmarkPlus size={16}/>}{pinned?'移除书签':full?'书签已满':'收藏这里'}</button>
      {link&&<CopyButton className="link" text={link} label={trailer?'分享预告简介':'复制此处链接'} onFail={()=>show(true)}/>}
    </div>
    {manual&&<input aria-label="此处链接" value={link} readOnly onFocus={event=>event.target.select()}/>}
    <div className="studio-title"><h3>私人批注</h3>
      <div className="studio-swatches">{(Object.keys(colors) as Ink[]).map(k=>
        <button key={k} className={'ink-'+k} title={colors[k]} aria-label={colors[k]+'标记'} aria-pressed={ink===k}
          onClick={()=>update(body,k===ink?undefined:k)}>{k===ink&&<Check size={16}/>}</button>)}</div>
    </div>
    <textarea aria-label="私人批注" value={body} maxLength={2000} rows={3} placeholder="写下想法，或只选一个颜色做标记…" onChange={e=>update(e.target.value,ink)}/>
    <div className="studio-buttons">
      <button className="ink-button" disabled={saving||(!body.trim()&&!ink)} onClick={()=>save()}>保存批注</button>
      {(existing?.note||existing?.ink)&&<button className="link" disabled={saving} onClick={()=>save(true)}>清除批注与标记</button>}
    </div>
    {notice&&<p role="status">{notice}</p>}
    {error&&<p role="alert">{error}</p>}
    <TrialRecorder original={p.src?book.image(p.src):undefined} saved={existing?.voice}
      load={()=>library.load(key)} save={saveVoice} dirty={voice}/>
  </>
}

function Records({book,library,go}:Props){
  const [limit,more]=useState(40)
  const [error,fail]=useState('')
  const rows=[...library.items.values()].sort((a,b)=>a.at.chapter-b.at.chapter||a.at.page-b.at.page||(a.at.paragraph||0)-(b.at.paragraph||0))
  async function remove({at,stamp}:PrivateEntry){
    if(!window.confirm('同时删除这里的批注、标记和个人配音？'))return
    try{await library.save([{entry:{at,stamp}}])}catch{fail('未能删除，请再试一次。')}
  }
  if(!rows.length)return <p>本书还没有私人记录。选中一句话或翻到喜欢的画格，保存批注或配音后就能在这里找到。</p>
  return <>
    <p>共 {rows.length} 处 · 点位置回到原文。导入的内容可能涉及后文。</p>
    {error&&<p role="alert">{error}</p>}
    <div className="studio-list">{rows.slice(0,limit).map(item=>{
      const located=readAnchor(book,item)
      return <div key={anchorId(item)}>
        <button className={'studio-entry ink-'+(item.ink||'none')} disabled={!located} onClick={()=>located&&go(located.at)}>
          <strong>{entryLabel(book,item)}</strong>
          {item.note&&<span>{item.note}</span>}
          {item.voice&&<small><Mic size={13}/> {item.voice}</small>}
        </button>
        <button className="icon-btn" aria-label="删除这处记录" onClick={()=>remove(item)}><Trash2 size={16}/></button>
      </div>
    })}</div>
    {limit<rows.length&&<button className="link" onClick={()=>more(limit+40)}>继续加载</button>}
  </>
}
