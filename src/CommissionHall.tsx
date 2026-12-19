import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, ChevronRight, Download, Feather, FilePlus2,
  HandHelping, MessageSquare, RefreshCw, Search, Sparkles, UsersRound } from 'lucide-react'
import { commissionPath, validIssue } from './attribution.ts'
import { catalog, download, listedByKey } from './library.ts'
import { message, sourceKey } from './model.ts'
import { PROJECT_URL, readerLink } from './sources.ts'
import { getCommission, listCommissions, listReplies, type State } from './commissionFeed.ts'
import { activity, allPosts, board, browsePrompt, detailUrl, example, galleryHall, hall, issueUrl, kinds, promptUrl, shareUrl, workUrl,
  type Commission, type ResponseItem } from './commissions.ts'
import { Compose, CopyField, Participate } from './CommissionForms.tsx'
import { GitHub, Spinner } from './ui.tsx'
import './commissions.css'

const external={target:'_blank',rel:'noreferrer'}
const how=PROJECT_URL+'/blob/main/docs/commissions.md'
const newPost=hall+'&new=1',demo=hall+'&demo=1'
const normalize=(s:string)=>s.normalize('NFKC').toLowerCase()
type Chunk<T>={items:T[];next?:number}
function usePages<T extends {number:number}|{id:number}>(load:(n:number,signal:AbortSignal)=>Promise<Chunk<T>>) {
  const [fetchPage]=useState(()=>load)
  const [chunk,store]=useState<Chunk<T>>({items:[]})
  const [request,ask]=useState({page:1})
  const [busy,wait]=useState(true)
  const [error,fail]=useState('')
  useEffect(()=>{
    const job=new AbortController()
    wait(true);fail('')
    fetchPage(request.page,job.signal).then(data=>{
      if (!job.signal.aborted) store(old=>{
        const all=request.page===1?data.items:[...old.items,...data.items]
        return {...data,items:[...new Map(all.map(row=>['number' in row?row.number:row.id,row])).values()]}
      })
    }).catch(e=>{if (!job.signal.aborted) fail(message(e))})
      .finally(()=>{if (!job.signal.aborted) wait(false)})
    return ()=>job.abort()
  },[request,fetchPage])
  const controls=<div className="co-pager">
    {busy?<span role="status"><Spinner/> 正在读取公开记录…</span>:error?<div role="alert"><p>{error}</p>
      <button className="secondary" onClick={()=>ask({...request})}>重试</button></div>:
      chunk.next&&<button className="secondary" onClick={()=>ask({page:chunk.next!})}>继续加载</button>}
  </div>
  return {...chunk,busy,error,controls,refresh:()=>ask({page:1})}
}

function Board({state}:{state:State}) {
  const [kind,choose]=useState(''),[query,search]=useState('')
  const page=usePages<Commission>((n,signal)=>listCommissions(state,n,signal))
  const filtered=page.items.filter(post=>(!kind||post.kind===kind)&&normalize([post.title,post.brief,post.creator,post.byline,'#'+post.number].join(' ')).includes(normalize(query.trim())))
  const archive=state==='closed'
  return <>
    <header className="co-heading">
      <div>
        <span className="co-kicker"><HandHelping size={16}/>作品广场 · 创作专区</span>
        <h1>委托大厅</h1>
        <p>这里展示与作品广场同步的创作委托。<a className="link" href={galleryHall} {...external}>浏览全部委托，包括工具和游戏<ArrowUpRight size={14}/></a></p>
      </div>
      <a className="primary" href={newPost}><FilePlus2 size={18}/>发起委托</a>
    </header>
    <div className="co-grid">
      <section className="co-feed" aria-label="公开创作委托">
        <nav aria-label="委托状态" className="co-tabs">
          <a href={hall} aria-current={!archive?'page':undefined}>开放接单</a>
          <a href={hall+'&closed=1'} aria-current={archive?'page':undefined}>已关闭</a>
          <button className="link" disabled={page.busy} onClick={page.refresh}><RefreshCw size={15}/>刷新</button>
        </nav>
        <div className="co-filters">
          <label><Search size={17}/><input type="search" aria-label="搜索已加载的委托" placeholder="搜标题、内容、发起人或编号"
            value={query} maxLength={100} onChange={e=>search(e.target.value)}/></label>
          <select aria-label="筛选委托类型" value={kind} onChange={e=>choose(e.target.value)}>
            <option value="">全部类型</option>{kinds.map(k=><option key={k}>{k}</option>)}
          </select>
        </div>
        {!!page.items.length&&<p className="co-meta" role="status">已加载 {page.items.length} 项{(kind||query)&&'，匹配 '+filtered.length+' 项'} · 只筛选已加载的委托</p>}
        {filtered.map(post=><a key={post.number} href={commissionPath(post.number)} className="co-post">
          <div><div className="co-meta"><b>{post.kind}</b><span>#{post.number}</span><span>{post.creator}</span><time>{post.date}</time></div>
            <h2><bdi>{post.title}</bdi></h2>
            <p dir="auto">{post.brief}</p>
            <div className="co-meta"><MessageSquare size={14}/>{post.comments} 条评论
              {post.locked&&<strong>已锁定</strong>}
              {catalog.some(w=>w.commission===post.number)&&<span>有作品关联</span>}
            </div>
          </div>
          <ChevronRight size={19}/>
        </a>)}
        {!page.busy&&!page.error&&!filtered.length&&<div className="co-empty">
          <Feather size={29}/>
          <h2>{page.items.length?'没找到相符的委托':page.next?'这批公开记录里没有委托':archive?'暂时没有已关闭的委托':'还没有开放的委托'}</h2>
          {page.items.length?<button className="link" onClick={()=>{choose('');search('')}}>清除筛选</button>:
            !page.next&&!archive&&<><p>从一个小任务开始，比如给一段对白配音。</p>
              <a className="link" href={newPost}>写下第一份委托<ArrowRight size={15}/></a></>}
        </div>}
        {page.controls}
        <div className="co-links">
          <a className="link" href={allPosts} {...external}><GitHub size={15}/>在 GitHub 浏览原帖</a>
          {!!filtered.length&&<button className="link" onClick={()=>download(JSON.stringify({...board,untrusted:true,
            scope:'loaded-selection',items:filtered.map(p=>({...p,url:shareUrl(p.number),post:issueUrl(p.number)}))},null,2),'starpage-commissions.json')}>
            <Download size={15}/>导出当前结果 JSON</button>}
        </div>
      </section>
      <aside className="co-aside">
        <section className="co-paper">
          <h2><Sparkles size={18}/>让 AI 帮我挑</h2>
          <p>告诉 AI 你的兴趣和能投入的时间，让它从公开委托里挑几项，先估工作量。</p>
          <CopyField label="挑选指令" text={browsePrompt}/>
        </section>
        <a className="co-lesson" href={demo}>
          <img loading="lazy" src="./samples/ferry/pier.webp" alt=""/>
          <span><small>流程演示</small><strong>给《明早的船》配音</strong></span>
          <ChevronRight size={18}/>
        </a>
        <section className="co-tip">
          <h2>如何参与</h2>
          <ol><li>在 GitHub 公开发帖或回复接单。</li><li>自愿无偿，用自己的设备与账号制作，无需转让算力或密钥。</li><li>确认成稿，上传到自己的公开仓库，在原帖交付阅读链接。</li></ol>
          <a className="link" href={how} {...external}>详细说明<ArrowUpRight size={14}/></a>
        </section>
      </aside>
    </div>
  </>
}

function Replies({post}:{post:Commission}) {
  const page=usePages<ResponseItem>((n,signal)=>post.comments?listReplies(post.number,n,signal):Promise.resolve({items:[]}))
  const {joined,sent}=activity(page.items)
  return <section className="co-paper">
    <h2><UsersRound size={18}/>接单与交付</h2>
    <p>仅显示格式正确的公开回复。交付链接由回复人提供，未核实版权与采纳情况。</p>
    {(page.next||page.error||page.busy)?<small>回复尚未全部读取，接单状态可能有变化。</small>:
      <p>正在接单　{joined.length?joined.map(r=>r.login).join('、'):'暂无'}</p>}
    {sent.map(r=>{
      if (r.action!=='deliver') return null
      const source=r.source
      const listed=source&&listedByKey.get(sourceKey(source))
      return <div key={r.id} className="co-work">
        <a href={issueUrl(post.number)+'#issuecomment-'+r.id} {...external}>{r.login} 的交付回复<ArrowUpRight size={13}/></a>
        {source?<><a className="link" href={workUrl(source)} {...external}><BookOpen size={15}/>{listed?'阅读《'+listed.title+'》':'打开作品'}</a>
          <small>{source.repo}{source.path&&'/'+source.path} · {listed?'书城已收录':'未匹配书目'}</small></>:
          <><a className="link" href={r.url} target="_blank" rel="ugc noreferrer">站外成果 · <bdi>{new URL(r.url).hostname}</bdi><ArrowUpRight size={13}/></a>
            <small><bdi>{r.url}</bdi> · 打开前请核对来源</small></>}
      </div>
    })}
    {!page.busy&&!page.error&&!sent.length&&<small>已读取的回复里暂无交付链接。</small>}
    {page.controls}
  </section>
}

function Thread({number}:{number:number}) {
  const [post,set]=useState<Commission>()
  const [error,fail]=useState('')
  const [reload,retry]=useState(0)
  useEffect(()=>{
    const job=new AbortController()
    getCommission(number,job.signal).then(item=>{if (!job.signal.aborted) set(item)})
      .catch(e=>{if (!job.signal.aborted) fail(message(e))})
    return ()=>job.abort()
  },[number,reload])
  const works=catalog.filter(w=>w.commission===number)
  const refresh=()=>{set(undefined);fail('');retry(n=>n+1)}
  return <div className="co-grid">
    <div className="co-stack">
      <section className="co-paper">
        <div className="co-meta"><b>委托 #{number}</b>
          {post&&<><span>{post.locked?'已锁定':post.state==='open'?'开放接单':'已关闭'} · {post.kind}</span></>}
          <button className="link" disabled={!post&&!error} onClick={refresh}><RefreshCw size={14}/>刷新</button>
        </div>
        {post?<><h1><bdi>{post.title}</bdi></h1>
          <p>{post.creator} 发起 · {post.date} · {post.comments} 条评论</p>
          <div className="co-brief" dir="auto">{post.brief}</div>
          <p>素材范围　{post.material}</p>
          <p>署名意愿　<bdi>{post.byline}</bdi></p>
          <CopyField label="委托链接" text={shareUrl(post.number)}/>
        </>:error?<p role="alert">{error}</p>:<p role="status"><Spinner/> 正在核对委托…</p>}
        <div className="co-links"><a className="link" href={issueUrl(number)} {...external}>查看 GitHub 原帖<ArrowUpRight size={15}/></a>
          <a className="link" href={detailUrl(number)} {...external}>在作品广场查看<ArrowUpRight size={15}/></a></div>
      </section>
      {post&&<Replies post={post}/>}
      {!!works.length&&<section className="co-paper">
        <h2>关联书目</h2>
        <p>清单中注明此委托的作品。由作品方声明，不代表已交付或采纳。</p>
        {works.map(work=><a key={work.key} className="co-work" href={readerLink(work.source,undefined,location.href)}><strong>{work.title}</strong>{work.author}<ChevronRight size={15}/></a>)}
      </section>}
      {post&&<p className="co-meta">发起人可在原帖说明采纳情况，结束征集时关闭原帖。</p>}
    </div>
    {post&&<Participate post={post}/>}
  </div>
}

function Lesson() {
  return <div className="co-grid">
    <section className="co-paper co-demo">
      <span className="co-kicker">流程演示 · 虚构委托</span>
      <h1>{example.title}</h1>
      <p>下面借用官方教学样例说明过程，不接受接单，也没有发布真实委托。</p>
      <h2>01　委托人提出需求</h2>
      <div className="co-brief">{example.brief}</div>
      <h2>02　接单人自行完成</h2>
      <p>先取得对白、画面和声音的使用许可，再用自己的设备制作。接单人之间互不排斥。</p>
      <h2>03　确认成稿，公开交付</h2>
      <p>将获准公开的文件放到接单人自己的仓库，保留主署名。清单写明分工和原帖编号，上架后将链接回复到原帖。</p>
      <pre>{JSON.stringify({author:'示例创作者',commission:123,credits:[
        {role:'委托人',name:'示例笔名'},{role:'故事构想',name:'示例编剧'},{role:'配音',name:'Qwen3-TTS',kind:'ai'},
      ]},null,2)}</pre>
      <small>编号和人名仅示意，实际请替换或省略。</small>
    </section>
    <aside className="co-aside">
      <section className="co-paper">
        <img className="co-wide" src="./samples/ferry/pier.webp" alt="黄昏的码头"/>
        <h2>试听实际成果</h2>
        <p>进入《明早的船》，点「播放配音」试听。打开目录可查看本作的创作分工。</p>
        <a className="ink-button" href="?sample=ferry&ch=1&page=1&focus=linked&cue=boat"><BookOpen size={16}/>打开配音样例</a>
      </section>
      <a className="primary" href={newPost}>发起我的委托<ArrowRight size={16}/></a>
    </aside>
  </div>
}

export default function CommissionHall() {
  const params=new URLSearchParams(location.search)
  const id=params.get('issue')
  const inner=id!==null||params.has('new')||params.has('demo')
  return <main className="shell co-hall">
    {inner&&<a className="link co-back" href={hall}><ArrowLeft size={16}/>委托大厅</a>}
    {id!==null?/^[1-9]\d{0,8}$/.test(id)&&validIssue(Number(id))?<Thread number={Number(id)}/>:<p role="alert">委托编号无效。</p>:
      params.has('new')?<Compose/>:params.has('demo')?<Lesson/>:<Board state={params.get('closed')==='1'?'closed':'open'}/>}
    <footer>
      <span>委托与回复共用作品广场的 GitHub 原帖。发帖和评论需登录 GitHub，请勿提交隐私信息。</span>
      <a className="link" href={promptUrl} {...external}>给 AI 的委托指引<ArrowUpRight size={14}/></a>
    </footer>
  </main>
}
