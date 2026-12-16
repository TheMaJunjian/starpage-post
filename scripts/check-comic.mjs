import { openSync, closeSync, readSync, readFileSync, readdirSync, statSync, fstatSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { MAX_TEXT, TEXT } from '../src/novel.ts'
import { inspectNovel, chapterProblem, chapterTitles } from '../src/novelChecks.ts'
import { inferComic, parseVolumes, serialize, MAX_MANIFEST } from '../src/model.ts'
import {
  badEncoding, binaryFailure, imageProblem, inspectComic, locationOf, requiredLanguages, tooLarge,
} from '../src/checks.ts'

export function inventory(root, prefix = '', excluded = {count:0}) {
  const files = []
  for (const entry of readdirSync(join(root,prefix), {withFileTypes:true})) {
    if (entry.name.startsWith('.') || ['node_modules','__MACOSX'].includes(entry.name) ||
      entry.isSymbolicLink() || (!entry.isFile() && !entry.isDirectory())) {
      excluded.count++
      continue
    }
    const path = prefix ? prefix + '/' + entry.name : entry.name
    if (entry.isFile()) files.push(path)
    if (entry.isDirectory()) files.push(...inventory(root,path,excluded))
  }
  return files
}

function examine(path, absolute) {
  let file
  try {
    file = openSync(absolute,'r')
    const header = Buffer.alloc(80)
    const size = fstatSync(file).size
    const read = readSync(file,header,0,header.length,0)
    return imageProblem(path,size,header.subarray(0,read))
  } catch { return binaryFailure }
  finally { if (file !== undefined) closeSync(file) }
}

export function inspectDirectory(root, options={}) {
  const excluded={count:0}
  const files = new Set(inventory(root,'',excluded))
  const novel=options.novel || (!options.infer && !files.has('comic.json') && [...files].some(f=>f.toLowerCase()==='novel.json'))
  const name=novel?'novel.json':'comic.json'
  const inspect=novel?inspectNovel:inspectComic
  const optionsForCheck = {
    release:options.release,excludedEntries:excluded.count,requireTrailer:options.requireTrailer,
    strict:options.strict,required:options.required,scope:'local',files,
    inspect:path=>examine(path,join(root,path)),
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
    optionsForCheck.inspect=path=>{
      if (!TEXT.test(path)) return examine(path,join(root,path))
      try {
        const file=join(root,path)
        const size=statSync(file).size
        return chapterProblem(size,size>MAX_TEXT?undefined:readFileSync(file),path,titles.get(path))
      } catch { return {code:'unreadable_text',message:'无法读取正文文件。'} }
    }
  }
  return inspect({...optionsForCheck,text})
}

function explain(issue,novel=false) {
  const label = [locationOf(issue,novel),issue.field,issue.path].filter(Boolean).join(' · ')
  const positions = issue.positions?.slice(0,10).map(p=>novel?p.chapter:p.chapter+'-'+p.page).join('、')
  return [label,issue.message,issue.suggestion && '建议改为 '+issue.suggestion,positions && (novel?'章 ':'话-页 ')+positions].filter(Boolean).join('  ')
}

// Keep the original programmatic API for callers of the source module.
export function checkComic(root, infer=false) {
  const {comic,report} = inspectDirectory(root,{infer})
  if (report.novel) throw new Error('小说请使用 inspectDirectory 检查。')
  if (!report.ok) throw new Error(report.issues.filter(i=>i.severity==='error').map(issue=>explain(issue)).join('\n'))
  const {duplicates,pages} = report.summary
  return {comic,duplicates,count:pages}
}

const help = `星页邮局 · 发布前检查
node check-comic.mjs <作品目录> [选项]
node check-novel.mjs <小说目录> [选项]
  --novel                 指定 novel.json，核对 UTF-8 正文与逐章译文
  --json                  输出 JSON 报告，供 AI 或脚本解析
  --strict                任何提醒也会导致检查不通过
  --release               检查独立发布目录，拒绝清单外的文件及多余字段
  --require-trailer       要求漫画预告资料，防止误发成普通漫画
  --require-lang en,ja    每页或每章都要有对应语言的翻译
  --require-text en       每页或每章都要有对应语言的文字译文
  --require-images en     每页都要有对应语言的译图
  --infer                 从现有图片推断清单，只向标准输出写清单
  -h, --help              显示用法
不联网，不改文件。未提供目录时使用当前目录。语言选项可以组合使用。
退出码 0 通过，1 清单或素材有问题，2 参数或读取错误。`

export function run(args) {
  const json=args.includes('--json')
  try {
    if (args.includes('--help') || args.includes('-h')) { console.log(help); return 0 }
    const options={novel:basename(process.argv[1]||'')==='check-novel.mjs',infer:false,strict:false,release:false,required:[]}
    let dir
    for (let i=0;i<args.length;i++) {
      const arg=args[i]
      if (arg==='--infer') options.infer=true
      else if (arg==='--novel') options.novel=true
      else if (arg==='--strict') options.strict=true
      else if (arg==='--release') options.release=true
      else if (arg==='--require-trailer') options.requireTrailer=true
      else if (arg==='--json') continue
      else if (['--require-lang','--require-text','--require-images'].includes(arg)) {
        const kind=arg==='--require-lang'?'any':arg==='--require-text'?'text':'images'
        const values=requiredLanguages(args[++i]||'',kind)
        if (!values.length) throw new Error('请在 '+arg+' 后提供语言代码。')
        options.required.push(...values)
      } else if (arg.startsWith('-') || dir!==undefined) throw new Error('参数无法识别。请使用 --help 查看用法。')
      else dir=arg
    }
    if (options.infer && (options.novel || json || options.required.length || options.strict || options.release || options.requireTrailer)) {
      throw new Error('--infer 只输出推断的清单，请将它单独运行。')
    }
    const {report,comic}=inspectDirectory(resolve(dir||'.'),options)
    const s=report.summary
    if (json) console.log(JSON.stringify(report,null,2))
    else if (options.infer && report.ok) process.stdout.write(serialize(comic))
    else {
      if (report.novel) console.log((report.ok?'✓ 通过':'✗ 未通过')+'  '+(s.title||'novel.json')+' · '+s.chapters+' 章 · '+s.checkedFiles+' 个文件')
      else console.log(`${report.ok?'✓ 通过':'✗ 未通过'}  ${s.title||'comic.json'} · ${s.chapters} 话 · ${s.pages} 页 · ${s.checkedFiles} 个文件`)
      if (report.trailer) console.log('  漫画预告 · '+report.trailer+' · 需人工复核授权、外链、画面和译文是否剧透。')
      if (report.supportProviders) console.log('  支持作者 · '+report.supportProviders.join('、')+' · 只检查地址格式，请自行核对收款人。')
      if (report.guided) {
        const g=report.guided
        console.log('  分格与旁读 · '+g.panels+' 格，'+g.dialoguePages+' 页，'+g.lines+' 句，'+g.frames+' 次换画，'+g.layers+' 个图层。请核对公开范围。')
      }
      if (report.postcards) console.log('  漫画明信片 · 原图 '+report.postcards.original+' 页 · 译图 '+report.postcards.translations+' 张，请逐张确认作者同意摘图分享。')
      for (const l of report.languages) if (report.novel) console.log('  '+l.code+'  译文 '+l.covered+'/'+s.chapters+' 章')
      else console.log(`  ${l.code}  翻译 ${l.covered}/${s.pages} 页 · 译文 ${l.textPages} · 译图 ${l.imagePages}`)
      for (const issue of report.issues) {
        console.error('['+(issue.severity==='error'?'错误':'提醒')+']',issue.code,explain(issue,report.novel))
      }
      console.log(`${s.errors} 个错误 · ${s.warnings} 个提醒`+(report.omitted?' · 其余 '+report.omitted+' 项已省略':''))
    }
    return report.ok ? 0 : 1
  } catch(e) {
    const text=e.code ? '无法访问作品目录或清单，请检查路径和权限。' : e.message
    if (json) console.log(JSON.stringify({version:1,ok:false,error:{code:'input_error',message:text}}))
    else console.error(text)
    return 2
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) process.exitCode=run(process.argv.slice(2))
