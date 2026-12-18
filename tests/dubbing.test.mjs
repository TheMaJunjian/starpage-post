import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {audioFiles,audioProblem,readAudio,proseText,sentences} from '../src/audioFiles.ts'
import {anchorId,comicChoices,comicTrack,cutOf,proseChoices,readAnchor,trackIndex,validCut} from '../src/readerAnchors.ts'
import {pack,unpack,mergeEntries,verifiedAudio} from '../src/personalLibrary.ts'
import {comicSpot,readSpot,spotId} from '../src/notebook.ts'
import {blocksOf,parseNovel,initialPlace} from '../src/novel.ts'
import {chapterProblem,chapterLimits} from '../src/novelChecks.ts'
import {novelLink} from '../src/sources.ts'
import {parseManifest,parsePage,serialize} from '../src/model.ts'
import {prepareVolume} from '../src/publish.ts'
import {identity} from '../src/lite.ts'
import {readingPlan} from '../src/readingPlan.ts'
import {inspectDirectory} from '../scripts/inspect-directory.mjs'

const root='public/samples/ferry'
const data=JSON.parse(readFileSync(join(root,'comic.json'),'utf8'))
const comic=parseManifest(data)
const work={comic,source:{kind:'sample',id:'ferry'}}
const at=comicSpot(work,{chapter:0,page:0,focus:'linked',cue:'why'},{language:'',images:false})
const clip=()=>new Blob([readFileSync(join(root,'audio/why.wav'))],{type:'audio/wav'})
const novel=parseNovel({version:1,title:'短篇',author:'甲',chapters:[{id:'x',title:'相逢',src:'a.md',audio:{'1.2':'v.ogg',2:'p.wav'}}]})
const text='# 相逢\n\n**你听**见了吗？“我听见了！” 🌊\n\n> 海浪。\n\n---'
const chapter={blocks:blocksOf(text,'a.md','相逢'),markdown:true,chapter:0,language:''}

test('nine author takes are offline, individually playable and independent from the lite image index',()=>{
  const clips=audioFiles(comic)
  assert.equal(clips.length,9)
  for(const name of clips){
    const bytes=readFileSync(join(root,name))
    assert.equal(audioProblem(name,bytes.length,bytes),undefined)
    assert.equal(bytes.readUInt32LE(24),24000)
    assert.equal(bytes.readUInt32LE(40),bytes.length-44)
  }
  const noAudio=JSON.parse(serialize(comic))
  for(const c of noAudio.chapters)delete c.pages[0].audio
  assert.equal(identity(comic),identity(parseManifest(noAudio)))
  const {report}=inspectDirectory(root,{release:true,strict:true})
  assert.equal(report.ok,true)
  assert.equal(report.summary.audioFiles,9)
  assert.deepEqual(readingPlan(comic).dubbing,{files:9,clips:9,locations:[{ch:1,page:1,clips:5},{ch:2,page:1,clips:4}]})
  assert.equal(readingPlan(parseManifest(noAudio)).dubbing,undefined)
  assert.equal(readingPlan(novel).dubbing.clips,2)
  assert.equal(report.summary.images,9)
  assert.equal(report.summary.checkedFiles,18)
  const book={...work,source:{kind:'local',id:'test'},localFile:name=>new File([readFileSync(join(root,name))],name)}
  const release=opts=>prepareVolume(book,[true,false],'标题','作者',opts)
  assert.equal(release({dialogue:true}).audio.size,0)
  assert.equal(release({audio:true}).audio.size,0)
  const author=release({audio:true,dialogue:true,format:'dual'})
  assert.equal(author.audio.size,5)
  assert.deepEqual(audioFiles(author.comic),Array.from(author.audio.keys()))
  assert.doesNotMatch(author.data,/breeze|boat\.wav|goodbye/)
})

test('invalid or unsafe audio is found by author tools and ignored at reading time',async()=>{
  const page=data.chapters[0].pages[0]
  for(const audio of [{other:'v.mp3'},{boat:'https://other/a.mp3'},{boat:'x/../a.mp3'},{boat:'x.webp'},{boat:'a?.wav'},{boat:'hidden/.a.wav'},{}]){
    assert.throws(()=>parsePage({...page,audio},'p'),/audio/)
    const reader=parseManifest({...data,chapters:[{title:'one',pages:[{...page,audio}]}]},{reading:true})
    assert.equal(reader.chapters[0].pages[0].audio,undefined)
    assert.equal(reader.chapters[0].pages[0].dialogue.lines.length,5)
  }
  assert.throws(()=>readAudio({1:'a.mp3','1.2':'b.mp3'},'ch'),/整段/)
  assert.throws(()=>readAudio({x:'a.mp3'},'page',false,[{id:'x',kind:'pause'}]),/停顿/)
  assert.equal(audioProblem('file.mp3',100,readFileSync(join(root,'audio/why.wav'))).code,'invalid_audio')
  assert.equal(audioProblem('file.ogg',13*1024*1024).code,'audio_size')
  await assert.rejects(verifiedAudio(new Blob(['not an audio recording'],{type:'audio/wav'})),/无法识别/)
})

test('a panel, the page and each current line are distinct without exposing unrevealed dialogue',()=>{
  const [line,panel,page]=comicChoices(work,at)
  assert.equal(line.text,'你怎么没上船？')
  assert.equal(panel.at.cue,'dusk')
  assert.equal(page.at.focus,'page')
  assert.equal(new Set([line,panel,page].map(anchorId)).size,3)
  for(const row of [line,panel,page])assert.equal(anchorId(readAnchor(work,row)),anchorId(row))
  assert.equal(anchorId(comicChoices(work,{...at,focus:'dialogue'})[0]),anchorId(line))
  assert.deepEqual(comicChoices(work,{...at,cue:'boat',phase:'before'}).map(x=>x.text),['',''])
  const rows=comicTrack(work,at)
  assert.deepEqual(rows.map(p=>p.at.cue),['boat','why','changed','when','together'])
  assert.equal(trackIndex(rows,at),1)
  assert.equal(trackIndex(rows,{...at,focus:'panels',cue:'hesitate'}),2)
  const slow=comicTrack(work,{...at,pace:'art'})
  assert.equal(slow.filter(p=>p.ms).length,6)
  assert.equal(slow.filter(p=>p.src).length,5)
  assert.equal(anchorId(slow.find(p=>p.at.cue==='why'&&!p.ms)),anchorId(line))
  const edited=structuredClone(work)
  edited.comic.chapters[0].pages[0].dialogue.lines[1].text+='？'
  assert.equal(readAnchor(edited,line),undefined)
  const quiet=structuredClone(work)
  quiet.comic.chapters[0].pages[0].dialogue.lines.splice(2,2)
  const steps=comicTrack(quiet,at)
  assert.equal(steps[2].at.cue,'~hesitate')
  assert.ok(steps[2].ms>0)
  assert.equal(steps[3].at.cue,'together')
})

test('text anchors index visible Markdown, exact selected language and real paragraph boundaries',()=>{
  const book={novel,source:{kind:'sample',id:'test'}}
  const first=proseText(chapter.blocks[0].text,true)
  const choices=proseChoices(book,chapter,0)
  assert.deepEqual(choices.map(x=>x.text),[first,'你听见了吗？','“我听见了！”','🌊'])
  assert.equal(choices[2].src,'v.ogg')
  assert.equal(proseChoices(book,chapter,1)[0].src,'p.wav')
  assert.equal(proseChoices(book,{...chapter,language:'en'},0)[2].src,undefined)
  assert.equal(sentences('A, B. Bye!').length,2)
  const {at}=choices[2]
  assert.notEqual(spotId(at),spotId(choices[0].at))
  assert.equal(readSpot(book,at).cut,at.cut)
  assert.equal(validCut(first+'!',at.cut),undefined)
  assert.equal(validCut('⚓🌊',cutOf('⚓🌊',1,2)),undefined)
  const link=new URL(novelLink(book,{...at,paragraph:0,offset:0}))
  assert.doesNotMatch(decodeURIComponent(link.href),/听见/)
  assert.equal(initialPlace(novel,link.searchParams).cut,at.cut)
  const check=keys=>chapterProblem(Buffer.byteLength(text),Buffer.from(text),'a.md','相逢',keys)
  assert.equal(check(chapterLimits(novel).get('a.md')),undefined)
  assert.equal(check({last:0,keys:['1.4']}).code,'audio_sentence')
  assert.equal(check({last:0,keys:['3']}).code,'audio_paragraph')
})

test('voice and annotation bundles are separate, reject tampering, preserve existing takes by default',async()=>{
  const [line]=comicChoices(work,at)
  const original={...line,note:'私下感想',ink:'rose',voice:'我的试配'}
  const voice=await pack(work,'voices',[original],async()=>clip())
  assert.doesNotMatch(await voice.text(),/私下感想|阿宁|我的试配|没上船|why\.wav|rose|https?:/)
  const journal=await pack(work,'notes',[original],()=>assert.fail())
  assert.doesNotMatch(await journal.text(),/我的试配|没上船|data|voice/)
  const takes=await unpack(work,'voices',voice)
  const notes=await unpack(work,'notes',journal)
  assert.equal(takes[0].clip.size,clip().size)
  assert.equal(mergeEntries([original],takes,'voices',false).length,0)
  assert.equal(mergeEntries([original],takes,'voices',true)[0].entry.note,'私下感想')
  assert.equal(mergeEntries([original],notes,'notes',true)[0].entry.voice,'我的试配')
  await assert.rejects(unpack(work,'notes',voice),/相应类型/)
  await assert.rejects(unpack({novel},'voices',voice),/另一部作品/)
  for(const mutate of [row=>row.at.cue='unknown',row=>row.at.chapter=2,row=>row.stamp++,row=>row.data='AA==']){
    const file=JSON.parse(await voice.text())
    mutate(file.items[0])
    await assert.rejects(unpack(work,'voices',new Blob([JSON.stringify(file)])))
  }
  const file=JSON.parse(await journal.text())
  file.items.push(file.items[0])
  await assert.rejects(unpack(work,'notes',new Blob([JSON.stringify(file)])),/重复/)
})
