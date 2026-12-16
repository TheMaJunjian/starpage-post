import { build } from 'vite'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { zipSync } from 'fflate'
import { imagePaths, parseManifest, serialize } from '../src/model.ts'
import { novelFiles, parseNovel } from '../src/novel.ts'
import { PUBLIC_URL } from '../src/sources.ts'
import { trailerLabel } from '../src/trailer.ts'
import { writeCatalog } from './catalog.mjs'
import { writeUpdates } from './updates.mjs'

writeUpdates(writeCatalog())

// The distributed CLI and the web reader use the very same parser. No npm install for authors.
const built=await build({
  configFile:false,publicDir:false,logLevel:'error',
  build:{
    ssr:'scripts/check-comic.mjs',target:'node20',write:false,minify:false,
    rolldownOptions:{output:{format:'es',entryFileNames:'check-comic.mjs'}},
  },
})
const modules=built.output.filter(item=>item.type==='chunk')
if (modules.length!==1 || modules[0].imports.some(name=>!name.startsWith('node:'))) {
  throw new Error('The downloadable checker must be a single self-contained Node.js module.')
}
const program=Buffer.from(modules[0].code)
const hash=createHash('sha256').update(program).digest('hex')+'  check-comic.mjs\n'
writeFileSync('public/kit/check-comic.mjs',program)
writeFileSync('public/kit/check-comic.mjs.sha256',hash)
writeFileSync('public/kit/check-novel.mjs',program)
writeFileSync('public/kit/check-novel.mjs.sha256',hash.replace('check-comic.mjs','check-novel.mjs'))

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

// Ship the same pictures the reader shows. The tools/ directory can be left out when publishing.
const root='public/samples/wind/'
const template=parseManifest(JSON.parse(readFileSync(root+'comic.json','utf8')))
// Example permissions belong to the demo only, never to artwork published from this template.
for (const chapter of template.chapters) for (const page of chapter.pages) {
  delete page.postcard
  for (const art of Object.values(page.translations??{})) delete art.postcard
}
const maintenance=['LISTING_PROMPT.txt','UPDATE_PROMPT.txt','AGENTS.example.md']
const tools=[...maintenance,'AI_PROMPT.txt','LITE_PROMPT.txt','TRANSLATE_PROMPT.txt','comic.schema.json','check-comic.mjs','check-comic.mjs.sha256']
writeFileSync('public/kit/manga-template.zip',zipSync({
  'comic.json':Buffer.from(serialize(template)),
  'README.md':readFileSync('docs/template.md'),
  ...Object.fromEntries(imagePaths(template).map(file=>[file,readFileSync(root+file)])),
  ...Object.fromEntries(tools.map(file=>['tools/'+file,readFileSync('public/kit/'+file)])),
},{level:0,mtime:new Date('2020-01-01T00:00:00Z')}))

// Authors upload only release/. It passes the same offline check as an independent public repository.
const storyRoot='public/samples/wind-text/'
const story=parseNovel(JSON.parse(readFileSync(storyRoot+'novel.json','utf8')))
const novelKit=[...maintenance,'NOVEL_PROMPT.txt','novel.schema.json','check-novel.mjs','check-novel.mjs.sha256']
writeFileSync('public/kit/novel-template.zip',zipSync({
  'README.md':readFileSync('docs/novel.md'),
  ...Object.fromEntries(['novel.json',story.cover,...novelFiles(story)].map(file=>['release/'+file,readFileSync(storyRoot+file)])),
  ...Object.fromEntries(novelKit.map(file=>['tools/'+file,readFileSync('public/kit/'+file)])),
},{level:6,mtime:new Date('2020-01-01T00:00:00Z')}))

// Authoring notes stay out of the reader manifest and the public release folder.
const docsUrl='https://github.com/TheMaJunjian/starpage-post/blob/main/docs/'
const ferryGuide=readFileSync('docs/dialogue.md','utf8')
  .replace('(../public/samples/ferry/comic.json)','(release/comic.json)')
  .replace('(art-prep.md)','(creation/art-prep.md)')
  .replace(/\((format|compression)\.md\)/g,'('+docsUrl+'$1.md)')
const prepGuide=readFileSync('docs/art-prep.md','utf8')
  .replace('(dialogue.md)','(../README.md)')
  .replace('('+PUBLIC_URL+'kit/ART_PREP_PROMPT.txt)','(ART_PREP_PROMPT.txt)')
const ferryRoot='public/samples/ferry/'
const ferry=parseManifest(JSON.parse(readFileSync(ferryRoot+'comic.json','utf8')))
// ZIP stores wall-clock time. Use the same value across local and CI time zones.
writeFileSync('public/kit/dialogue-template.zip',zipSync({
  'README.md':Buffer.from(ferryGuide),
  'creation/art-prep.md':Buffer.from(prepGuide),
  'creation/ferry-art-prompts.json':readFileSync('docs/ferry-art-prompts.json'),
  'creation/ART_PREP_PROMPT.txt':readFileSync('public/kit/ART_PREP_PROMPT.txt'),
  ...Object.fromEntries(['comic.json',...imagePaths(ferry)].map(file=>['release/'+file,readFileSync(ferryRoot+file)])),
  ...Object.fromEntries(tools.map(file=>['tools/'+file,readFileSync('public/kit/'+file)])),
},{level:6,mtime:new Date(2020,0,1)}))

// The trailer starter keeps the exact, independently checkable release apart from the authoring materials.
const filmRoot='public/samples/fog/'
const film=parseManifest(JSON.parse(readFileSync(filmRoot+'comic.json','utf8')))
writeFileSync('public/kit/trailer-template.zip',zipSync({
  'README.md':readFileSync('docs/trailer.md'),
  ...Object.fromEntries(['comic.json',...imagePaths(film)].map(file=>['release/'+file,readFileSync(filmRoot+file)])),
  ...Object.fromEntries([...tools,'TRAILER_PROMPT.txt'].map(file=>['tools/'+file,readFileSync('public/kit/'+file)])),
},{level:0,mtime:new Date('2020-01-01T00:00:00Z')}))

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
