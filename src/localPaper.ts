import { useEffect, useRef, useState } from 'react'
import { message } from './model.ts'

// Store a single flattened image, separate from the small preference values.
// Some WebKit stores accept ArrayBuffers but reject Blobs, even within one session.
type ImageBytes={type:string;bytes:ArrayBuffer}
function localImage(action:'get'|'delete'|'put',image?:ImageBytes) {
  return new Promise<Blob|undefined>((resolve,reject)=>{
    const open=indexedDB.open('starpage-reader',1)
    open.onupgradeneeded=()=>open.result.createObjectStore('paper')
    open.onerror=()=>reject(open.error)
    open.onblocked=()=>reject(new Error('背景库正在使用中'))
    open.onsuccess=()=>{
      const db=open.result
      try {
        const transaction=db.transaction('paper',action==='get'?'readonly':'readwrite')
        const store=transaction.objectStore('paper')
        const request=action==='get'?store.get('photo'):action==='delete'?store.delete('photo'):store.put(image,'photo')
        transaction.oncomplete=()=>{
          const saved=request.result as ImageBytes|undefined
          if (saved?.bytes instanceof ArrayBuffer && (saved.type==='image/webp' || saved.type==='image/png')) {
            resolve(new Blob([saved.bytes],{type:saved.type}))
          } else resolve(undefined)
        }
        transaction.onabort=()=>reject(transaction.error)
      } catch (error) { reject(error) }
      finally { db.close() }
    }
  })
}

async function flatten(file:File) {
  if (file.size>20*1024*1024) throw new Error('请使用 20 MB 以内的图片。')
  const b=new Uint8Array(await file.slice(0,12).arrayBuffer())
  const signature=String.fromCharCode(...b)
  if (!(b[0]===255 && b[1]===216 && b[2]===255 || signature.startsWith('\x89PNG\r\n\x1a\n') ||
    signature.startsWith('RIFF') && signature.endsWith('WEBP'))) throw new Error('请选择 JPG、PNG 或 WebP 图片。')
  const image=new Image()
  image.src=URL.createObjectURL(file)
  try {
    await image.decode().catch(()=>{throw new Error('图片损坏或无法解码，请换一张。')})
    const {naturalWidth:w,naturalHeight:h}=image
    if (!w || !h || w*h>50_000_000) throw new Error('请将图片缩小到 5000 万像素以内。')
    const scale=Math.min(1,2048/Math.max(w,h))
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(w*scale))
    canvas.height=Math.max(1,Math.round(h*scale))
    const ctx=canvas.getContext('2d')
    if (!ctx) throw new Error('浏览器暂时无法处理背景图。')
    ctx.drawImage(image,0,0,canvas.width,canvas.height)
    return await new Promise<Blob>((resolve,reject)=>{
      canvas.toBlob(b=>b?resolve(b):reject(new Error('无法处理图片，请换一张。')),'image/webp',.86)
    })
  } finally { URL.revokeObjectURL(image.src) }
}

export function useLocalPaper(load:boolean,select:(active:boolean)=>void) {
  const [url,setUrl]=useState('')
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  const [error,setError]=useState('')
  const loaded=useRef(false)
  const mounted=useRef(false)
  useEffect(()=>{
    mounted.current=true
    return ()=>{mounted.current=false}
  },[])
  useEffect(()=>{
    if (!load || loaded.current) return
    let active=true
    setBusy(true)
    localImage('get').then(blob=>{
      if (active && blob) setUrl(URL.createObjectURL(blob))
    },()=>{
      if (active) setNotice('无法访问浏览器存储，所选图片仅本次阅读可用。')
    }).finally(()=>{
      if (active) {loaded.current=true; setBusy(false)}
    })
    return ()=>{active=false}
  },[load])
  useEffect(()=>()=>{if (url) URL.revokeObjectURL(url)},[url])

  async function change(file?:File) {
    if (busy) return
    setBusy(true); setError('')
    try {
      const next=file?await flatten(file):undefined
      if (!mounted.current) return
      try {
        if (next) await localImage('put',{type:next.type,bytes:await next.arrayBuffer()})
        else await localImage('delete')
        setNotice('')
      } catch {
        setNotice(next?'浏览器未能保存新图片，刷新后将恢复之前的背景。':'已停用背景，浏览器未能清除存储，请在网站设置中清除。')
      }
      if (mounted.current) {
        setUrl(next?URL.createObjectURL(next):'')
        select(!!next)
      }
    } catch (e) { setError(message(e)) }
    finally { if (mounted.current) setBusy(false) }
  }
  return {url,busy,error,notice,change}
}
