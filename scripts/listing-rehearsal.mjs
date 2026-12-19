import { PROJECT, PUBLIC_URL, repoSource } from '../src/sources.ts'
import { catalogEntry } from './catalog.mjs'
import { assets, listingReader, publicBytes, repoInfo, revision, today } from './listing-check.mjs'

// Check the actual public GitHub API, Git object hashes and media paths.
// This path has no request writer and can never register a teaching sample.
export async function rehearse(read=publicBytes) {
  const source=repoSource(PROJECT,'main')
  await repoInfo(read,source)
  const rev=await revision(read,source)
  const index=JSON.parse(await read(PUBLIC_URL+'catalog.json?release='+rev.sha+'&attempt=0',8*1024*1024))
  if(index?.version!==1||!Array.isArray(index.works)) throw new Error('Unexpected catalog version')
  console.log('Read published catalog with '+index.works.length+' works')
  for (const [id,kind] of [['ferry','comic'],['stars','novel'],['fog','preview'],['beacon','video'],['tide','comic']]) {
    const folder=repoSource(PROJECT,'main','public/samples/'+id,kind==='novel',kind==='video')
    const {text,checked,total}=await assets(read,folder,rev)
    const entry=catalogEntry(folder,text,today())
    if ((entry.video?'video':entry.novel?'novel':entry.preview?'preview':'comic')!==kind) throw new Error('Unexpected sample format')
    console.log('Checked '+kind+' '+checked+'/'+total+' files')
  }
}
if (import.meta.main) await rehearse(listingReader(process.env.LISTING_TOKEN))
