import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseManifest, serialize, sourceKey } from '../src/model.ts'
import { parseVideo, videoPath, initialScreening, videoTime, mediaFiles, MAX_VIDEO, MAX_VTT, clipsOf } from '../src/video.ts'
import { visibleClips, clipCaption } from '../src/clipAccess.ts'
import { identity } from '../src/lite.ts'
import { parseVtt, mediaProblem } from '../src/mediaChecks.ts'
import { inspectVideo, looksLikeVideo } from '../src/videoChecks.ts'
import { inspectComic } from '../src/checks.ts'
import { checkTarget, folderTarget, roots, repairRequest, commandFor } from '../src/checkInputs.ts'
import { sourceFromQuery, readerLink, PUBLIC_URL, rawUrl, videoLink, parseRepo, repoSource, sourcePath, loadLocal, loadRepo } from '../src/sources.ts'
import { videoMetadata, formatOf, matchesFormat, browse, defaults } from '../src/catalog.ts'
import { manifestLink } from '../src/autoListing.ts'
import { inspectDirectory } from '../scripts/inspect-directory.mjs'
import { webEdition } from '../scripts/compress-comic.mjs'
import { reviewRelease } from '../scripts/release-review.mjs'
import { prepareVolume,createPackages } from '../src/publish.ts'
import { unzipSync } from 'fflate'

const root='public/samples/beacon'
const tide='public/samples/tide'
const bytes=path=>readFileSync(path)
const raw=(root,name)=>JSON.parse(bytes(root+'/'+name+'.json'))
const show=raw(root,'video')
const movie=parseVideo(show)
const comic=raw(tide,'comic')
const page=comic.chapters[0].pages[0]
const text=JSON.stringify(show)
const inspect=manifest=>inspectVideo({text:JSON.stringify(manifest),scope:'manifest'}).report
function workspace(t){
  const root=mkdtempSync(join(tmpdir(),'post-screen-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  return root
}
function local(name,content,dir=''){
  const file=new File([content],name)
  Object.defineProperty(file,'webkitRelativePath',{value:'film/'+dir+name})
  return file
}

test('one file and a title suffice for watching, with no second form, cover or caption requirement',()=>{
  const minimal={title:'响',chapters:[{src:'影片/1.MP4'}]}
  const parsed=parseVideo(minimal)
  assert.equal(looksLikeVideo(JSON.stringify(minimal)),true)
  assert.equal(looksLikeVideo(JSON.stringify({title:'book',chapters:[{src:'1.md'}]})),false)
  assert.equal(parsed.cover,'')
  assert.equal(parsed.chapters[0].title,'第 1 集')
  assert.ok(inspect(minimal).ok)
  assert.deepEqual(mediaFiles(parsed.chapters),['影片/1.MP4'])
  assert.deepEqual(mediaFiles([{src:'https://cdn.example.org/a.mp4',subtitles:{en:'a.vtt'}}]),['a.vtt'])
  for(const invalid of [{chapters:[]},{version:22},{chapters:[{src:'a.mp4',id:'a'},{src:'b.webm',id:'a'}]},
    {chapters:[{src:'a.mp4'},{src:'a.mp4'}]},{chapters:[{src:'a.mp4',subtitles:{en:'https://cdn.example.org/a.vtt'}}]},
    {chapters:[{src:'a.webm',subtitles:{en:'a.vtt',EN:'b.vtt'}}]},{privateNotes:'draft'},{chapters:[{src:'a.webm',poster:'x.jpg'}]}])
    assert.equal(inspect({...minimal,...invalid}).ok,false,JSON.stringify(invalid))
  assert.ok(inspect({...minimal,chapters:[{src:'a.mp4',id:'a'},{src:'a.mp4',id:'b'}]}).ok)
  assert.equal(inspectVideo({scope:'manifest',text:'{"title":"one","title":"two"}'}).report.issues[0].code,'duplicate_key')
})

test('video paths are local or a bare public HTTPS file, never a local host, token, page or embedded script',()=>{
  for(const src of ['//files.example.org/e.mp4','data:video/mp4,x','../file.mp4','C:/file.mp4','.draft/a.mp4',
    'a/../x.webm','/x.webm','secret?x.mp4','http://example.org/show.mp4','https://host.lan/f.mp4',
    'https:////files.example.org/v.mp4','https://files.example.org:443/v.mp4','https://user:pass@files.example.org/f.mp4','https://127.0.0.1/a.mp4','https://[::1]/f.webm','https://localhost/x.mp4',
    'https://files.example.org:81/x.mp4','https://files.example.org/show.html','https://files.example.org/show.mp4?token=x',
    'https://files.example.org/show.mp4#t=5','https://files.example.org/what%2f.mp4','https://files.example.org/a b.mp4'])
    assert.throws(()=>videoPath(src,'片段'),undefined,src)
  assert.equal(videoPath('https://files.example.org/1%20A.mp4','片段'),'https://files.example.org/1%20A.mp4')
})

test('the offline checker accounts for media, checks sizes, signatures, subtitle language and cue timing, and never fetches',t=>{
  t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected network')})
  const result=inspectDirectory(root,{release:true,strict:true,required:[{kind:'any',code:'en'}]})
  assert.ok(result.report.ok)
  assert.equal(result.report.summary.checkedFiles,7)
  assert.deepEqual(result.report.media.languages,[{code:'zh-Hans',covered:2},{code:'en',covered:2}])
  assert.equal(inspectDirectory(root,{required:[{code:'fr',kind:'text'}]}).report.issues[0].code,'missing_subtitle_language')
  assert.equal(inspectDirectory(root,{required:[{code:'en',kind:'scene'}]}).report.ok,false)
  assert.equal(inspectDirectory(root,{requireTrailer:true}).report.ok,false)
  const temp=workspace(t)
  cpSync(root,temp,{recursive:true})
  writeFileSync(join(temp,'night.mp4'),'version https://git-lfs.github.com/spec/v1\n')
  writeFileSync(join(temp,'night.zh.vtt'),'WEBVTT\n\n00:03.000 --> 00:01.000\nA')
  writeFileSync(join(temp,'dawn.mp4'),'bad data')
  writeFileSync(join(temp,'draft.md'),'private')
  const failed=inspectDirectory(temp,{release:true}).report
  assert.deepEqual(failed.issues.map(i=>i.code).sort(),['extra_files','invalid_video','invalid_vtt','lfs_pointer'])
  assert.match(repairRequest(failed),/VIDEO_PROMPT\.txt/)
  assert.match(commandFor(failed),/check-video\.mjs/)
  assert.equal(mediaProblem('large.webm',MAX_VIDEO+1).code,'media_too_large')
  assert.equal(mediaProblem('x.vtt',MAX_VTT+1).code,'media_too_large')
  assert.equal(mediaProblem('x.vtt',2,new Uint8Array([255,255])).code,'invalid_vtt')
  assert.equal(mediaProblem('a.mp4',0).code,'empty_media')
  assert.equal(globalThis.fetch.mock.callCount(),0)
})

test('plain WebVTT includes cue IDs, BOM, line breaks, comments and time settings, with no embedded styling',()=>{
  const vtt='\uFEFFWEBVTT\r\n\r\nNOTE meta\r\nignored\r\n\r\nline-1\r\n00:00.100 --> 00:01.500 align:center\r\nA\r\nB\r\n\r\n00:01:05.000 --> 00:01:06.000\r\nC'
  assert.deepEqual(parseVtt(vtt),[{start:.1,end:1.5,text:'A\nB'},{start:65,end:66,text:'C'}])
  for(const s of ['bad','WEBVTT','WEBVTT\n\nSTYLE\n::cue{}','WEBVTT\n\n00:00.000 --> 00:01.000\n\n',
    'WEBVTT\n\n00:00.000 --> 01:90.000\nx','WEBVTT\n\n00:01.000 --> 00:04.000\nx\n\n00:00.900 --> 00:04.000\ny'])
    assert.throws(()=>parseVtt(s))
})

test('comic clips retain dialogue identifiers and translations, never leak the next cell or change lite identity',()=>{
  const book=parseManifest(comic),p=book.chapters[0].pages[0]
  const [clip]=clipsOf(book)
  assert.equal(clipCaption(p,clip,'en'),'Before dawn, the lighthouse wrote back.')
  assert.equal(clipCaption(p,clip,'ja'),'天亮前，灯塔回了信。')
  assert.deepEqual(parseManifest(JSON.parse(serialize(book))),book)
  const plain=structuredClone(book)
  delete plain.chapters[0].pages[0].clips
  assert.equal(identity(plain),identity(book))
  for(const focus of ['panels','spotlight','transcript']){
    const cue=focus==='transcript'?'reply':'dawn'
    assert.deepEqual(visibleClips(p,{focus,cue:focus==='transcript'?'letter':'night'}),[])
    assert.deepEqual(visibleClips(p,{focus,cue}),[clip])
  }
  const plainClip={src:'film.mp4'}
  assert.deepEqual(visibleClips({...p,clips:[plainClip]},{focus:'panels',cue:'dawn'}),[])
  assert.deepEqual(visibleClips({...p,clips:[plainClip]},{focus:'page'}),[plainClip])
  const linked=raw('public/samples/ferry','comic')
  const first=linked.chapters[0].pages[0]
  first.clips=[{lineId:'why',src:'clip.webm'}]
  const guide=parseManifest(linked).chapters[0].pages[0]
  assert.ok(guide.clips[0].panelId)
  assert.equal(visibleClips(guide,{focus:'linked',cue:'boat'}).length,0)
  assert.equal(visibleClips(guide,{focus:'linked',cue:'why',phase:'before'}).length,0)
  assert.equal(visibleClips(guide,{focus:'linked',cue:'why'}).length,1)
  const minimal={title:'x',chapters:[{pages:[{src:'a.jpg',clips:[plainClip]}]}]}
  assert.equal(parseManifest(JSON.parse(serialize(parseManifest(minimal)))).chapters[0].pages[0].clips[0].src,plainClip.src)
})

test('invalid clip references fail publishing while an existing comic still reads without the bad enhancement',()=>{
  for(const bad of [{panelId:'unknown'},{lineId:'missing'},{panelId:'night',lineId:'reply'},{end:0},{start:-1},{start:4,end:4},
    {start:'0'},{link:'bad'},{subtitles:{en:'movie.srt'}},{src:'file://movie.mp4'}]){
    const raw={...comic,chapters:[{pages:[{...page,clips:[{src:'clip.mp4',...bad}]}]}]}
    assert.equal(inspectComic({scope:'manifest',text:JSON.stringify(raw)}).report.ok,false)
    const safe=parseManifest(raw,{reading:true}).chapters[0].pages[0]
    assert.equal(safe.clips,undefined)
    assert.equal(safe.transcript.length,2)
    assert.equal(safe.panels.length,2)
  }
})

test('stable episode IDs preserve resume and links across reorder, independent of comics at the same repository path',()=>{
  const s=parseRepo('https://github.com/me/library/blob/main/films/01/video.json')
  assert.equal(sourcePath(s),'films/01/video.json')
  assert.equal(manifestLink(s),'https://github.com/me/library/blob/main/films/01/video.json')
  assert.notEqual(sourceKey(s),sourceKey(repoSource(s.repo,s.ref,s.path)))
  assert.deepEqual(sourceFromQuery(new URL(readerLink(s)).searchParams),s)
  const book={video:movie,source:s}
  const q=new URL(videoLink(book,1,3.75)).searchParams
  assert.equal(q.get('format'),'video')
  assert.equal(q.get('t'),'3')
  const reordered={...movie,chapters:[...movie.chapters].reverse()}
  assert.deepEqual(initialScreening(reordered,q),{chapter:0,seconds:3})
  const old={src:'dawn',chapter:1,seconds:4.25,duration:8}
  assert.deepEqual(initialScreening(reordered,new URLSearchParams(),old),{chapter:0,seconds:4.25})
  assert.deepEqual(initialScreening(reordered,new URLSearchParams(),{...old,seconds:8}),{chapter:1,seconds:0})
  assert.deepEqual(initialScreening(movie,new URLSearchParams('ch=17&t=-1'),old),{chapter:0,seconds:0})
  assert.equal(videoTime(3621.9),'1:00:21')
  const entry=videoMetadata(s,movie)
  assert.equal(formatOf(entry),'video')
  for(const name of ['comic','single','series','novel','preview'])assert.equal(matchesFormat(entry,name),false)
  const matches=browse([entry],{...defaults,format:'video',query:'短剧',language:'en'},{favorites:[],marks:{}})
  assert.equal(matches.selection.length,1)
})

test('only a video manifest is loaded for a listed video and it never falls back to its neighboring comic',async t=>{
  const s=parseRepo('me/library','main','video.json')
  let ok=true
  const requests=[]
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(options.credentials,'omit')
    requests.push(url)
    return ok?new Response(text):new Response(null,{status:404})
  })
  const signal=new AbortController().signal
  const book=await loadRepo(s,signal,true)
  assert.equal(book.video.title,show.title)
  assert.deepEqual(requests,[rawUrl(s,'video.json')])
  ok=false
  await assert.rejects(()=>loadRepo(s,signal,true))
  assert.deepEqual(requests,[rawUrl(s,'video.json'),rawUrl(s,'video.json')])
})

test('multi-work local import and the browser checker can select a nested film, and report path and subtitle mistakes',async()=>{
  const files=['video.json','poster.webp',...mediaFiles(movie.chapters)].map(name=>local(name,bytes(root+'/'+name),'books/film/'))
  const set=[...files,local('comic.json','{}','books/comic/')]
  const original=folderTarget(set)
  assert.deepEqual(roots(original),['books/comic','books/film'])
  const settings={decode:false,signal:new AbortController().signal,progress:()=>{}}
  assert.equal((await checkTarget(original,'books/film',settings)).ok,true)
  await assert.rejects(()=>loadLocal(set),e=>e.paths.length===2)
  const book=await loadLocal(set,'books/film/video.json')
  assert.deepEqual(book.video,movie)
  assert.equal(book.localFile('night.mp4').name,'night.mp4')
  assert.match(book.image('night.mp4'),/^blob:/)
  book.release()
  const bad=folderTarget([...files.filter(f=>!['dawn.mp4','night.zh.vtt'].includes(f.name)),local('DAWN.mp4','n','books/film/')])
  const failed=await checkTarget(bad,'books/film',settings)
  assert.deepEqual(failed.issues.map(i=>i.code).sort(),['missing_subtitle','path_case'])
})

test('only opt-in comic exports carry media and its references, and the CLI web edition preserves the video bytes',async t=>{
  const files=['comic.json','sheet.webp','reply.mp4'].map(name=>local(name,bytes(tide+'/'+name)))
  const book=await loadLocal(files)
  const build=opts=>prepareVolume(book,[true],'影片','作者',{format:'original',...opts})
  assert.equal(build({}).media.size,0)
  assert.throws(()=>build({clips:true}),/画格/)
  assert.throws(()=>build({clips:true,panels:true}),/原句/)
  const volume=build({clips:true,panels:true,printed:true})
  const zip=await createPackages(volume,new AbortController().signal,()=>{})
  const data=unzipSync(new Uint8Array(await zip.main.arrayBuffer()))
  const [clip]=clipsOf(parseManifest(JSON.parse(new TextDecoder().decode(data['comic.json']))))
  assert.ok(Buffer.from(data[clip.src]).equals(bytes(tide+'/reply.mp4')))
  assert.equal(clip.panelId,'dawn')
  const path=join(workspace(t),'published')
  const result=await webEdition(tide,path)
  assert.equal(result.mediaFiles,1)
  assert.ok(bytes(path+'/clips/00001.mp4').equals(bytes(tide+'/reply.mp4')))
  assert.ok(inspectDirectory(path,{release:true,strict:true}).report.ok)
})

test('incremental video review changes only the subtitle and identifies the correct episode',async t=>{
  const path=workspace(t),dir=join(path,'release'),previous=join(path,'before.json')
  cpSync(root,dir,{recursive:true})
  assert.ok((await reviewRelease([dir,'--video','--snapshot',previous])).ok)
  writeFileSync(join(dir,'dawn.en.vtt'),'WEBVTT\n\n00:00.000 --> 00:02.000\nTest\n')
  const next=await reviewRelease([dir,'--previous',previous])
  assert.equal(next.local.format,'video')
  assert.deepEqual(next.local.diff.modified,['dawn.en.vtt'])
  assert.deepEqual(next.local.diff.chapters,[2])
})

test('online acceptance verifies stable video destinations, ignores external hosts and never reports unverified media as complete',async t=>{
  const s=parseRepo('me/library','main','films/video.json')
  const url=readerLink(s)
  const external={...show,cover:undefined,chapters:[{id:'first',src:'https://cdn.example.net/a.mp4'}]}
  const entries=new Map([[PUBLIC_URL,'星页邮局<script type="module"></script><div id="root"></div>'],
    [rawUrl(s,'video.json'),JSON.stringify(external)],[PUBLIC_URL+'catalog.json',JSON.stringify({version:1,works:[videoMetadata(s,parseVideo(external))]})]])
  const calls=[]
  t.mock.method(globalThis,'fetch',async(url)=>{
    calls.push(url)
    assert.ok(entries.has(url),url)
    return new Response(entries.get(url))
  })
  const a=await reviewRelease(['--published',url+'&ch=1&id=first&t=3','--all','--catalog','--listed'])
  assert.ok(a.ok,JSON.stringify(a))
  assert.equal(a.published.target.seconds,3)
  assert.equal(a.published.media.externalUnverified,1)
  assert.equal(a.published.complete,false)
  assert.ok(!calls.some(url=>url.includes('cdn.example')))
  for(const suffix of ['&id=lost','&ch=3','&t=-1','&page=1','&t=4&t=1']){
    const q=await reviewRelease(['--published',url+suffix]).catch(()=>({ok:false}))
    assert.equal(q.ok,false,suffix)
  }
})

test('episode subscription keeps stable identities across subtitle edits and detects a new episode',async()=>{
  const {baseline,additions,watched,withPages}=await import('../src/subscriptions.ts')
  const book={video:parseVideo({title:'订阅',chapters:[{src:'first.mp4',id:'one'}]})}
  const watch=baseline(book)
  assert.equal(watch.kind,'video')
  assert.deepEqual(watched([{key:'example',baseline:watch}]),[{key:'example',baseline:watch}])
  book.video.chapters[0]={...book.video.chapters[0],src:'new.webm',title:'海港',subtitles:{en:'port.vtt'}}
  assert.deepEqual(additions(watch,book),[])
  assert.deepEqual(await withPages(book),watch)
  book.video.chapters.push({id:'two',src:'two.mp4',title:'码头'})
  assert.deepEqual(additions(watch,book),[1])
})
