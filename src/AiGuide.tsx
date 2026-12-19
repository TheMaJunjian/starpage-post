import { useRef, useState } from 'react'
import { ArrowUpRight, MailOpen } from 'lucide-react'
import { enhanceHints, planRequest, publishModes, type PublishMode } from './publishChoices.ts'
import { PUBLIC_URL } from './sources.ts'
import { CopyButton } from './ui.tsx'
import './aiGuide.css'

const start=PUBLIC_URL+'ai.txt'
const topics={
  comic:{name:'漫画',sample:'《明早的船》',practice:'按互动漫画教程用《明早的船》核对检查结果、图片用量和一次标注预演'},
  novel:{name:'小说',sample:'小说《风的来信》',practice:'用小说《风的来信》核对原文、英文与发布目录'},
  video:{name:'视频',sample:'《灯塔来信》',practice:'用《灯塔来信》核对两集视频和双语字幕，离线演练发布检查'},
  preview:{name:'漫画预告',sample:'《雾里多了一站》',practice:'用虚构样片《雾里多了一站》核对预告资料、译文与发布目录'},
}
const learningTasks=['learn','practice','prepare','compare','review','inventory','printed'] as const
const titles={
  plan:'先看方案',publish:'发布并上架',learn:'只学流程',practice:'演练样例',prepare:'整理成稿',
  compare:'增量对比',review:'线上验收',inventory:'盘点资料',printed:'带字成稿',
}
type Task=keyof typeof titles
const more:Partial<Record<Task,[string,string]>>={
  plan:['./kit/PUBLISH_OPTIONS.txt','查看三种方案'],
  publish:['./kit/LISTING_PROMPT.txt','查看上架流程'],
  printed:['./kit/PRINTED_PROMPT.txt','查看带字成稿教程'],
  inventory:['./kit/READING_PROMPT.txt','查看导读教程'],
  review:['./kit/RELEASE_PROMPT.txt','查看验收教程'],
}

export function AiGuide({format='comic'}:{format?:keyof typeof topics}) {
  const [task,setTask]=useState<Task>(()=>{
    const initial=new URLSearchParams(location.search).get('task')
    return initial==='publish'||initial==='plan'?initial:'learn'
  })
  const [mode,select]=useState<PublishMode>('auto')
  const comparing=task==='plan'
  const choosing=comparing||task==='publish'
  const tasks:Task[]=['plan','publish',...learningTasks.filter(k=>k!=='printed'||format==='comic')]
  function switchTask(next:Task) {
    setTask(next)
    // Keep a read-only plan read-only after a reload or a change of medium.
    const url=new URL(location.href)
    if(next==='plan'||next==='publish')url.searchParams.set('task',next)
    else url.searchParams.delete('task')
    if(url.href!==location.href)history.replaceState(history.state,'',url)
  }
  const choice=publishModes[mode]
  const note=useRef<HTMLParagraphElement>(null)
  const {name,sample,practice}=topics[format]
  const messages:Record<Task,string>={
    learn:'请读 '+start+' ，用官方样例了解星页邮局的'+name+'发布流程，简要告诉我你能代办什么。只学习，不运行工具、不碰我的文件、不发布。',
    practice:'请读 '+start+' ，只在临时目录演练官方样例。核验工具后，'+practice+'，告诉我实际结果。不要碰我的作品或发布。',
    prepare:'请读 '+start+' ，只用我指定的'+name+'定稿，在本地另建阅读副本并检查。保留原有内容和编排，缺项问我。不要改原稿、推送或上架。',
    compare:'请读 '+start+' ，只在本机对比指定的'+name+'发布副本与上次已验证的快照。列出变化的章节、文件、上传量和待确认的移除项。缺少基准时告诉我，不改稿、不推送、不上架。',
    review:'请读 '+start+' ，只读抽查我指定的'+name+'公开阅读链接，对照书城资料和已有省流版。报告已验证与未验证的范围、差异和可用链接。不改仓库、不发帖、不重新发布。',
    inventory:'请读 '+start+' 和 '+PUBLIC_URL+'kit/READING_PROMPT.txt ，只在本机盘点我指定的'+name+'成稿。核验检查器后用 --reading-plan 找出能直接使用的阅读功能，列出可复用的位置和需要我决定的事项。没有资料就跳过。不写入、不改稿、不发布。',
    printed:'请读 '+start+' 和 '+PUBLIC_URL+'kit/PRINTED_PROMPT.txt ，只在本机盘点我指定的已定稿带字漫画、剧本和现有标注。按成稿核对真实署名、顺序和静默格，列出能直接复用、需确认及缺少的资料。不改稿、不重绘、不上传。先报告，不制作或发布副本。',
    publish:choice.publish,
    plan:planRequest(mode,format),
  }
  const tips:Record<Task,string>={
    plan:'还在创作时，可以先了解哪些素材值得保留。发出这句只会让 AI 给建议。',
    publish:'发给能操作 GitHub 的 AI。还在创作时选「先看方案」，本地试读选「整理成稿」。',
    learn:'粘贴到创作对话即可。AI 不能联网时，把样例包交给它，先读 START_HERE.txt。',
    practice:'让能运行本地工具的 AI 用'+sample+'练习。无需提供自己的作品。',
    prepare:'告诉 AI 成稿在哪、这次处理哪些章节。你可以先试读，再决定是否发布。',
    compare:'提供两次发布的本机位置。快照保存在发布目录外，未引用的旧文件不会自动删除。',
    printed:'先盘点现成剧本、原字和坐标。需要整理副本时，再告诉 AI 处理哪些页。',
    inventory:'已有图片或正文就可以阅读。AI 能找出现成的文字和坐标，帮你判断还有哪些功能可用。',
    review:'把已公开的阅读链接一起发给 AI。默认抽查封面和首尾正文，全量核对会下载全部文件。',
  }
  if(format==='video'){
    messages.inventory='请读 '+start+' 和 '+PUBLIC_URL+'kit/VIDEO_PROMPT.txt ，只用已获准查看的视频成稿，在本地核验检查器后运行 --reading-plan，核对分集、已有字幕与外链。仅报告，不转制、不上传、不发布。'
    messages.review='请按 '+start+' 只读核对我给的公开视频清单、观看链接和书城资料，区分已检验的仓库文件、未联网的外部直链与实际试播结果。不发帖、不修改。'
    tips.inventory='核对已有视频和字幕，外部链接只检查格式。'
    tips.review='请提供公开观看链接。抽查仓库文件会消耗流量，外部视频需要单独试播。'
  }
  const [href,label]=format==='video'&&['learn','practice','prepare','inventory'].includes(task)?['./kit/VIDEO_PROMPT.txt','查看视频教程']:(task==='compare'?more.review:more[task])??['./ai.txt','查看 AI 教程']
  return <section id="ai" className="ai-guide" aria-labelledby="ai-title">
    <div className="ai-top">
      <h2 id="ai-title"><MailOpen size={21} aria-hidden/>给你的 AI 一句话</h2>
      <div className="ai-options" role="group" aria-label="委托范围">
        {tasks.map(key=><button key={key} className={key==='publish'?'ai-publish':undefined}
          aria-pressed={task===key} onClick={()=>switchTask(key)}>{titles[key]}</button>)}
      </div>
    </div>
    {choosing&&<div className="ai-approach">
      <div className="ai-modes" role="group" aria-label="作品准备方式">
        {(Object.keys(publishModes) as PublishMode[]).map(id=><button key={id}
          aria-pressed={mode===id} onClick={()=>select(id)}>
          <strong>{publishModes[id].label}</strong><small>{publishModes[id].cost}</small>
        </button>)}
      </div>
      <p>{choice.detail}{mode==='enhance'&&enhanceHints[format]}</p>
      <strong className="ai-stage">{comparing?'创作中 · 只看方案，不发布':'已定稿 · 发送后授权公开发布和上架'}</strong>
    </div>}
    <div className="ai-note">
      <p ref={note} tabIndex={0} aria-live="polite">{messages[task]}</p>
      <CopyButton label="复制给我的 AI" text={messages[task]} onFail={()=>{
        note.current?.focus()
        if (note.current) window.getSelection()?.selectAllChildren(note.current)
      }}/>
    </div>
    <footer>
      <p>{tips[task]}</p>
      <a href={href} className="link" target="_blank" rel="noreferrer">{label}<ArrowUpRight size={15}/></a>
    </footer>
  </section>
}

export function GuidedCopy() {
  const [manual,setManual]=useState(false)
  const text='请读 '+start+' 和 '+PUBLIC_URL+'kit/GUIDED_PROMPT.txt ，用《明早的船》的公开清单学会逐格、逐句跟读、旁读、译文与分层，简要说明哪些需要额外素材。只学习，不运行工具、不碰我的文件、不发布。'
  return <>
    <CopyButton text={text} label="复制旁读教学给 AI" className="ink-button" onFail={()=>setManual(true)}/>
    {manual&&<textarea aria-label="旁读教学短句" autoFocus readOnly value={text} onFocus={e=>e.currentTarget.select()}/>}
  </>
}

export const reviewPrompt='请读 '+start+' 和 '+PUBLIC_URL+'kit/GUIDED_PROMPT.txt ，有 transcript 或 textPositions 时再读 '+PUBLIC_URL+'kit/PRINTED_PROMPT.txt ，用我指定的原漫画目录核验 annotations.json。只预演，按话页报告关联、同名换图、缺失摘要和其他待确认项。不要覆盖原稿、推送或发布。'
