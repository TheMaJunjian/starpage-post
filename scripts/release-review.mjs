import { pathToFileURL } from 'node:url'
import { prepare, writeOutputs } from './release-files.mjs'
import { inspectPublished } from './online-review.mjs'

const help=`星页邮局 · 增量发布与线上验收
node release-review.mjs [纯发布目录] [选项]
  默认只在本机检查完整目录，输出 JSON。不上传、不改稿、不删除文件。
  --strict               提醒也视为不通过
  --video                指定独立视频。只核对仓库文件，外部视频直链不联网
  --novel                指定小说。没有本地目录时可用于小说仓库或教学样例
  --require-trailer      要求漫画预告资料
  --snapshot 新文件.json  保存本地文件摘要，放在发布目录以外
  --previous 快照.json    对比同一作品上次的文件及受影响的章节
  --delta 新目录          与 --previous 同用，仅另存新增及修改的文件
  --published 地址       只读验收公开阅读链接或公开 GitHub 地址。仅此选项开启联网
  --catalog              另对照书城条目。未收录单独报告
  --listed               要求已经收录且资料相符
  --lite                 核对省流索引和对应图片。已上架的自定义分支另加 --catalog
  --all                  逐个下载所有引用文件，可能产生大量流量
  --json                 默认输出 JSON，可省略
默认抽查封面和首尾正文。提供上次快照时加查变动文件，超过 48 项或 64 MiB 的变动报告待验收。
抽查成功只代表所查文件通过。未运行浏览器，仍需试读。只在确认版本无误后把快照用作下次基准。
退出码 0 所请求的检查通过，1 核验未通过，2 用法或文件错误。`
function parse(args) {
  const options={}
  for (let i=0;i<args.length;i++) {
    const flag=args[i]
    if (flag==='--json') continue
    if (!flag.startsWith('-')&&!options.directory) {options.directory=flag;continue}
    const key=flag==='--require-trailer'?'trailer':flag.slice(2)
    if (Object.hasOwn(options,key)) throw new Error('参数重复。')
    if (['--strict','--video','--novel','--require-trailer','--catalog','--listed','--lite','--all'].includes(flag)) options[key]=true
    else if (['--snapshot','--previous','--delta','--published'].includes(flag)&&args[i+1]&&!args[i+1].startsWith('-')) {
      options[key]=args[++i]
    } else throw new Error('参数或取值有误，请用 --help 查看用法。')
  }
  if (!options.directory&&!options.published) throw new Error('请指定纯发布目录或 --published 公开地址。')
  if(options.video&&(options.novel||options.trailer||options.lite))throw Error('独立视频不使用小说、漫画预告或省流图参数。')
  if (options.novel&&options.trailer) throw new Error('小说和漫画预告不能混用。')
  if (!options.directory&&(options.previous||options.delta||options.snapshot)) throw new Error('增量比较和快照需要完整本地发布目录。')
  if (!options.published&&(options.catalog||options.listed||options.all||options.lite)) throw new Error('线上选项需要 --published 公开地址。')
  if (options.delta&&!options.previous) throw new Error('增量目录需要 --previous 上次快照。')
  if (options.delta&&options.snapshot) throw new Error('请先生成增量目录，确认版本后再单独另存新快照。')
  return options
}

export async function reviewRelease(args) {
  const options=parse(args)
  const result={version:1,ok:false,written:{},network:false}
  try {
    let prepared
    if (options.directory) {
      prepared=await prepare(options.directory,options)
      result.local=prepared.local
      if (!result.local.ok) return result
    }
    if (options.published) {
      result.network=true
      result.published=await inspectPublished(options,prepared)
      if (!result.published.ok) return result
    }
    if (prepared) result.written=await writeOutputs(prepared,options)
    result.ok=true
    return result
  } catch(e) {
    const message=e.code==='EEXIST'?'目标已存在，未覆盖。请另选新文件或目录。':
      e.code?'读取或另存失败，请检查输入和输出位置。未完成的增量目录请勿发布。':
        e instanceof SyntaxError?'无法解析 JSON。':e.message
    result.error={code:e.code?'file_error':'invalid_input',message}
    return result
  }
}
async function run(args) {
  if (args.includes('--help')||args.includes('-h')) { console.log(help);return 0 }
  try {
    const result=await reviewRelease(args)
    console.log(JSON.stringify(result,null,2))
    return result.ok?0:result.error?.code==='file_error'?2:1
  } catch(e) {
    console.log(JSON.stringify({version:1,ok:false,network:false,written:{},error:{code:'arguments',message:e.message}}))
    return 2
  }
}
if (process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url) process.exitCode=await run(process.argv.slice(2))
