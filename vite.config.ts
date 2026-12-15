import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, writeFileSync } from 'node:fs'
import { zipSync } from 'fflate'
import { imagePaths, parseManifest, serialize } from './src/model.ts'

const samples = Object.fromEntries(['wind', 'neon', 'tanuki', 'orbit', 'mountain'].map(id => [
  id, JSON.parse(readFileSync(`public/samples/${id}/comic.json`, 'utf8')),
]))

// Ship the exact demo users can read. Store pictures without recompressing WebP.
const template = parseManifest(samples.wind)
const files = imagePaths(template)
writeFileSync('public/kit/manga-template.zip', zipSync({
  'comic.json': Buffer.from(serialize(template)),
  'README.md': readFileSync('docs/template.md'),
  ...Object.fromEntries(files.map(file => [file, readFileSync('public/samples/wind/' + file)])),
}, { level: 0, mtime: new Date('2020-01-01T00:00:00Z') }))

export default defineConfig({
  plugins: [react()],
  define: {
    __SAMPLES__: JSON.stringify(samples),
    __PROMPT__: JSON.stringify(readFileSync('public/kit/AI_PROMPT.txt', 'utf8')),
    __TRANSLATE_PROMPT__: JSON.stringify(readFileSync('public/kit/TRANSLATE_PROMPT.txt', 'utf8')),
  },
  base: './',
  build: { target: 'es2022' },
})
