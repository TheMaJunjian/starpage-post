import { useState } from 'react'
import { ArrowLeft, ArrowUpRight, BookOpen, BookMarked, CircleCheck, ClipboardCheck,
  FileJson, Inbox, Mail, Sparkles } from 'lucide-react'
import { GitHub } from './ui.tsx'
import { CopyText } from './CopyText.tsx'
import { PROJECT_URL } from './sources.ts'
import { appliesTo, forAssistant, updateLevels, updateScopes, type Update, type UpdateFeed, type UpdateProject } from './updates.ts'
import './updates.css'

declare const __UPDATES__:UpdateFeed
declare const __UPDATE_PROMPT__:string
declare const __MEMORY_TEMPLATE__:string
const feed=__UPDATES__

function PromptPanel({project,updates}:{project?:UpdateProject;updates:Update[]}) {
  const [remember,setRemember]=useState(false)
  const prompt=forAssistant(__UPDATE_PROMPT__,project,updates,remember?__MEMORY_TEMPLATE__:undefined)
  return <section>
    <h2><Sparkles size={19}/>交给 AI 核对</h2>
    <p>{project?'提示词已带上当前仓库、相关编号和检查链接。':'选择仓库可生成专用提示词，也可先复制通用版。'}可单独检查已发布的版本，不会发布新内容。</p>
    <label className="update-memory">
      <input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/>
      <span>允许 AI 记在本地创作仓库里</span>
    </label>
    {remember && <p className="memory-note" role="status">提示词会附带约定模板，只授权 AI 在本地合并并记录到 AGENTS.md。不会授权改稿或推送。</p>}
    <CopyText text={prompt} label="维护提示词" download={project||remember?'下载本次提示词':'下载通用提示词'}
      file={project||remember?undefined:'./kit/UPDATE_PROMPT.txt'}/>
  </section>
}

export default function UpdatePage() {
  const [selection,setSelection]=useState(()=>new URLSearchParams(location.search).get('project')||'')
  const project=feed.projects.find(p=>p.repo.toLowerCase()===selection.toLowerCase())
  const unknown=!!selection && !project
  const updates=project?feed.updates.filter(u=>appliesTo(u,project)):feed.updates
  function select(value:string) {
    const url=new URL(location.href)
    if (value) url.searchParams.set('project',value)
    else url.searchParams.delete('project')
    history.replaceState(null,'',url)
    setSelection(value)
  }
  return <main className="shell updates">
    <a href="?view=guide" className="link"><ArrowLeft size={16}/>发布指南</a>
    <section className="updates-heading">
      <div>
        <h1><Inbox size={28}/>上架作品更新</h1>
        <p>准备发布新内容时，按仓库查看本作的要求，也可以交给你的 AI 核对。</p>
      </div>
      <label>选择上架仓库
        <select value={project?.repo||''} onChange={e=>select(e.target.value)}>
          <option value="">全部公告</option>
          {feed.projects.map(p=><option key={p.repo}>{p.repo}</option>)}
        </select>
      </label>
    </section>
    {unknown && <p className="unknown-project" role="status">未找到这个上架仓库，当前显示全部公告。请核对公开仓库名称。</p>}
    <div className="updates-layout">
      <div className="update-list">
        {project && <section className="update-works">
          <h2>已上架的作品</h2>
          {project.works.map(work=><div key={work.reader}>
            <h3>{work.title}</h3>
            <p>{updateScopes[work.format]} · {work.ref}{work.path && ' / '+work.path}
              {work.lite && ' · 省流分支 '+work.lite.ref}</p>
            <div className="update-links">
              <a className="link" href={new URL(work.reader).search}><BookOpen size={16}/>试读</a>
              <a className="link" href={new URL(work.check).search}><ClipboardCheck size={16}/>检查公开仓库</a>
            </div>
          </div>)}
        </section>}
        <h2 aria-live="polite">{project?'相关更新':'全部公告'} · {updates.length}</h2>
        {!updates.length && <p>目前没有涉及这个仓库的更新。</p>}
        {updates.map(u=>{
          const issue=project?.issues.find(item=>item.id===u.id)
          const affected=project?.works.filter(w=>w.updates.includes(u.id))
          return <article key={u.id} className="update-item" id={u.id}>
            <div className="update-meta">
              <strong data-level={u.level}>{updateLevels[u.level]}</strong>
              <span>{updateScopes[u.scope]}</span><time dateTime={u.date}>{u.date}</time>
            </div>
            <h3>{u.title}</h3>
            <p>{u.summary}</p>
            {project && project.works.length>1 && <p>涉及作品　{affected?.map(w=>'《'+w.title+'》').join('、')}</p>}
            {u.steps.length>0 && <ul>{u.steps.map(step=><li key={step}>{step}</li>)}</ul>}
            <div className="update-links">
              {issue && <a className="link" href={issue.url} target="_blank" rel="noreferrer">
                <GitHub size={16}/>查看 Issue #{issue.url.split('/').pop()}</a>}
              <a className="link" href={u.guide} target="_blank" rel="noreferrer">查看说明<ArrowUpRight size={15}/></a>
              <code>{u.id}</code>
            </div>
          </article>
        })}
      </div>
      <aside aria-label="维护工具">
        <PromptPanel key={project?.repo||''} project={project} updates={updates}/>
        <section>
          <h2><BookMarked size={19}/>定稿后再查发布要求</h2>
          <p>写作、绘画或改稿时不打扰。等你要求发布成稿时，AI 再查公告。下次发布时可勾选上方选项，让 AI 更新本地的 <code>AGENTS.md</code>。</p>
          <CopyText text={__MEMORY_TEMPLATE__} label="仓库约定" download="下载约定示例" file="./kit/AGENTS.example.md"/>
        </section>
        <section>
          <h2><Mail size={19}/>接收 Issue 提醒</h2>
          <p>关闭 Issues 也能上架。想在作品仓库收到提醒，可启用 Issues 并登记意愿。无需授予邮局代码写入权。</p>
          <p>收到 Issue 不会启动 AI，等下次发布时再处理即可。</p>
          <div className="update-links">
            <a className="link" href={PROJECT_URL+'/issues/new?template=listing.yml'} target="_blank" rel="noreferrer">
              <CircleCheck size={15}/>登记或更改偏好</a>
            <a className="link" href="./updates.json"><FileJson size={15}/>更新清单</a>
          </div>
        </section>
      </aside>
    </div>
  </main>
}
