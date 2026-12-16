import {useCallback, useEffect, useState} from 'react'
import {listedByKey, prefersLite, type Preferences} from './library.ts'
import {hasSampleEdition, loadLite, type LiteImages} from './lite.ts'
import {message, type Book} from './model.ts'

// Avoid loading an original image even briefly while the lightweight index is being checked.
export function useQuality(book:Book, prefs:Preferences, setPrefs:(p:Preferences)=>void) {
  const listing=listedByKey.get(book.key)
  const ready=!!listing?.lite||hasSampleEdition(book.source)
  const supported=ready || book.source.kind==='github'
  const available=supported && (book.comic.lite??ready)
  const [lite,setLite]=useState<boolean>(()=>{
    if (!supported) return false
    if (typeof history.state?.lite==='boolean') return history.state.lite
    return available && prefersLite(prefs.quality,book.comic.chapters.reduce((n,c)=>n+c.pages.length,0))
  })
  const [images,setImages]=useState<LiteImages>()
  const [error,setError]=useState('')
  const [attempt,setAttempt]=useState(0)
  const retry=()=>{setError('');setAttempt(n=>n+1)}
  const choose=useCallback((value:boolean)=>{
    if (lite===value) return
    history.replaceState({...history.state,lite:value},'')
    setLite(value)
    setError('')
    setPrefs({...prefs,quality:value?'lite':'original'})
  },[lite,prefs,setPrefs])
  useEffect(()=>{
    if (!lite || images) return
    const request=new AbortController()
    loadLite(book.source,book.comic,listing?.lite??{},request.signal).then(result=>{
      if (!request.signal.aborted) setImages(result)
    }).catch(e=>{
      if (!request.signal.aborted) setError(message(e))
    })
    return ()=>request.abort()
  },[book,lite,listing,images,attempt])
  return {lite,supported,available,images:lite?images:undefined,choose,error,retry}
}
