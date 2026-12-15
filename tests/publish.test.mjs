import { test } from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'
import { loadLocal } from '../src/sources.ts'
import { parseManifest } from '../src/model.ts'
import { prepareVolume, createArchive, pageIndices } from '../src/publish.ts'

const file = (path, body = path) => Object.assign(new File([body], path.split('/').pop()), {webkitRelativePath:'my local folder/' + path})
const folder = [file('comic/001.JPG'),file('comic/002.jpg'),file('bonus/1.png'),file('drafts/3.png'),
  file('studio/notes.txt'),file('studio/volumes.json','[[1,"正篇"]]'),file('.git/HEAD')]

test('local ZIP excludes private paths and deselected chapters, including the first-page cover', async ()=>{
  const book = await loadLocal(folder)
  const volume = prepareVolume(book,[false,true],'旅程','小明',{chapterTitles:true})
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

test('explicit page ranges preserve story order and invalid ranges never select everything',()=>{
  assert.deepEqual(pageIndices('  ',3),[0,1,2])
  assert.deepEqual(pageIndices('５，1、3-4,4,2至3',6),[0,1,2,3,4])
  assert.deepEqual(pageIndices('5, 1 – 2',5),[0,1,4])
  for (const range of ['-','1-','0','2-1','4','1,','1 2','1,,2','1.1','0x1','1,xyz','1-9999999999999999']) {
    assert.throws(()=>pageIndices(range,3),/页码/)
  }
})

test('a partial release regenerates metadata and exports only approved languages, kinds and pages',async()=>{
  const source={
    title:'private-title',author:'private-author',language:'zh-Hans',description:'private-description',tags:['private-tag'],
    cover:'secret/01.webp',notes:'private-notes',direction:'rtl',mode:'scroll',
    chapters:[{title:'private-chapter',pages:[
      {src:'secret/01.webp',text:'private-1'},
      {src:'secret/02.webp',text:'private-2',alt:'private-alt',translations:{
        en:{text:'public-text',src:'secret/en.webp',alt:'private-en'},
        fr:{src:'secret/fr.webp',text:'private-fr',alt:'private-alt'},
        ja:{text:'private-ja'},
      }},
      'secret/03.webp',
    ]}],
  }
  const book=await loadLocal([file('comic.json',JSON.stringify(source)),file('secret/01.webp','private-1'),
    file('secret/02.webp','public-2'),file('secret/03.webp','private-3'),file('secret/en.webp','private-en'),
    file('secret/fr.webp','public-fr'),file('drafts/idea.webp','private-draft')])
  const selected={cover:true,ranges:['2'],languages:{en:{text:true},fr:{images:true}}}
  const volume=prepareVolume(book,[true],'公开版','',selected)
  assert.deepEqual([...volume.images.keys()],['ch01/001.webp','translations/fr/ch01/001.webp'])
  assert.equal(volume.comic.cover,'ch01/001.webp')
  assert.equal(volume.comic.chapters[0].title,'第 1 话')
  assert.deepEqual(volume.comic.chapters[0].pages,[{src:'ch01/001.webp',translations:{
    en:{text:'public-text'},fr:{src:'translations/fr/ch01/001.webp'},
  }}])
  assert.equal(volume.comic.direction,'rtl')
  assert.equal(volume.comic.mode,'scroll')
  const zip=await createArchive(volume,new AbortController().signal,()=>{})
  assert.doesNotMatch(await zip.text(),/secret|private-|drafts/)
  const withExtras=prepareVolume(book,[true],'公开版','笔名',{...selected,intro:true,chapterTitles:true,descriptions:true,transcripts:true})
  assert.match(withExtras.data,/private-description/)
  assert.match(withExtras.data,/private-alt/)
  assert.match(withExtras.data,/private-2/)
  assert.doesNotMatch(withExtras.data,/private-author|private-1|private-ja|private-fr|private-en|private-notes/)
  assert.throws(()=>prepareVolume(book,[true],'书','',{ranges:['4']}),/页码/)
})
