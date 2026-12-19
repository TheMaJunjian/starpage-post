import { parseCut } from '../src/audioFiles.ts'
import { itemText, readingSteps } from '../src/transcript.ts'
import { resolveEdition } from '../src/editions.ts'
import { focusOf, focusPosition, sceneAt } from '../src/guided.ts'
import { mediaFiles,externalVideo } from '../src/video.ts'
import { videoLink, novelLink, PUBLIC_URL, readerLink } from '../src/sources.ts'

function index(params,key) {
  if (!params.has(key)) return 0
  const text=params.get(key)
  if (!/^[1-9][0-9]*$/.test(text)||!Number.isSafeInteger(Number(text))) throw new Error(key+' 需要从 1 开始的整数。')
  return Number(text)-1
}

// The reader gracefully recovers from stale links. An acceptance report must say when it would do so.
export function publicTarget(input,source,work,novel,video=false) {
  if (!input.startsWith(PUBLIC_URL+'?')) return
  const q=new URL(input).searchParams
  const keys=['ch','t','id','page','p','sel','lang','images','focus','cue','line','pace','phase']
  if (!keys.some(k=>q.has(k))) return
  const ch=index(q,'ch')
  const language=q.get('lang')??''
  if(video){
    if(keys.some(k=>!['id','ch','t'].includes(k)&&q.has(k)))throw Error('视频观看位置含有其他作品的参数。')
    const chapter=q.has('id')?work.chapters.findIndex(c=>c.id===q.get('id')):ch
    const episode=work.chapters[chapter]
    if(!episode)throw Error('视频集数或编号不存在。')
    if(q.has('t')&&(!/^\d+$/.test(q.get('t'))||!Number.isSafeInteger(Number(q.get('t')))))throw Error('播放时间需要非负整数秒。')
    const seconds=Number(q.get('t')??0)
    return {reader:videoLink({source,video:work},chapter,seconds),files:mediaFiles([episode]),chapter:chapter+1,
      ...(episode.id&&{id:episode.id}),seconds,externalUnverified:externalVideo(episode.src),timeVerified:false,
      ...(q.has('ch')&&chapter!==ch&&{relocatedFrom:ch+1})}
  }
  if(q.has('t'))throw Error('非视频作品不支持视频时间参数。')
  if (novel) {
    if (['page','images','focus','cue','line','pace','phase'].some(k=>q.has(k))) throw new Error('小说阅读位置含有漫画参数。')
    const chapter=q.has('id')?work.chapters.findIndex(c=>c.id===q.get('id')):ch
    const part=work.chapters[chapter]
    if (!part) throw new Error('链接中的小说章节或编号不存在。')
    const paragraph=index(q,'p')
    const translated=language?part.translations?.[language]:undefined
    if (language&&!translated) throw new Error('链接指定的章节没有该语言的译文。')
    const target=translated?.src??part.src
    const cut=q.get('sel')
    if(cut!==null&&!parseCut(cut))throw Error('小说选句范围无效。')
    const reader=novelLink({source,novel:work},{chapter,paragraph,language,cut})
    return {reader,files:[target],chapter:chapter+1,id:part.id,paragraph:paragraph+1,language,...(cut&&{cut}),
      ...(q.has('ch')&&chapter!==ch&&{relocatedFrom:ch+1})}
  }
  if (q.has('id')||q.has('p')||q.has('sel')) throw new Error('漫画阅读位置含有小说参数。')
  const p=index(q,'page')
  const page=work.chapters[ch]?.pages[p]
  if (!page) throw new Error('链接指定的话数或页码不存在。')
  const explicit={focus:q.get('focus')??undefined,cue:q.get('cue')??undefined,line:q.get('line')??undefined,
    pace:q.get('pace')??undefined,phase:q.get('phase')??undefined}
  const location=focusPosition(page,explicit)
  for (const key of ['focus','cue','line','pace','phase']) {
    if (q.has(key)&&location[key]!==explicit[key]) throw new Error('链接中的 '+key+' 与该页的阅读方式、画格或台词不符。')
  }
  const focus=focusOf(page,location)
  const edition=resolveEdition(work,{language,images:q.has('images')?q.get('images')==='1':undefined})
  const translation=page.translations?.[edition.language]
  if (language&&!translation) throw new Error('链接指定的页面没有该语言的翻译。')
  if (q.has('images')&&!['0','1'].includes(q.get('images'))) throw new Error('图片翻译开关 images 需要 0 或 1。')
  if (q.get('images')==='1'&&!translation?.src) throw new Error('链接指定的页面没有对应译图。')
  const files=new Set([page.src])
  const voice=location.cue&&!location.phase&&['linked','dialogue','transcript'].includes(focus)&&page.audio?.[location.cue]
  if(voice)files.add(voice)
  if (focus!=='transcript'&&edition.images&&translation?.src) files.add(translation.src)
  const step=focus==='transcript'?readingSteps(page).find(s=>s.id===location.cue):undefined
  // A partial translation is valid. Say when the selected caption falls back
  // to the printed original without returning the text of the line.
  const subtitle=step&&language&&step.kind!=='pause'
    ?itemText(page,step,edition.language)?'translation':'originalFallback':undefined
  if (focus==='dialogue'||focus==='linked') {
    const step=page.dialogue.lines.findIndex(l=>l.id===location.cue)+1
    if (focus==='dialogue'||step) {
      // A language with only signs leaves the current original dialogue in place.
      const sceneOnly=translation?.sceneText&&!translation.text&&!translation.lines
      if (language&&((!translation?.lines&&!sceneOnly)||edition.images)) throw new Error('该位置无法按链接指定的语言逐句阅读。')
      files.add(sceneAt(page,step,'story',location.phase).src)
    }
  }
  const pos={chapter:ch,page:p,...location}
  const reader=readerLink(source,pos,PUBLIC_URL,edition,q.get('quality')==='lite')
  return {reader,files:[...files],chapter:ch+1,page:p+1,language:edition.language,...location,...subtitle&&{subtitle}}
}
