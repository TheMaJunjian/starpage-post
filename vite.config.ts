import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { existsSync, readFileSync } from 'node:fs'

const samples = Object.fromEntries(['wind', 'neon', 'tanuki', 'orbit', 'mountain', 'fog', 'ferry', 'ferry-pages', 'printed', 'tide'].map(id => [
  id, JSON.parse(readFileSync(`public/samples/${id}/comic.json`, 'utf8')),
]))
const novels = Object.fromEntries(['stars','wind-text'].map(id=>[
  id,JSON.parse(readFileSync('public/samples/'+id+'/novel.json','utf8')),
]))
// Avoid an extra network round trip before displaying the first lightweight page.
const sampleEditions=Object.fromEntries(Object.keys(samples)
  .filter(id=>existsSync(`public/lite/${id}/lite.json`))
  .map(id=>[id,JSON.parse(readFileSync(`public/lite/${id}/lite.json`,'utf8'))]))

export default defineConfig({
  plugins: [react()],
  worker: {format:'es'},
  define: {
    __STAR_RELEASE__: JSON.stringify(process.env.GITHUB_SHA||''),
    __UPDATES__: JSON.stringify(JSON.parse(readFileSync('public/updates.json','utf8'))),
    __LISTING_PROMPT__: JSON.stringify(readFileSync('public/kit/LISTING_PROMPT.txt','utf8')),
    __UPDATE_PROMPT__: JSON.stringify(readFileSync('public/kit/UPDATE_PROMPT.txt','utf8')),
    __MEMORY_TEMPLATE__: JSON.stringify(readFileSync('public/kit/AGENTS.example.md','utf8')),
    __CATALOG__: JSON.stringify(JSON.parse(readFileSync('public/catalog.json','utf8')).works),
    __BEACON__:JSON.stringify(JSON.parse(readFileSync('public/samples/beacon/video.json','utf8'))),
    __NOVELS__: JSON.stringify(novels),
    __SAMPLES__: JSON.stringify(samples),
    __SAMPLE_EDITIONS__: JSON.stringify(sampleEditions),
    __NOVEL_PROMPT__: JSON.stringify(readFileSync('public/kit/NOVEL_PROMPT.txt', 'utf8')),
    __TRAILER_PROMPT__: JSON.stringify(readFileSync('public/kit/TRAILER_PROMPT.txt', 'utf8')),
    __ART_PREP_PROMPT__: JSON.stringify(readFileSync('public/kit/ART_PREP_PROMPT.txt','utf8')),
    __PROMPT__: JSON.stringify(readFileSync('public/kit/AI_PROMPT.txt', 'utf8')),
    __LITE_PROMPT__: JSON.stringify(readFileSync('public/kit/LITE_PROMPT.txt', 'utf8')),
    __TRANSLATE_PROMPT__: JSON.stringify(readFileSync('public/kit/TRANSLATE_PROMPT.txt', 'utf8')),
  },
  base: './',
  build: { target: 'es2022', rolldownOptions:{input:['index.html','fog.html']} },
})
