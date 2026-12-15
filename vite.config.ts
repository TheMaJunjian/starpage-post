import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'

const samples = Object.fromEntries(['wind', 'neon', 'tanuki', 'orbit', 'mountain', 'fog'].map(id => [
  id, JSON.parse(readFileSync(`public/samples/${id}/comic.json`, 'utf8')),
]))

export default defineConfig({
  plugins: [react()],
  worker: {format:'es'},
  define: {
    __CATALOG__: JSON.stringify(JSON.parse(readFileSync('public/catalog.json','utf8')).works),
    __SAMPLES__: JSON.stringify(samples),
    __TRAILER_PROMPT__: JSON.stringify(readFileSync('public/kit/TRAILER_PROMPT.txt', 'utf8')),
    __PROMPT__: JSON.stringify(readFileSync('public/kit/AI_PROMPT.txt', 'utf8')),
    __LITE_PROMPT__: JSON.stringify(readFileSync('public/kit/LITE_PROMPT.txt', 'utf8')),
    __TRANSLATE_PROMPT__: JSON.stringify(readFileSync('public/kit/TRANSLATE_PROMPT.txt', 'utf8')),
  },
  base: './',
  build: { target: 'es2022', rolldownOptions:{input:['index.html','fog.html']} },
})
