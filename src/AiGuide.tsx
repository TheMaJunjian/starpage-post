import { useRef, useState } from 'react'
import { ArrowUpRight, MailOpen } from 'lucide-react'
import { PUBLIC_URL } from './sources.ts'
import { CopyButton } from './ui.tsx'
import './aiGuide.css'

const start=PUBLIC_URL+'ai.txt'
const topics={
  comic:{name:'漫画',sample:'《明早的船》',practice:'按互动漫画教程用《明早的船》核对检查结果、图片用量和一次标注预演'},
  novel:{name:'小说',sample:'小说《风的来信》',practice:'用小说《风的来信》核对原文、英文与发布目录'},
  preview:{name:'漫画预告',sample:'《雾里多了一站》',practice:'用虚构样片《雾里多了一站》核对预告资料、译文与发布目录'},
}
const tasks=['只学流程','演练样例','整理成稿','增量对比','线上验收','盘点资料']

export function AiGuide({format='comic'}:{format?:keyof typeof topics}) {
  const [task,setTask]=useState(0)
  const note=useRef<HTMLParagraphElement>(null)
  const {name,sample,practice}=topics[format]
  const messages=[
    '请读 '+start+' ，用官方样例了解星页邮局的'+name+'发布流程，简要告诉我你能代办什么。只学习，不运行工具、不碰我的文件、不发布。',
    '请读 '+start+' ，只在临时目录演练官方样例。核验工具后，'+practice+'，告诉我实际结果。不要碰我的作品或发布。',
    '请读 '+start+' ，只用我指定的'+name+'定稿，在本地另建阅读副本并检查。保留原有内容和编排，缺项问我。不要改原稿、推送或上架。',
    '请读 '+start+' ，只在本机对比指定的'+name+'发布副本与上次已验证的快照。列出变化的章节、文件、上传量和待确认的移除项。缺少基准时告诉我，不改稿、不推送、不上架。',
    '请读 '+start+' ，只读抽查我指定的'+name+'公开阅读链接，对照书城资料和已有省流版。报告已验证与未验证的范围、差异和可用链接。不改仓库、不发帖、不重新发布。',
    '请读 '+start+' 和 '+PUBLIC_URL+'kit/READING_PROMPT.txt ，只在本机盘点我指定的'+name+'成稿。核验检查器后用 --reading-plan 找出能直接使用的阅读功能，列出可复用的位置和需要我决定的事项。没有资料就跳过。不写入、不改稿、不发布。',
    '请读 '+start+' 和 '+PUBLIC_URL+'kit/PRINTED_PROMPT.txt ，只在本机盘点我指定的已定稿带字漫画、剧本和现有标注。按成稿核对真实署名、顺序和静默格，列出能直接复用、需确认及缺少的资料。不改稿、不重绘、不上传。先报告，不制作或发布副本。',
  ]
  return <section id="ai" className="ai-guide" aria-labelledby="ai-title">
    <div className="ai-top">
      <h2 id="ai-title"><MailOpen size={21} aria-hidden/>给你的 AI 一句话</h2>
      <div className="ai-options" role="group" aria-label="委托范围">
        {(format==='comic'?[...tasks,'带字成稿']:tasks).map((label,i)=><button key={i} aria-pressed={task===i} onClick={()=>setTask(i)}>{label}</button>)}
      </div>
    </div>
    <div className="ai-note">
      <p ref={note} tabIndex={0} aria-live="polite">{messages[task]}</p>
      <CopyButton label="复制给我的 AI" text={messages[task]} onFail={()=>{
        note.current?.focus()
        if (note.current) window.getSelection()?.selectAllChildren(note.current)
      }}/>
    </div>
    <footer>
      <p>{task===0?'粘贴到创作对话即可。AI 不能联网时，把样例包交给它，先读 START_HERE.txt。':
        task===1?'让能运行本地工具的 AI 用'+sample+'练习。无需提供自己的作品。':
        task===2?'告诉 AI 成稿在哪、这次处理哪些章节。你可以先试读，再决定是否发布。':
        task===3?'提供两次发布的本机位置。快照保存在发布目录外，未引用的旧文件不会自动删除。':
        task===6?'先盘点现成剧本、原字和坐标。需要整理副本时，再告诉 AI 处理哪些页。':
        task===5?'已有图片或正文就可以阅读。AI 能找出现成的文字和坐标，帮你判断还有哪些功能可用。':
        '把已公开的阅读链接一起发给 AI。默认抽查封面和首尾正文，全量核对会下载全部文件。'}</p>
      <a href={task===6?'./kit/PRINTED_PROMPT.txt':task===5?'./kit/READING_PROMPT.txt':task>=3?'./kit/RELEASE_PROMPT.txt':'./ai.txt'} className="link" target="_blank" rel="noreferrer">{task===6?'查看带字成稿教程':task===5?'查看导读教程':task>=3?'查看验收教程':'查看 AI 教程'}<ArrowUpRight size={15}/></a>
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
