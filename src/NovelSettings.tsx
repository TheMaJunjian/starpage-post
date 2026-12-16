import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ChevronDown, ImagePlus, Minus, Plus, RotateCcw, Sparkles, Trash2 } from 'lucide-react'
import { IconButton } from './ui.tsx'
import { appearance, fonts, papers, spacing, type Prefs } from './novelAppearance.ts'
import type { useLocalPaper } from './localPaper.ts'

type LocalPaper=ReturnType<typeof useLocalPaper>
type Props={prefs:Prefs;dark:boolean;photo:LocalPaper;change:(patch:Partial<Prefs>)=>void;unsaved:boolean}

export function useReducedMotion() {
  const [reduce,setReduce]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(()=>{
    const query=matchMedia('(prefers-reduced-motion: reduce)')
    const update=()=>setReduce(query.matches)
    update()
    query.addEventListener('change',update)
    return ()=>query.removeEventListener('change',update)
  },[])
  return reduce
}

export function PaperPhoto({prefs,url}:{prefs:Prefs;url:string}) {
  return <img className="story-photo" alt="" aria-hidden="true" src={url} style={{
    opacity:prefs.opacity/100,filter:'brightness('+prefs.brightness+'%) blur('+prefs.blur+'px)',
    '--bleed':prefs.blur*2+'px',
  } as CSSProperties}/>
}

export function Meteors() {
  return <div className="story-meteors" aria-hidden="true">
    <span><i/><i/><i/></span><span><i/><i/><i/></span>
  </div>
}

function Range({label,min,max,step=1,value,unit,change}:{
  label:string;min:number;max:number;step?:number;value:number;unit:string;change:(v:number)=>void
}) {
  return <label className="story-range"><span>{label}</span>
    <input type="range" min={min} max={max} step={step} value={value} aria-label={label}
      aria-valuetext={value+unit} onChange={e=>change(e.currentTarget.valueAsNumber)}/>
    <output>{value}{unit}</output>
  </label>
}

export function Settings({prefs,dark,photo,change,unsaved,reduce}:Props & {reduce:boolean}) {
  const picker=useRef<HTMLInputElement>(null)
  const custom=prefs.photo && photo.url
  return <div className="novel-settings">
    <aside className="story-preview" aria-hidden="true">
      {custom && <PaperPhoto prefs={prefs} url={custom}/>}
      <span>星光落在书页上。</span>
    </aside>
    <div><strong>字号</strong>
      <div className="font-control">
        <IconButton label="减小字号" disabled={prefs.size<=14} onClick={()=>change({size:prefs.size-1})}><Minus/></IconButton>
        <output>{prefs.size} px</output>
        <IconButton label="增大字号" disabled={prefs.size>=32} onClick={()=>change({size:prefs.size+1})}><Plus/></IconButton>
      </div>
    </div>
    <div><strong>字体</strong><div className="segments">{(Object.keys(fonts) as (keyof typeof fonts)[]).map(font=>
      <button key={font} style={{fontFamily:font==='serif'?'var(--story-serif)':'var(--sans)'}} aria-pressed={prefs.font===font}
        className={prefs.font===font?'active':''} onClick={()=>change({font})}>{fonts[font]}</button>)}</div></div>
    <div><strong>行距</strong><div className="segments">{spacing.map((s,i)=>
      <button key={s} aria-pressed={prefs.spacing===s} className={s===prefs.spacing?'active':''}
        onClick={()=>change({spacing:s})}>{['紧凑','标准','宽松'][i]}</button>)}</div></div>
    <div className="story-width"><strong>行宽</strong><div className="segments">{[false,true].map(wide=>
      <button key={String(wide)} className={wide===prefs.wide?'active':''} aria-pressed={wide===prefs.wide}
        onClick={()=>change({wide})}>{wide?'宽版':'标准'}</button>)}</div></div>
    <details className="story-advanced">
      <summary>字距、段距与页边距<ChevronDown size={17}/></summary>
      <Range label="字距" min={0} max={6} value={prefs.tracking} unit=" px" change={tracking=>change({tracking})}/>
      <Range label="段距" min={0} max={200} step={10} value={prefs.paragraph} unit="%" change={paragraph=>change({paragraph})}/>
      <div><strong>页边距</strong><div className="segments">{['较窄','适中','较宽'].map((label,margin)=>
        <button key={label} className={margin===prefs.margin?'active':''} aria-pressed={margin===prefs.margin}
          onClick={()=>change({margin})}>{label}</button>)}</div></div>
    </details>
    <div><strong>纸张</strong><div className="story-swatches">{(Object.keys(papers) as (keyof typeof papers)[]).map(paper=>
      <button key={paper} data-swatch={paper} aria-pressed={prefs.paper===paper}
        onClick={()=>change({paper})}>{papers[paper]}</button>)}</div></div>
    <section className="story-upload">
      <input hidden type="file" ref={picker} aria-label="本机背景图" accept="image/jpeg,image/png,image/webp"
        onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if (file) void photo.change(file)}}/>
      <header>
        {photo.url && <button className="photo-choice" aria-pressed={!!custom} onClick={()=>change({photo:!prefs.photo})} disabled={photo.busy}>
          <img alt="" src={photo.url}/>{custom?'停用图片':'启用图片'}
        </button>}
        <button className="link" onClick={()=>picker.current?.click()} disabled={photo.busy}>
          <ImagePlus size={17}/>{photo.busy?'处理中…':photo.url?'更换图片':'选择本机背景图'}
        </button>
        {photo.url && <IconButton label="移除本机图片" disabled={photo.busy} onClick={()=>void photo.change()}><Trash2/></IconButton>}
      </header>
      {custom && <>
        <Range label="亮度" min={40} max={140} value={prefs.brightness} unit="%" change={brightness=>change({brightness})}/>
        <Range label="不透明度" min={5} max={100} value={prefs.opacity} unit="%" change={opacity=>change({opacity})}/>
        <Range label="模糊" min={0} max={16} value={prefs.blur} unit=" px" change={blur=>change({blur})}/>
      </>}
      <p className="hint">{photo.url?'纸张决定底色。图片只保留在此浏览器，正文区域会自动淡化。':'JPG、PNG 或 WebP，最多 20 MB。仅保存在此浏览器。'}</p>
      {photo.error && <p role="alert" className="form-error">{photo.error}</p>}
      {photo.notice && <p role="status" className="hint">{photo.notice}</p>}
    </section>
    <footer className="story-options">
      <label><Sparkles size={16}/>页边流星<input type="checkbox" disabled={reduce} checked={prefs.meteors && !reduce}
        onChange={e=>change({meteors:e.currentTarget.checked})}/></label>
      <button className="link" disabled={photo.busy} onClick={()=>change(appearance(dark))}><RotateCcw size={15}/>恢复默认</button>
    </footer>
    {unsaved && <p role="status" className="hint">浏览器未保存偏好，设置仅本次阅读可用。</p>}
    {reduce && <p className="hint">已按系统的减少动态效果设置暂停流星。</p>}
    <p className="hint">轻点正文显示或收起工具栏。<span className="story-keys">← → 切章，C 打开目录，Esc 返回。</span></p>
  </div>
}
