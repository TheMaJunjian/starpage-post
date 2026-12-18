import {useCallback, useEffect, useState} from 'react'
import {listedByKey, prefersLite, type Preferences} from './library.ts'
import {hasSampleEdition, loadLite, type LiteImages} from './lite.ts'
import {previewLite} from './publish.ts'
import {message, type Book, type Page} from './model.ts'

// Avoid loading an original image even briefly while the lightweight index is being checked.
export function useQuality(book:Book, prefs:Preferences, setPrefs:(p:Preferences)=>void,proof?:Page) {
  const listing=listedByKey.get(book.key)
  const ready=!!listing?.lite||hasSampleEdition(book.source)
  const supported=!!proof || ready || book.source.kind==='github'
  const available=!!proof || supported && (book.comic.lite??ready)
  const [lite,setLite]=useState<boolean>(()=>{
    if (proof||!supported) return false
    if (typeof history.state?.lite==='boolean') return history.state.lite
    return available && prefersLite(prefs.quality,book.comic.chapters.reduce((n,c)=>n+c.pages.length,0))
  })
  const [images,setImages]=useState<LiteImages>()
  const [local,setLocal]=useState<{page:Page;images?:LiteImages;error?:string}>()
  const [error,setError]=useState('')
  const [attempt,setAttempt]=useState(0)
  const retry=()=>{setError('');setAttempt(n=>n+1)}
  const choose=useCallback((value:boolean)=>{
    if (lite===value) return
    if (!proof) {
      const url=new URL(location.href)
      if(book.source.kind==='github'&&/^[a-f0-9]{40}$/.test(book.source.ref)){
        url.searchParams.set('quality',value?'lite':'original')
        if(value&&/^[a-f0-9]{40}$/.test(history.state?.liteRef))url.searchParams.set('liteRef',history.state.liteRef)
        else url.searchParams.delete('liteRef')
      }
      history.replaceState({...history.state,lite:value},'',url.href.replaceAll('%2F','/'))
    }
    else setLocal(undefined)
    setLite(value)
    setError('')
    setPrefs({...prefs,quality:value?'lite':'original'})
  },[lite,prefs,setPrefs,proof])
  useEffect(()=>{
    if (proof || !lite || images) return
    const request=new AbortController()
    const fixed=history.state?.liteRef
    const pinned=book.source.kind==='github'&&/^[a-f0-9]{40}$/.test(book.source.ref)&&typeof fixed==='string'&&/^[a-f0-9]{40}$/.test(fixed)
    loadLite(book.source,book.comic,pinned?{ref:fixed}:listing?.lite??{},request.signal).then(result=>{
      if (!request.signal.aborted) setImages(result)
    }).catch(e=>{
      if (!request.signal.aborted) setError(message(e))
    })
    return ()=>request.abort()
  },[book,lite,listing,images,attempt,proof])
  useEffect(()=>{
    if (!lite||!proof) return
    const request=new AbortController()
    setLocal(undefined)
    previewLite(book,proof,request.signal).then(result=>{
      if (!request.signal.aborted) setLocal({page:proof,images:result})
    }).catch(e=>{
      if (!request.signal.aborted) setLocal({page:proof,error:message(e)})
    })
    return ()=>request.abort()
  },[book,proof,lite,attempt])
  if (proof) {
    const data=lite&&local?.page===proof?local:undefined
    return {lite,supported,available,images:data?.images,choose,error:data?.error??'',retry}
  }
  return {lite,supported,available,images:lite?images:undefined,choose,error,retry}
}
