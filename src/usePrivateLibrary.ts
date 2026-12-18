import {useCallback,useEffect,useRef,useState} from 'react'
import {anchorId} from './readerAnchors.ts'
import type {Work} from './novel.ts'
import {commitEntries,listEntries,loadClip,maxItems,type Change,type PrivateEntry} from './personalLibrary.ts'

export type PrivateLibrary=ReturnType<typeof usePrivateLibrary>
export function usePrivateLibrary(book:Work,enabled=true){
  const persistent=book.source.kind!=='local'&&enabled
  const [storage,setStorage]=useState<'loading'|'saved'|'temporary'|'disabled'>(persistent?'loading':'temporary')
  const [items,setItems]=useState<Map<string,PrivateEntry>>(()=>new Map())
  const files=useRef(new Map<string,Blob>())
  const pending=useRef(false)
  useEffect(()=>{
    if(!persistent)return
    let alive=true
    listEntries(book.key).then(list=>{
      if(!alive)return
      setItems(new Map(list.map(e=>[anchorId(e),e])))
      setStorage('saved')
    }).catch(()=>{if(alive)setStorage('disabled')})
    return ()=>{alive=false}
  },[book,persistent])

  const load=useCallback(async(key:string)=>storage==='saved'?loadClip(book.key,key):files.current.get(key),[book.key,storage])
  async function save(changes:Change[]){
    if(storage==='loading'||pending.current)throw Error('正在读写本机记录，请稍后再试。')
    const next=new Map(items)
    for(const {entry} of changes){
      if(entry.ink||entry.note||entry.voice)next.set(anchorId(entry),entry)
      else next.delete(anchorId(entry))
    }
    if(next.size>maxItems&&next.size>items.size)throw Error('这部作品最多保存 '+maxItems+' 处批注与配音，请先导出并清理。')
    pending.current=true
    try{
      if(storage==='saved')await commitEntries(book.key,changes)
      else for(const {entry,clip} of changes){
        if(clip)files.current.set(anchorId(entry),clip)
        else if(!entry.voice)files.current.delete(anchorId(entry))
      }
      setItems(next)
    }catch{throw Error('本机存储不可用或空间不足，未保存。请先下载录音或复制批注。')}
    finally{pending.current=false}
  }
  return {items,storage,load,save}
}
