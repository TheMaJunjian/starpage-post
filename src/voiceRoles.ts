import type { Comic } from './model.ts'
import { fingerprint, type VoicePrefs } from './notebook.ts'
import { dots } from './transcript.ts'

export const defaultVoices:VoicePrefs={enabled:true,names:'auto',online:false,picks:{}}
export type Delivery={voice?:SpeechSynthesisVoice; pitch:number; announce:boolean}
export const roleId=(name?:string)=>name?'s'+fingerprint(name):'n'
export const languageKey=(lang:string)=>lang.toLowerCase().replaceAll('_','-')
export const voiceId=(v:SpeechSynthesisVoice)=>fingerprint(JSON.stringify([v.voiceURI,v.name,languageKey(v.lang),v.localService]))

// Establish the cast once, independently of the page where playback starts.
// Never use this list for the visible controls, which have a narrower scope.
const cache=new WeakMap<Comic,string[]>()
export function castOf(comic:Comic){
  const known=cache.get(comic)
  if(known)return known
  const names=new Set<string>()
  for(const ch of comic.chapters)for(const p of ch.pages){
    for(const row of p.transcript??p.dialogue?.lines??[]){
      if(row.speaker&&row.text&&!dots(row.text))names.add(row.speaker)
    }
  }
  const result=[...names]
  cache.set(comic,result)
  return result
}

// zh-Hans is common in manifests, zh-CN on devices. Do not assign a
// Cantonese voice to a Mandarin line just to obtain a second voice.
function family(key:string){
  const base=key.split('-')[0]
  if(base==='zh'&&/-(hk|mo|yue)(-|$)/.test(key))return 'yue'
  return base==='cmn'?'zh':base
}
function rank(key:string,voice:SpeechSynthesisVoice){
  const code=languageKey(voice.lang)
  const region=(s:string)=>s.includes('-hant')||s.includes('-tw')?'tw':'cn'
  const near=code===key?0:family(key)==='zh'&&region(key)===region(code)?1:2
  return (voice.localService?0:10)+near*2+(voice.default?0:1)
}
// Firefox on Windows can list both the OneCore and Desktop variants of
// one voice. Keep both selectable but prefer distinct voices for the cast.
function timbre(v:SpeechSynthesisVoice){
  const name=v.name.startsWith('Microsoft ')?v.name.split(' - ')[0].replace(/ Desktop$/,''):v.name
  return languageKey(v.lang)+'/'+name.toLowerCase()
}
export function planVoices(names:string[],lang:string,inventory:SpeechSynthesisVoice[],prefs=defaultVoices){
  const key=languageKey(lang)
  const matching=new Map<number,SpeechSynthesisVoice>()
  for(const v of inventory){
    if(v.lang&&family(languageKey(v.lang))===family(key))matching.set(voiceId(v),v)
  }
  const pool=[...matching.values()].filter(v=>v.localService||prefs.online)
    .sort((a,b)=>rank(key,a)-rank(key,b)||a.name.localeCompare(b.name)||voiceId(a)-voiceId(b))
  const ids=new Map(pool.map(v=>[voiceId(v),v]))
  const distinct=new Map<string,SpeechSynthesisVoice>()
  for(const v of pool)if(!distinct.has(timbre(v)))distinct.set(timbre(v),v)
  const assigned=new Map<string,SpeechSynthesisVoice>()
  const used=new Map<string,number>()
  function assign(role:string,v:SpeechSynthesisVoice){
    assigned.set(role,v)
    const name=timbre(v)
    used.set(name,(used.get(name)??0)+1)
  }
  // Reserve explicit choices before filling vacant roles. Give the first
  // distinct voices to named characters, then the narrator.
  for(const role of names){
    const choice=ids.get(prefs.picks[roleId(role)])
    if(choice)assign(role,choice)
  }
  const narrator=ids.get(prefs.picks.n)
  // A hand-picked narrator may share a voice when the alternative would
  // force two different speakers to sound identical.
  const priority=(v:SpeechSynthesisVoice)=>used.has(timbre(v))?2:narrator&&timbre(v)===timbre(narrator)?1:0
  const queue=[...distinct.values()].sort((a,b)=>priority(a)-priority(b))
  let next=0
  if(pool.length){
    for(const role of names){
      if(assigned.has(role))continue
      assign(role,queue[next%queue.length])
      next++
    }
    assigned.set('',narrator??pool.find(v=>!used.has(timbre(v)))??pool[0])
  }
  const order=new Map(names.map((name,i)=>[name,i]))
  function delivery(speaker=''):Delivery{
    if(!prefs.enabled)return {pitch:1,announce:true}
    const voice=assigned.get(speaker)
    const shared=distinct.size<2||!voice||(used.get(timbre(voice))??0)>1
    const announce=prefs.names==='always'||(prefs.names==='auto'&&shared)
    // Some engines ignore pitch. Keep the name fallback on a shared voice.
    const pitch=speaker&&distinct.size<2?((order.get(speaker)??0)%2?0.92:1.08):1
    return {voice,pitch,announce}
  }
  return {pool,toneCount:distinct.size,hasRemote:[...matching.values()].some(v=>!v.localService),delivery}
}
