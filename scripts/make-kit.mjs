import { build } from 'vite'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { zipSync } from 'fflate'
import { allVideoFiles, clipsOf, mediaFiles, parseVideo } from '../src/video.ts'
import { audioFiles } from '../src/audioFiles.ts'
import { imagePaths, parseManifest, serialize } from '../src/model.ts'
import { transcript } from '../src/guided.ts'
import { assetName, identity } from '../src/lite.ts'
import { novelFiles, parseNovel } from '../src/novel.ts'
import { PROJECT, PUBLIC_URL } from '../src/sources.ts'
import { publishRequest, listingForm, manualForm, autoTitle, formBody } from '../src/autoListing.ts'
import { protocol } from '../src/commissions.ts'
import { publishModes } from '../src/publishChoices.ts'
import { original, applyChanges, changeSet, assess, fingerprint } from '../src/annotations.ts'
import { trailerLabel } from '../src/trailer.ts'
import { writeCatalog } from './catalog.mjs'
import { writeUpdates } from './updates.mjs'
import { publicPostman } from './postman.mjs'

const catalog=writeCatalog()
writeUpdates(catalog)
writeFileSync('public/postman.json',JSON.stringify(publicPostman(catalog),null,2)+'\n')

// The distributed CLI and the web reader use the very same parser. No npm install for authors.
const checksum=data=>createHash('sha256').update(data).digest('hex')
async function utility(name) {
  const built=await build({
    configFile:false,publicDir:false,logLevel:'error',
    build:{
      ssr:'scripts/'+name,target:'node20',write:false,minify:false,
      rolldownOptions:{output:{format:'es',entryFileNames:name}},
    },
  })
  const modules=built.output.filter(item=>item.type==='chunk')
  if (modules.length!==1 || modules[0].imports.some(item=>!item.startsWith('node:'))) {
    throw new Error(name+' must be a single self-contained Node.js module.')
  }
  const program=Buffer.from(modules[0].code)
  writeFileSync('public/kit/'+name,program)
  writeFileSync('public/kit/'+name+'.sha256',checksum(program)+'  '+name+'\n')
  return program
}
const program=await utility('check-comic.mjs')
writeFileSync('public/kit/check-novel.mjs',program)
writeFileSync('public/kit/check-novel.mjs.sha256',checksum(program)+'  check-novel.mjs\n')
writeFileSync('public/kit/check-video.mjs',program)
writeFileSync('public/kit/check-video.mjs.sha256',checksum(program)+'  check-video.mjs\n')
await utility('list-commissions.mjs')
await utility('mark-comic.mjs')
await utility('release-review.mjs')

// The optional offline encoder uses Sharp. Keep native dependencies out of the reader and checker.
const encoder=await build({
  configFile:false,publicDir:false,logLevel:'error',
  build:{ssr:'scripts/compress-comic.mjs',target:'node24',write:false,minify:false,
    rolldownOptions:{external:['sharp'],output:{format:'es',entryFileNames:'compress-comic.mjs'}}},
})
const [chunk]=encoder.output
if (encoder.output.length!==1 || chunk.type!=='chunk') throw new Error('Unexpected compression tool bundle')
writeFileSync('public/kit/compress-comic.mjs',chunk.code)
writeFileSync('public/kit/compress-comic.mjs.sha256',createHash('sha256').update(chunk.code).digest('hex')+'  compress-comic.mjs\n')

// A static, versioned index lets agents choose one workflow without running the website.
const kit=name=>PUBLIC_URL+'kit/'+name
const guide=name=>kit(name+'_PROMPT.txt')
const workflows={
  commission:guide('COMMISSION'),
  comic:guide('AI'), printed:guide('PRINTED'), guided:guide('GUIDED'), novel:guide('NOVEL'), video:guide('VIDEO'), preview:guide('TRAILER'),
  translate:guide('TRANSLATE'), sceneText:guide('SCENE_TEXT'), compress:guide('LITE'), listing:guide('LISTING'), update:guide('UPDATE'),
  options:kit('PUBLISH_OPTIONS.txt'),preparation:guide('ART_PREP'),review:guide('RELEASE'),reading:guide('READING'),dubbing:guide('DUBBING'),
}
const utilityList=['check-comic','check-novel','check-video','mark-comic','compress-comic','release-review','list-commissions'].map(key=>{
  const file=key+'.mjs'
  return [key,{url:kit(file),sha256:checksum(readFileSync('public/kit/'+file)),
    ...(key==='compress-comic'?{node:24,requires:['sharp@0.35.6']}:{node:20,requires:[]})}]
})
const json=data=>Buffer.from(JSON.stringify(data,null,2)+'\n')
// Argument arrays, never a shell string. Resolve each executable against the published checksums.
const checkArgs=(...flags)=>['tools/check-comic.mjs','release','--release','--strict',...flags,'--require-text','en','--json']
const rehearsals={
  comic:{args:[['tools/check-comic.mjs','.','--require-lang','en,ja','--require-scene','en,ja','--strict','--json']],checkedFiles:13},
  printed:{args:[['tools/check-comic.mjs','release','--release','--strict','--reading-plan','--json'],
    ['tools/check-comic.mjs','release','--reading-preview','1:2:en','--json']],checkedFiles:3,
    reader:PUBLIC_URL+'?sample=printed&ch=1&page=2&focus=transcript&cue=mine&lang=en&images=0'},
  guided:{args:[checkArgs(),['tools/mark-comic.mjs','release','--chapter','1'],
    ['tools/mark-comic.mjs','release','--changes','practice/annotations.json']],checkedFiles:18,compare:'practice/expected.json',
    layouts:{
      sheet:{directory:'release',chapter:1,reader:PUBLIC_URL+'?sample=ferry&ch=1&page=1&focus=linked&pace=art'},
      pages:{directory:'practice/one-per-page',chapter:1,reader:PUBLIC_URL+'?sample=ferry-pages&ch=1&page=1&focus=dialogue&pace=art',
        manifest:PUBLIC_URL+'samples/ferry-pages/comic.json'},
    }},
  novel:{args:[['tools/check-novel.mjs','release','--release','--strict','--require-text','en','--json']],checkedFiles:7},
  video:{args:[['tools/check-video.mjs','release','--release','--strict','--require-lang','zh-Hans,en','--json']],checkedFiles:7,
    reader:PUBLIC_URL+'?sample=beacon'},
  clip:{args:[['tools/check-comic.mjs','release','--release','--strict','--reading-plan','--json']],checkedFiles:2,
    reader:PUBLIC_URL+'?sample=tide&ch=1&page=1&focus=panels&cue=dawn'},
  preview:{args:[checkArgs('--require-trailer','--require-scene','en')],checkedFiles:4},
}
writeFileSync('public/commissions.json',json({...protocol,coreSha256:checksum(readFileSync('src/commission-core.mjs'))}))
const index=json({
  commissions:{
    guide:guide('COMMISSION'),protocol:PUBLIC_URL+'commissions.json',hall:protocol.hall,tool:'list-commissions',
    repository:protocol.repository,domain:protocol.domain,gallery:protocol.gallery,shared:protocol.shared,
    readOnlyByDefault:true,optionalFields:['credits','commission'],
  },
  version:1,start:PUBLIC_URL+'ai.txt',defaultTask:'learn',workflows,
  autoListing:{
    version:1,request:publishRequest,guide:guide('LISTING'),repository:PROJECT,form:listingForm,manual:manualForm,
    defaultMode:'auto',modes:publishModes,options:workflows.options,
    plan:{url:PUBLIC_URL+'?view=guide&task=plan#ai',readOnly:true,allowsPublication:false},
    publish:PUBLIC_URL+'?view=guide&task=publish#ai',requiresFinalApproval:true,allowsCreativeChanges:false,
    collection:{multipleWorksPerRepository:true,manifestPerWork:true,issuePerWork:true,sharedManifestForChapters:true,
      examples:['books/wind/comic.json','books/river/novel.json','books/fog/comic.json','books/beacon/video.json'],preserveSiblingWorks:true},
    destinations:['comic.json','novel.json','video.json'],singleFormatSufficient:true,requiresPublicIssueAuthorization:true,requiresRepositoryOwnership:false,
    issue:{titlePrefix:autoTitle,bodyTemplate:formBody('{manifest}'),
      manifest:'https://github.com/{owner}/{repo}/blob/{branch}/{optionalDirectory}/{filename}'},
    catalog:PUBLIC_URL+'catalog.json',match:['source.repo','source.ref','source.path','source.novel','source.video','community.issue'],
    publicMetadataOnly:true,autoFeature:false,autoSubscribe:false,keepEntryWhenUnreachable:true,
  },
  readerDownload:{guide:'https://github.com/'+PROJECT+'/blob/main/docs/offline.md',manualStart:true,
    scope:'one-public-work',defaultQuality:'lite-if-available',includesExternalVideos:false,
    manifestChangeRequired:false,includesPrivateReaderData:false,entry:'index.html'},
  dubbing:{optional:true,manualStart:true,originalLanguageOnly:true,reader:PUBLIC_URL+'?sample=ferry&ch=1&page=1&focus=linked&cue=boat',
    example:'guided',voiceSource:'Qwen3-TTS-12Hz-1.7B-CustomVoice',clips:9,authorFileLimitBytes:12*1024*1024,
    comic:{field:'chapters[].pages[].audio',keys:['dialogue.lines[].id','transcript[].id'],exclude:['pause']},
    novel:{field:'chapters[].audio',keys:['paragraph','paragraph.sentence'],base:1},
    localReader:{upload:false,includeInRelease:false,publicComments:false,packLimitBytes:40*1024*1024}},
  roleVoices:{optional:true,sources:['transcript[].speaker','dialogue.lines[].speaker'],
    engine:'device',audioFilesRequired:false,reader:PUBLIC_URL+'?sample=ferry&ch=1&page=1&focus=page',
    counts:['readingPlan.capabilities.counts.roleVoices','readingPlan.totals.voicedSpeakers']},
  rehearsal:{requiresAuthorRequest:true,cwd:'directory containing START_HERE.txt',runtime:'node',expect:{ok:true,errors:0,warnings:0}},
  releaseExercise:{
    requiresAuthorRequest:true,example:'guided',network:false,
    baseline:['tools/release-review.mjs','release','--strict','--snapshot','previous.json'],
    clone:{from:'release',to:'next'},
    annotate:['tools/mark-comic.mjs','release','--changes','practice/annotations.json','--output','review.json'],
    replaceInClone:{from:'review.json',to:'next/comic.json'},
    compare:['tools/release-review.mjs','next','--strict','--previous','previous.json','--delta','changed'],
    expect:{chapters:[1],modified:['comic.json'],added:[],removed:[],unchanged:18,deltaFiles:1},
  },
  video:{guide:workflows.video,independent:'video.json',comicClips:'chapters[].pages[].clips',
    inputs:['mp4','webm'],subtitleFormat:'WebVTT',mediaLimitBytes:100*1024*1024,subtitleLimitBytes:2*1024*1024,
    external:'public-https-direct-cors',fetchExternalDuringChecks:false,playbackRequiresGesture:true,
    automaticConversion:false,qualityDefault:'prefer-available-lite-images'},
  schemas:{video:kit('video.schema.json'),comic:kit('comic.schema.json'),novel:kit('novel.schema.json'),annotations:kit('annotations.schema.json')},
  tools:Object.fromEntries(utilityList),
  examples:Object.fromEntries([['comic','wind','manga'],['printed','printed','printed'],['guided','ferry','dialogue'],['novel','wind-text','novel'],['preview','fog','trailer'],['video','beacon','video'],['clip','tide','clip']].map(([key,id,archive])=>[
    key,{manifest:PUBLIC_URL+'samples/'+id+'/'+(key==='video'?'video':key==='novel'?'novel':'comic')+'.json',kit:kit(archive+'-template.zip'),...rehearsals[key]}
  ])),
})
writeFileSync('public/ai.json',index)
// ZIP stores wall-clock time. All archives use the same local time in every build zone.
const introduction={'START_HERE.txt':readFileSync('public/ai.txt'),'tools/ai.json':index}

// Ship the same pictures the reader shows. The tools/ directory can be left out when publishing.
const annotationTools=['PRINTED_PROMPT.txt','GUIDED_PROMPT.txt','SCENE_TEXT_PROMPT.txt','annotations.schema.json','mark-comic.mjs','mark-comic.mjs.sha256']
const root='public/samples/wind/'
const template=parseManifest(JSON.parse(readFileSync(root+'comic.json','utf8')))
// Example permissions belong to the demo only, never to artwork published from this template.
for (const chapter of template.chapters) for (const page of chapter.pages) {
  delete page.postcard
  for (const art of Object.values(page.translations??{})) delete art.postcard
}
const maintenance=['COMMISSION_PROMPT.txt','VIDEO_PROMPT.txt','PUBLISH_OPTIONS.txt','READING_PROMPT.txt','DUBBING_PROMPT.txt','RELEASE_PROMPT.txt','release-review.mjs','release-review.mjs.sha256','LISTING_PROMPT.txt','UPDATE_PROMPT.txt','AGENTS.example.md']
const tools=[...maintenance,'AI_PROMPT.txt','LITE_PROMPT.txt','TRANSLATE_PROMPT.txt','comic.schema.json','check-comic.mjs','check-comic.mjs.sha256']
writeFileSync('public/kit/manga-template.zip',zipSync({
  ...introduction,
  'comic.json':Buffer.from(serialize(template)),
  'README.md':readFileSync('docs/template.md'),
  ...Object.fromEntries(imagePaths(template).map(file=>[file,readFileSync(root+file)])),
  ...Object.fromEntries([...tools,...annotationTools].map(file=>['tools/'+file,readFileSync('public/kit/'+file)])),
},{level:0,mtime:new Date(2020,0,1)}))

// Two separate teaching kits. Neither a second rendition nor a second listing is required.
for(const [kind,id] of [['video','beacon'],['clip','tide']]){
  const folder='public/samples/'+id+'/'
  const standalone=kind==='video'
  const file=standalone?'video.json':'comic.json'
  const sample=JSON.parse(readFileSync(folder+file,'utf8'))
  const assets=standalone?allVideoFiles(parseVideo(sample)):[...imagePaths(parseManifest(sample)),...mediaFiles(clipsOf(sample))]
  const utilities=standalone?[...maintenance,'video.schema.json','check-video.mjs','check-video.mjs.sha256']:tools
  writeFileSync('public/kit/'+kind+'-template.zip',zipSync({
    ...introduction,'README.md':readFileSync('docs/video.md'),
    ...Object.fromEntries([file,...assets].map(path=>['release/'+path,readFileSync(folder+path)])),
    ...Object.fromEntries(utilities.map(path=>['tools/'+path,readFileSync('public/kit/'+path)])),
  },{level:0,mtime:new Date(2020,0,1)}))
}

// Authors upload only release/. It passes the same offline check as an independent public repository.
const storyRoot='public/samples/wind-text/'
const story=parseNovel(JSON.parse(readFileSync(storyRoot+'novel.json','utf8')))
const novelKit=[...maintenance,'NOVEL_PROMPT.txt','novel.schema.json','check-novel.mjs','check-novel.mjs.sha256']
writeFileSync('public/kit/novel-template.zip',zipSync({
  ...introduction,
  'README.md':readFileSync('docs/novel.md'),
  ...Object.fromEntries(['novel.json',story.cover,...novelFiles(story)].map(file=>['release/'+file,readFileSync(storyRoot+file)])),
  ...Object.fromEntries(novelKit.map(file=>['tools/'+file,readFileSync('public/kit/'+file)])),
},{level:6,mtime:new Date(2020,0,1)}))

// Authoring notes stay out of the reader manifest and the public release folder.
const docsUrl='https://github.com/TheMaJunjian/starpage-post/blob/main/docs/'
const ferryGuide=readFileSync('docs/dialogue.md','utf8')
  .replace('(../public/samples/ferry/comic.json)','(release/comic.json)')
  .replace('(printed.md)','(tools/PRINTED_PROMPT.txt)')
  .replace('(art-prep.md)','(creation/art-prep.md)')
  .replace('(scene-text.md)','(tools/SCENE_TEXT_PROMPT.txt)')
  .replace(/\((format|compression)\.md\)/g,'('+docsUrl+'$1.md)')
const prepGuide=readFileSync('docs/art-prep.md','utf8')
  .replace('(dialogue.md)','(../README.md)')
  .replace('('+PUBLIC_URL+'kit/ART_PREP_PROMPT.txt)','(ART_PREP_PROMPT.txt)')
const ferryRoot='public/samples/ferry/'
const example=await original(readFileSync(ferryRoot+'comic.json','utf8'))
const ferry=example.comic
// The alternate layout is only an exercise with the editor's three existing
// pictures. Each folder opens as an independent v1 release, without aliases.
const chapter=ferry.chapters[0]
const sheet=chapter.pages[0]
const separate=sheet.panels.map(({id},i)=>{
  const group=sheet.dialogue.lines.filter(line=>line.panelId===id)
  const src=i===0?sheet.dialogue.cleanSrc:group[0].src
  const lines=group.map(({panelId,src,follow,...line})=>line)
  const en=Object.fromEntries(lines.map(l=>[l.id,sheet.translations.en.lines[l.id]]))
  const audio=Object.fromEntries(lines.map(l=>[l.id,sheet.audio[l.id]]))
  return {src,text:transcript({lines}),dialogue:{lines},audio,translations:{en:{lines:en}}}
})
const practice=parseManifest({...ferry,title:ferry.title+' · 一格一页',chapters:[{title:chapter.title,pages:separate}]})
const practiceFiles={'comic.json':Buffer.from(serialize(practice))}
const practiceRoot='public/samples/ferry-pages/'
mkdirSync(practiceRoot+'audio',{recursive:true})
for (const src of [...imagePaths(practice),...audioFiles(practice)]) practiceFiles[src]=readFileSync(ferryRoot+src)
for (const [path,data] of Object.entries(practiceFiles)) writeFileSync(practiceRoot+path,data)

// Reuse the verified lightweight pictures as well, without running a second encode.
function shareLiteEdition(id,source,book,subset) {
  const originalLite=JSON.parse(readFileSync('public/lite/'+source+'/lite.json','utf8'))
  const liteRoot='public/lite/'+id+'/'
  mkdirSync(liteRoot+'images',{recursive:true})
  const paths=imagePaths(book)
  const order=imagePaths(subset).map(path=>paths.indexOf(path))
  if(order.includes(-1))throw Error('Exercise must use existing artwork')
  const originals=order.map(i=>originalLite.originals?.[i]??checksum(readFileSync('public/samples/'+source+'/'+paths[i])).slice(0,32))
  const index={version:1,source:checksum(identity(subset)),originals,images:order.map(i=>originalLite.images[i])}
  for (const [key] of index.images) copyFileSync('public/lite/'+source+'/'+assetName(key),liteRoot+assetName(key))
  writeFileSync(liteRoot+'lite.json',JSON.stringify(index)+'\n')
}
shareLiteEdition('ferry-pages','ferry',ferry,practice)

const printedRoot='public/samples/printed/'
const printed=parseManifest(JSON.parse(readFileSync(printedRoot+'comic.json','utf8')))
for (const path of imagePaths(printed)) {
  mkdirSync(printedRoot+path.slice(0,path.lastIndexOf('/')),{recursive:true})
  copyFileSync(root+path,printedRoot+path)
}
shareLiteEdition('printed','wind',template,printed)
writeFileSync('public/kit/printed-template.zip',zipSync({
  ...introduction,
  'README.md':readFileSync('docs/printed.md'),
  ...Object.fromEntries(['comic.json',...imagePaths(printed)].map(file=>['release/'+file,readFileSync(printedRoot+file)])),
  ...Object.fromEntries([...tools,...annotationTools].map(file=>['tools/'+file,readFileSync('public/kit/'+file)])),
},{level:0,mtime:new Date(2020,0,1)}))

const demoChange=await fingerprint(changeSet(example,[{chapter:1,page:1,src:'dusk.webp',positions:[{id:'why',at:[.325,.135]}]}]),
  ferry,async name=>checksum(readFileSync(ferryRoot+name)))
const trial=applyChanges(example,demoChange)
const results={
  summary:{chapters:2,pages:2,images:9,audioFiles:9,checkedFiles:18,errors:0,warnings:0},
  guided:{panels:3,dialoguePages:2,lines:9,frames:2,layers:2},
  chapter1:assess(ferry,file=>readFileSync(ferryRoot+file).length,1).estimates,
  changes:trial.changes,written:false,
}
const guidedTools=[...tools,...annotationTools]
writeFileSync('public/kit/dialogue-template.zip',zipSync({
  ...introduction,
  'practice/annotations.json':json(demoChange),
  'practice/expected.json':json(results),
  ...Object.fromEntries(Object.entries(practiceFiles).map(([path,data])=>['practice/one-per-page/'+path,data])),
  'README.md':Buffer.from(ferryGuide),
  'dubbing.md':readFileSync('docs/dubbing.md'),
  'creation/art-prep.md':Buffer.from(prepGuide),
  'creation/ferry-art-prompts.json':readFileSync('docs/ferry-art-prompts.json'),
  'creation/ART_PREP_PROMPT.txt':readFileSync('public/kit/ART_PREP_PROMPT.txt'),
  ...Object.fromEntries(['comic.json',...imagePaths(ferry),...audioFiles(ferry)].map(file=>['release/'+file,readFileSync(ferryRoot+file)])),
  ...Object.fromEntries(guidedTools.map(file=>['tools/'+file,readFileSync('public/kit/'+file)])),
},{level:6,mtime:new Date(2020,0,1)}))

// The trailer starter keeps the exact, independently checkable release apart from the authoring materials.
const filmRoot='public/samples/fog/'
const film=parseManifest(JSON.parse(readFileSync(filmRoot+'comic.json','utf8')))
writeFileSync('public/kit/trailer-template.zip',zipSync({
  ...introduction,
  'README.md':Buffer.from(readFileSync('docs/trailer.md','utf8').replace('(scene-text.md)','(tools/SCENE_TEXT_PROMPT.txt)')),
  ...Object.fromEntries(['comic.json',...imagePaths(film)].map(file=>['release/'+file,readFileSync(filmRoot+file)])),
  ...Object.fromEntries([...tools,...annotationTools,'TRAILER_PROMPT.txt'].map(file=>['tools/'+file,readFileSync('public/kit/'+file)])),
},{level:0,mtime:new Date(2020,0,1)}))

// GitHub Pages cannot select social tags from query parameters. Give this bundled film its own entry.
const escapeHtml=value=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const filmTitle=escapeHtml(film.title+' · 漫画预告 · 星页邮局')
const summary=escapeHtml(trailerLabel(film.trailer)+'。'+film.description)
const entry=readFileSync('index.html','utf8')
  .replace(/<title>.*?<\/title>/,()=>'<title>'+filmTitle+'</title>')
  .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*/g,(_,prefix)=>prefix+summary)
  .replace(/(<meta property="og:title" content=")[^"]*/,(_,prefix)=>prefix+filmTitle)
  .replace(/<meta property="og:image"[^>]*>/,()=>[
    '<meta property="og:image" content="'+escapeHtml(PUBLIC_URL+'samples/fog/'+film.cover)+'" />',
    '<meta property="og:image:alt" content="'+filmTitle+'" />',
    '<meta property="og:url" content="'+PUBLIC_URL+'fog.html" />',
    '<meta name="twitter:card" content="summary_large_image" />',
  ].join('\n    '))
  .replace(/<noscript>.+?<\/noscript>/,()=>'<noscript><h1>'+filmTitle+'</h1><p>'+summary+'</p>请启用 JavaScript 阅读预告。</noscript>')
writeFileSync('fog.html',entry)
