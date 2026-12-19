import { basename, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { contactOptions } from '../src/feedbackChannel.ts'
import { attributionNotice } from '../src/attribution.ts'
import { serialize } from '../src/model.ts'
import { comicPassages } from '../src/readingText.ts'
import { readingPlan } from '../src/readingPlan.ts'
import { locationOf, requiredLanguages } from '../src/checks.ts'
import { inspectDirectory } from './inspect-directory.mjs'
export { inventory } from './image-files.mjs'
export { inspectDirectory }

function explain(issue,novel=false,video=false) {
  const label = [locationOf(issue,novel,video),issue.field,issue.path].filter(Boolean).join(' · ')
  const positions = issue.positions?.slice(0,10).map(p=>novel?p.chapter:p.chapter+'-'+p.page).join('、')
  return [label,issue.message,issue.suggestion && '建议改为 '+issue.suggestion,positions && (novel?'章 ':'话-页 ')+positions].filter(Boolean).join('  ')
}

// Keep the original programmatic API for callers of the source module.
export function checkComic(root, infer=false) {
  const {comic,report} = inspectDirectory(root,{infer})
  if (report.video||report.novel) throw new Error('独立视频与小说请使用 inspectDirectory 检查。')
  if (!report.ok) throw new Error(report.issues.filter(i=>i.severity==='error').map(issue=>explain(issue)).join('\n'))
  const {duplicates,pages} = report.summary
  return {comic,duplicates,count:pages}
}

const help = `星页邮局 · 发布前检查
node check-comic.mjs <作品目录> [选项]
node check-novel.mjs <小说目录> [选项]
node check-video.mjs <视频目录> [选项]
  --video                 指定 video.json，核对 MP4/WebM 与 WebVTT 字幕。外链不联网
  --novel                 指定 novel.json，核对 UTF-8 正文与逐章译文
  --json                  输出 JSON 报告，供 AI 或脚本解析
  --reading-plan          盘点已有资料、覆盖率和待确认位置，不含正文
  --reading-preview 1:2   本地预览第 1 章第 2 页的口述顺序，可加 :en。输出含正文，勿上传
  --strict                任何提醒也会导致检查不通过
  --release               检查独立发布目录，拒绝清单外的文件及多余字段
  --require-trailer       要求漫画预告资料，防止误发成普通漫画
  --require-lang en,ja    每页或每章都要有翻译，独立视频每集都要有该语言字幕
  --require-text en       每页或每章都要有对应语言的文字译文
  --require-images en     每页都要有对应语言的译图
  --require-scene en,ja   每处已标注的画内文字都要有对应译文
  --infer                 从现有图片推断清单，只向标准输出写清单
  -h, --help              显示用法
不联网，不改文件。未提供目录时使用当前目录。语言选项可以组合使用。
退出码 0 通过，1 清单或素材有问题，2 参数或读取错误。`

export function run(args) {
  const plan=args.includes('--reading-plan')
  const json=args.includes('--json')||plan||args.includes('--reading-preview')
  let preview
  try {
    if (args.includes('--help') || args.includes('-h')) { console.log(help); return 0 }
    const options={video:basename(process.argv[1]||'')==='check-video.mjs',novel:basename(process.argv[1]||'')==='check-novel.mjs',infer:false,strict:false,release:false,required:[]}
    let dir
    for (let i=0;i<args.length;i++) {
      const arg=args[i]
      if (arg==='--infer') options.infer=true
      else if (arg==='--video') options.video=true
      else if (arg==='--novel') options.novel=true
      else if (arg==='--strict') options.strict=true
      else if (arg==='--release') options.release=true
      else if (arg==='--require-trailer') options.requireTrailer=true
      else if (arg==='--json'||arg==='--reading-plan') continue
      else if (arg==='--reading-preview'){
        preview=/^([1-9]\d{0,4}):([1-9]\d{0,4})(?::([a-zA-Z0-9-]{2,63}))?$/.exec(args[++i]||'')
        if(!preview)throw Error('请用 --reading-preview 1:2 或 1:2:en 指定章、页及可选语种。')
      }
      else if (['--require-lang','--require-text','--require-images','--require-scene'].includes(arg)) {
        const kind=arg==='--require-lang'?'any':arg==='--require-text'?'text':arg==='--require-scene'?'scene':'images'
        const values=requiredLanguages(args[++i]||'',kind)
        if (!values.length) throw new Error('请在 '+arg+' 后提供语言代码。')
        options.required.push(...values)
      } else if (arg.startsWith('-') || dir!==undefined) throw new Error('参数无法识别。请使用 --help 查看用法。')
      else dir=arg
    }
    if(options.video&&options.novel)throw Error('一次请选择一种作品形式。')
    if (options.infer && (options.video || options.novel || json || options.required.length || options.strict || options.release || options.requireTrailer)) {
      throw new Error('--infer 只输出推断的清单，请将它单独运行。')
    }
    const paragraphs=plan?new Map():undefined
    const {report,comic,novel,video}=inspectDirectory(resolve(dir||'.'),{...options,paragraphs})
    if(plan&&(comic||novel))report.readingPlan=readingPlan(comic||novel,paragraphs)
    if(plan&&video)report.readingPlan={kind:'video',summary:{episodes:video.chapters.length},availableKinds:[]}
    if(plan&&report.readingPlan&&report.media)report.readingPlan.media={...report.media,needsPlaybackCheck:true}
    if(preview&&(novel||video))throw Error('逐页口述预览只适用于漫画。')
    if(preview&&comic){
      const chapter=Number(preview[1])-1,page=Number(preview[2])-1,lang=preview[3]||''
      const item=comic.chapters[chapter]?.pages[page]
      if(!item)throw Error('指定的口述预览位置超出章节页数。')
      if(lang&&!Object.hasOwn(item.translations??{},lang))throw Error('该页没有指定语种。')
      const lines=comicPassages({comic},{chapter,page,focus:'page'},lang,true)
      report.readingPreview={ch:chapter+1,page:page+1,language:lang||'original',containsText:true,
        steps:lines.map((row,i)=>({step:i+1,kind:row.kind,panelId:row.panelId,cue:row.at.cue,
          ...(item.audio&&{authorAudio:!!(row.at.cue&&item.audio[row.at.cue])}),sceneId:row.sceneId,speaker:row.speaker,text:row.text,pauseMs:row.ms}))}
    }
    const s=report.summary
    if (json) console.log(JSON.stringify(report,null,2))
    else if (options.infer && report.ok) process.stdout.write(serialize(comic))
    else {
      if (report.video) console.log((report.ok?'✓ 通过':'✗ 未通过')+'  '+(s.title||'video.json')+' · '+s.chapters+' 集 · '+s.checkedFiles+' 个文件')
      else if (report.novel) console.log((report.ok?'✓ 通过':'✗ 未通过')+'  '+(s.title||'novel.json')+' · '+s.chapters+' 章 · '+s.checkedFiles+' 个文件')
      else console.log(`${report.ok?'✓ 通过':'✗ 未通过'}  ${s.title||'comic.json'} · ${s.chapters} 话 · ${s.pages} 页 · ${s.checkedFiles} 个文件`)
      if (report.attribution) console.log('  '+attributionNotice(report.attribution))
      if (s.audioFiles) console.log('  作者配音 · '+s.audioFiles+' 份音频，请按原文核对播放顺序和公开授权。')
      if(report.media){
        const m=report.media
        console.log('  '+(report.video?'分集':'漫画片段')+' '+m.items+' · 本地视频 '+m.videoFiles+' · 字幕 '+m.subtitleFiles+' · 外部直链 '+m.externalUnverified+'（未联网）。请实际试播。')
        for(const l of m.languages)console.log('  '+l.code+' 字幕 '+l.covered+'/'+m.items)
      }
      if (report.trailer) console.log('  漫画预告 · '+report.trailer+' · 需人工复核授权、外链、画面和译文是否剧透。')
      if (report.reading) console.log('  导读 · '+Object.values(report.reading).reduce((sum,n)=>sum+n,0)+' 项。请试读每个指向与揭晓位置，同幕对应关系需另行核实。')
      if (report.feedbackChannel) console.log('  读者反馈 · '+contactOptions[report.feedbackChannel]+' · 核对接收方式与公开授权，无需发送测试消息。')
      if (report.supportProviders) console.log('  支持作者 · '+report.supportProviders.join('、')+' · 只检查地址格式，请自行核对收款人。')
      if (report.sceneText) {
        const {pages,regions,languages}=report.sceneText
        console.log('  画内文字 · '+pages+' 页，共 '+regions+' 处。请点原图核对位置与译文。')
        for (const l of languages) console.log('  '+l.code+'  画内译文 '+l.translated+'/'+regions+' 处')
      }
      if(report.printed)console.log('  带字原图 · '+report.printed.pages+' 页，'+report.printed.entries+' 个步骤，'+report.printed.regions+' 个定位框。用 --reading-preview 1:1 核对实际顺序。')
      if (report.guided) {
        const g=report.guided
        console.log('  分格与旁读 · '+g.panels+' 格，'+g.dialoguePages+' 页，'+g.lines+' 句，'+g.frames+' 次换画，'+g.layers+' 个图层。请核对公开范围。')
      }
      if (report.postcards) console.log('  漫画明信片 · 原图 '+report.postcards.original+' 页 · 译图 '+report.postcards.translations+' 张，请逐张确认作者同意摘图分享。')
      for (const l of report.languages) if (report.novel) console.log('  '+l.code+'  译文 '+l.covered+'/'+s.chapters+' 章')
      else console.log(`  ${l.code}  翻译 ${l.covered}/${s.pages} 页 · 译文 ${l.textPages} · 译图 ${l.imagePages}`)
      for (const issue of report.issues) {
        console.error('['+(issue.severity==='error'?'错误':'提醒')+']',issue.code,explain(issue,report.novel,report.video))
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
