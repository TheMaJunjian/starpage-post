import { test } from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'
import { loadLocal } from '../src/sources.ts'
import { parseManifest } from '../src/model.ts'
import { prepareVolume, createArchive } from '../src/publish.ts'

const file = (path, body = path) => Object.assign(new File([body], path.split('/').pop()), {webkitRelativePath:'my local folder/' + path})
const folder = [file('comic/001.JPG'),file('comic/002.jpg'),file('bonus/1.png'),file('drafts/3.png'),
  file('studio/notes.txt'),file('studio/volumes.json','[[1,"正篇"]]'),file('.git/HEAD')]

test('local ZIP excludes private paths and deselected chapters, including the first-page cover', async ()=>{
  const book = await loadLocal(folder)
  const volume = prepareVolume(book,[false,true],'旅程','小明')
  const output = await createArchive(volume,new AbortController().signal,()=>{})
  const files = unzipSync(new Uint8Array(await output.arrayBuffer()))
  assert.deepEqual(Object.keys(files),['comic.json','ch01/001.png'])
  const comic = parseManifest(JSON.parse(new TextDecoder().decode(files['comic.json'])))
  assert.equal(comic.cover,'ch01/001.png')
  assert.equal(comic.chapters.length,1)
  assert.equal(comic.chapters[0].title,'番外')
  assert.equal(new TextDecoder().decode(files['ch01/001.png']),'bonus/1.png')
  assert.throws(()=>prepareVolume(book,[false,false],'旅程','小明'),/章节/)
})
test('large files are streamed intact, even across multiple blocks, and cancellation works', async ()=>{
  const content = new Uint8Array(2**21 + 250).fill(211)
  const book = await loadLocal([file('comic/long.webp', content)])
  const volume = prepareVolume(book,[true],'标题','作者')
  const aborter = new AbortController()
  const zip = await createArchive(volume,aborter.signal,()=>{})
  const files = unzipSync(new Uint8Array(await zip.arrayBuffer()))
  assert.deepEqual(files['ch01/001.webp'],content)
  aborter.abort()
  await assert.rejects(createArchive(volume,aborter.signal,()=>{}), {name:'AbortError'})
})
