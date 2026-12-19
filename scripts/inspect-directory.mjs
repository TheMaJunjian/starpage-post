import { readFileSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { MAX_TEXT, TEXT } from '../src/novel.ts'
import { inspectNovel, chapterProblem, chapterTitles, chapterLimits } from '../src/novelChecks.ts'
import { inferComic, parseVolumes, serialize, MAX_MANIFEST } from '../src/model.ts'
import {
  badEncoding, inspectComic, tooLarge,
} from '../src/checks.ts'

import { inspectVideo } from '../src/videoChecks.ts'
import {inventory, examine} from './image-files.mjs'

export function inspectDirectory(root, options={}) {
  const excluded={count:0}
  const files = new Set(inventory(root,'',excluded))
  const novel=options.novel || (!options.video && !options.infer && !files.has('comic.json') && [...files].some(f=>f.toLowerCase()==='novel.json'))
  const video=options.video || (!novel && !options.infer && !files.has('comic.json') && [...files].some(f=>f.toLowerCase()==='video.json'))
  const name=video?'video.json':novel?'novel.json':'comic.json'
  const inspect=video?inspectVideo:novel?inspectNovel:inspectComic
  const optionsForCheck = {
    release:options.release,excludedEntries:excluded.count,requireTrailer:options.requireTrailer,
    strict:options.strict,required:options.required,scope:'local',files,
    inspect:(path,media)=>examine(path,join(root,path),media),
  }
  let text
  if (options.infer) {
    let volumes = []
    const path = 'studio/volumes.json'
    if (files.has(path)) {
      if (statSync(join(root,path)).size > MAX_MANIFEST) throw new Error('分卷文件超过 4 MiB。')
      volumes = parseVolumes(JSON.parse(readFileSync(join(root,path),'utf8').replace(/^\uFEFF/,'')))
    }
    text = serialize(inferComic([...files],basename(root),volumes))
  } else if (files.has(name)) {
    const manifest = join(root,name)
    if (statSync(manifest).size > MAX_MANIFEST) return inspect({...optionsForCheck,manifestProblem:tooLarge})
    const contents=readFileSync(manifest)
    try { text = new TextDecoder('utf-8',{fatal:true}).decode(contents) }
    catch { return inspect({...optionsForCheck,manifestProblem:badEncoding}) }
  }
  if (novel) {
    const parsed=inspectNovel({...optionsForCheck,text,inspect:undefined})
    if (!parsed.novel) return parsed
    const titles=chapterTitles(parsed.novel)
    const limits=chapterLimits(parsed.novel)
    optionsForCheck.inspect=path=>{
      if (!TEXT.test(path)) return examine(path,join(root,path))
      try {
        const file=join(root,path)
        const size=statSync(file).size
        return chapterProblem(size,size>MAX_TEXT?undefined:readFileSync(file),path,titles.get(path),limits.get(path),options.paragraphs)
      } catch { return {code:'unreadable_text',message:'无法读取正文文件。'} }
    }
  }
  return inspect({...optionsForCheck,text})
}
