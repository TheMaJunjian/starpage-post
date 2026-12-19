import { Play } from 'lucide-react'
import { type Book, type Page, type Position } from './model.ts'
import { type Clip } from './video.ts'
import { clipCaption, visibleClips } from './clipAccess.ts'
import { MediaPlayer } from './MediaPlayer.tsx'
import { Modal } from './ui.tsx'

export function ClipBar({page,pos,open}:{page:Page;pos:Position;open:(clip:Clip)=>void}){
  const clips=visibleClips(page,pos)
  if(!clips.length)return null
  return <div className="clip-bar" role="group" aria-label="本页动画">
    {clips.map((clip,i)=>{
      const n=clip.panelId?page.panels?.findIndex(p=>p.id===clip.panelId):undefined
      return <button key={i} onClick={()=>open(clip)}>
        <Play size={14} fill="currentColor"/>
        <b>{n===undefined?'播放本页动画':'播放第 '+(n+1)+' 格动画'}</b>
        {clip.title&&<span>{clip.title}</span>}
      </button>
    })}
  </div>
}

export function ClipDialog({book,page,clip,language,close}:{
  book:Book;page:Page;clip:Clip;language:string;close:()=>void
}){
  const caption=clipCaption(page,clip,language)
  return <Modal title={clip.title||'播放动画'} close={close} variant="clip-dialog">
    <MediaPlayer book={book} item={clip} language={language||book.comic.language} requested finish={close}/>
    {caption&&<blockquote>{caption}</blockquote>}
    <div className="modal-actions"><button className="secondary" onClick={close}>返回漫画</button></div>
  </Modal>
}
