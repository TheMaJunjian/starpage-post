import type { ReactNode } from 'react'
import { ArrowUpRight, ClipboardCheck, Download, Play } from 'lucide-react'
import { AiGuide } from './AiGuide.tsx'
import { PROJECT_URL } from './sources.ts'

export function VideoGuide({children,check}:{children:ReactNode;check:()=>void}){
  return <div id="video">
    <section className="cinema-channel">
      <div><span>星页放映室</span><h1>发布动画与短剧</h1>
        <p>一部作品只需一种形式。一集视频就能独立发布，横竖屏都能看。已有封面或字幕再附上。</p>
        <div><a className="ink-button" href="?sample=beacon"><Play size={17}/>试看《灯塔来信》</a>
          <a className="link" href="./kit/video-template.zip" download><Download size={16}/>视频样例包</a></div>
      </div><img src="./samples/beacon/poster.webp" alt=""/>
    </section>
    <AiGuide format="video"/>
    <article className="guide-step">
      <div className="step-num">01</div>
      <div><h2>一份清单，按集点播</h2>
        <p>成片交给 AI，选择「发布并上架」。用 <code>video.json</code> 列出已有 MP4、WebM 或公开 HTTPS 文件直链。字幕使用作品目录中的 WebVTT。读者按下播放后才加载视频和选中的字幕。</p>
        <p>想上架书城，还需填写署名、简介和题材。视频放在作者仓库时每个文件最多 100 MiB。外站需要允许跨域播放，检查器不会请求外站。请实际试播。</p>
        <div className="guide-buttons">
          <a className="link" href="./samples/beacon/video.json" target="_blank" rel="noreferrer">清单示例<ArrowUpRight size={16}/></a>
          <a className="link" href="./kit/VIDEO_PROMPT.txt" target="_blank" rel="noreferrer">给 AI 的视频教程<ArrowUpRight size={16}/></a>
          <button className="link" onClick={check}><ClipboardCheck size={16}/>发布前检查</button>
          <a className="link" href="./kit/check-video.mjs" download><Download size={16}/>离线检查器</a>
        </div>
      </div>
    </article>
    <article className="guide-step">
      <div className="step-num">02</div>
      <div><h2>漫画只想动一格？</h2>
        <p>保留原来的 <code>comic.json</code>，在对应页添加 <code>clips</code>。可关联已有画格和台词，播完或关闭就回到原位。无需另建作品或重新上架。</p>
        <p>只用现成且获准公开的片段。设置起止时间后，源文件仍可完整下载。</p>
        <div className="guide-buttons">
          <a className="link" href="?sample=tide&ch=1&page=1&focus=panels&cue=dawn"><Play size={16}/>试播第二格</a>
          <a className="link" href="./kit/clip-template.zip" download><Download size={16}/>漫画片段样例包</a>
          <a className="link" href={PROJECT_URL+'/blob/main/docs/video.md'} target="_blank" rel="noreferrer">格式说明<ArrowUpRight size={16}/></a>
        </div>
      </div>
    </article>
    <article className="guide-step"><div className="step-num">03</div>
      <div><h2>生成观看链接，检查能否上架</h2>{children}</div>
    </article>
  </div>
}
