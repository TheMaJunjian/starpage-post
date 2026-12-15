import { build } from 'vite'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { zipSync } from 'fflate'
import { imagePaths, parseManifest, serialize } from '../src/model.ts'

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

// Ship the same pictures the reader shows. The tools/ directory can be left out when publishing.
const root='public/samples/wind/'
const template=parseManifest(JSON.parse(readFileSync(root+'comic.json','utf8')))
const tools=['AI_PROMPT.txt','TRANSLATE_PROMPT.txt','comic.schema.json','check-comic.mjs','check-comic.mjs.sha256']
writeFileSync('public/kit/manga-template.zip',zipSync({
  'comic.json':Buffer.from(serialize(template)),
  'README.md':readFileSync('docs/template.md'),
  ...Object.fromEntries(imagePaths(template).map(file=>[file,readFileSync(root+file)])),
  ...Object.fromEntries(tools.map(file=>['tools/'+file,readFileSync('public/kit/'+file)])),
},{level:0,mtime:new Date('2020-01-01T00:00:00Z')}))
