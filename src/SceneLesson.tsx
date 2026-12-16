import { useRef, useState } from 'react'
import { ArrowUpRight, Coffee, Crosshair, ScanText } from 'lucide-react'
import { SceneDialog, SceneZones, scenePosition, type SceneSelection } from './SceneText.tsx'
import type { Page } from './model.ts'
import { PUBLIC_URL } from './sources.ts'
import { CopyButton } from './ui.tsx'
import './sceneLesson.css'

// A small typographic example, using the reader's exact hit areas and modal.
// No images or creator files are required to try the two regions.
const example:Page={
  src:'ch01/004.webp',
  sceneText:[
    {id:'store',kind:'sign',rect:[.12,.06,.76,.2],text:'海风茶室'},
    {id:'prices',kind:'menu',rect:[.48,.49,.46,.38],text:'柚子茶 18 元\n热牛奶 12 元'},
  ],
  translations:{en:{sceneText:{store:'Sea Breeze Tea Room',prices:'Yuzu tea  ¥18\nHot milk  ¥12'}}},
}
const prompt='请读 '+PUBLIC_URL+'kit/SCENE_TEXT_PROMPT.txt 。创作中只在本地保留已有招牌、菜单等文字和大致位置。等我指定定稿和目标语言后，用原图做点按翻译并核对。保留专名、价格、单位和换行，看不清的地方单列给我。不要重画或发布。'

export function SceneLesson() {
  const [selection,open]=useState<SceneSelection>()
  const [manual,show]=useState(false)
  const stage=useRef<HTMLDivElement>(null)
  return <><section id="scene-text" className="guided-example" aria-labelledby="scene-heading">
    <div className="guided-intro">
      <div ref={stage} className="tea-shop" role="group" aria-label="画内文字点按示例">
        <div className="shop-awning" aria-hidden="true"/>
        <div className="shop-window" aria-hidden="true"><Coffee strokeWidth={1.3}/></div>
        {example.sceneText!.map(r=><div key={r.id} aria-hidden="true" className={'shop-'+r.id}
          style={scenePosition(r.rect)}>{r.text}</div>)}
        <SceneZones regions={example.sceneText!} style={{inset:0}} open={id=>open({page:example,id,surface:stage.current})}/>
      </div>
      <div>
        <span className="guided-kicker"><ScanText size={15}/> 画内文字翻译</span>
        <h3 id="scene-heading">点一下招牌或菜单</h3>
        <p>试试「海风茶室」和价目表。你的 AI 可以在成稿上标出文字位置，配上多语言译文。一张带字合成图就够用。</p>
        <div className="guide-buttons">
          <CopyButton label="复制画内文字提示词" text={prompt} className="ink-button" onFail={()=>show(true)}/>
          <a className="link" href="./kit/SCENE_TEXT_PROMPT.txt" target="_blank" rel="noreferrer">AI 教程<ArrowUpRight size={15}/></a>
        </div>
        {manual&&<textarea aria-label="画内文字提示词" autoFocus readOnly value={prompt} onFocus={e=>e.currentTarget.select()}/>}
      </div>
    </div>
    <div className="guide-buttons">
      <a className="link" href="?sample=wind&ch=1&page=2&images=0">点信封看英日译文</a>
      <a className="link" href="?sample=fog&ch=1&page=3&lang=en&images=0">点船票对照广播</a>
      <a className="link" href="?view=coordinates"><Crosshair size={15}/>校正已有选区</a>
    </div>
  </section>
    {selection&&<SceneDialog selection={selection} original="zh-Hans" language="en" close={()=>open(undefined)}/>}
  </>
}
