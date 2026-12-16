import {readFileSync, statSync, realpathSync, writeFileSync} from 'node:fs'
import {basename, dirname, join, relative, resolve, isAbsolute, sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import {applyChanges, assess, original, parseChanges, templateFor} from '../src/annotations.ts'
import {MAX_MANIFEST} from '../src/model.ts'
import {inspectComic} from '../src/checks.ts'
import {inventory,examine} from './image-files.mjs'

const help=`星页邮局 · 本机漫画标注和预览报告
node mark-comic.mjs <含 comic.json 的目录> [选项]
  默认输出 JSON 报告，含图片大小估算及人工复核提示，不联网、不写文件。
  --template             输出标注 JSON，保留画格与已有对白的位置，不含台词
  --chapter 1            只列一话的模板或预览估算。合并标注时不可使用
  --changes 文件名        验证标注并预览差异，默认不写入
  --output 新文件.json    仅与 --changes 同用。将完整清单副本另存到作品目录外，拒绝覆盖
  --json                 默认输出 JSON，可省略
  --help                 显示本帮助
退出码 0 成功，1 校验失败，2 参数或文件错误。模板输出本身就是 JSON。
`
function read(path,limit) {
  const size=statSync(path)
  if (!size.isFile()||size.size>limit) throw new Error('请使用大小符合限制的普通 JSON 文件。')
  return new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(path))
}
function optionsFor(args) {
  const options={}
  for (let i=0;i<args.length;i++) {
    const arg=args[i]
    if (arg==='--json') continue
    if (arg==='--template') {options.template=true;continue}
    if (['--chapter','--changes','--output'].includes(arg)) {
      if (options[arg.slice(2)]!==undefined || !args[i+1] || args[i+1].startsWith('--')) throw new Error('选项重复或缺少参数。')
      options[arg.slice(2)]=args[++i]
    } else if (!options.dir&&!arg.startsWith('-')) options.dir=arg
    else throw new Error('请使用 --help 查看参数。')
  }
  if (!options.dir||options.changes&&(options.chapter||options.template)||options.output&&!options.changes) {
    throw new Error('请指定作品目录。--changes 不与 --chapter 或 --template 混用，--output 需与 --changes 同用。')
  }
  return options
}
function saveCopy(root,name,text) {
  const out=resolve(name)
  const dir=realpathSync(dirname(out))
  const path=relative(root,dir)
  if ((!isAbsolute(path)&&path!=='..'&&!path.startsWith('..'+sep))||!out.toLowerCase().endsWith('.json')) {
    throw new Error('请另存为作品目录以外的新 JSON 文件，勿写入成稿目录。')
  }
  writeFileSync(join(dir,basename(out)),text,{flag:'wx'})
}
export async function mark(args) {
  const options=optionsFor(args)
  const root=realpathSync(options.dir)
  const files=new Set(inventory(root))
  if (!files.has('comic.json')) throw new Error('请选择直接包含 comic.json 的漫画文件夹。')
  const base=await original(read(join(root,'comic.json'),MAX_MANIFEST))
  const chapter=options.chapter===undefined?undefined:Number(options.chapter)
  if (options.template) return templateFor(base,chapter)
  const result=options.changes?applyChanges(base,parseChanges(read(options.changes,MAX_MANIFEST*4))):{...base,changes:[]}
  const {report}=inspectComic({scope:'local',files,text:result.text,inspect:name=>examine(name,join(root,name))})
  const review=report.ok?assess(result.comic,name=>statSync(join(root,name)).size,chapter):undefined
  if (report.ok&&options.output) saveCopy(root,options.output,result.text)
  return {version:1,ok:report.ok,written:!!options.output&&report.ok,manifestSha256:base.hash,changes:result.changes,
    review,summary:report.summary,guided:report.guided,issues:report.issues,omitted:report.omitted}
}
async function run(args) {
  if (args.includes('--help')||args.includes('-h')) {console.log(help);return 0}
  try {
    const result=await mark(args)
    console.log(JSON.stringify(result,null,2))
    return result.ok===false?1:0
  } catch(e) {
    const io=!!e.code
    const message=e.code==='EEXIST'?'目标文件已存在，未覆盖。':io?'无法读取或另存文件，请核对路径和权限。':
      e instanceof SyntaxError?'标注 JSON 无法解析。':e.message
    console.log(JSON.stringify({version:1,ok:false,written:false,error:{code:io?'file_error':'invalid_input',message}}))
    return io||/选项|参数|指定作品目录/.test(message)?2:1
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) process.exitCode=await run(process.argv.slice(2))
