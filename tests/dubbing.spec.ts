import {test,expect,type Page} from '@playwright/test'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {unzipSync} from 'fflate'
import {liteAsset} from './liteAsset.ts'

const entry='./?sample=ferry&ch=1&page=1&focus=linked&cue=boat'
const novel='./?sample=wind-text&ch=1'
const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const current=(p:Page)=>p.locator('.dub-strip audio')
const src=(p:Page)=>current(p).evaluate((el:HTMLAudioElement)=>el.currentSrc)
const waitForVoice=(p:Page,word:string)=>expect.poll(()=>src(p)).toContain(word)
async function open(p:Page){
  await button(p,'阅读工具').click()
  await p.getByRole('button',{name:/^批注与配音/}).click()
  await expect(p.getByLabel('私人批注',{exact:true})).toBeVisible()
}
async function narrow(p:Page){
  const spills=await p.locator('.dub-row:visible, .studio:visible, .studio select:visible, .studio textarea:visible').evaluateAll(els=>
    els.filter(el=>el.getBoundingClientRect().right>innerWidth+1||el.getBoundingClientRect().left<0||el.scrollWidth>el.clientWidth+2).map(el=>el.tagName))
  expect(spills).toEqual([])
}
async function select(p:Page){
  await p.locator('.novel-prose p').nth(2).evaluate(el=>{
    const n=el.firstChild!
    getSelection()!.setBaseAndExtent(n,0,n,7)
  })
  await button(p,'批注选文 · 试配与分享').click()
}
async function addAudio(p:Page){
  await p.getByLabel('选择配音文件').setInputFiles(resolve('public/samples/ferry/audio/why.wav'))
  await p.getByRole('button',{name:/^仍?保存配音$/}).click()
  await expect(p.getByText('已保存个人配音。')).toBeVisible()
  const available=await p.getByText(/当前浏览器无法试听/).count()===0
  if(await p.evaluate(()=>typeof AudioContext!=='undefined'))expect(available).toBe(true)
  return available
}
async function exportBundle(p:Page,kind:string){
  await button(p,'全选').click()
  const downloaded=p.waitForEvent('download')
  await button(p,'导出'+kind+'包 · 1').click()
  return readFileSync(await (await downloaded).path())
}
async function clipboard(p:Page){
  await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{
    writeText:(v:string)=>{document.documentElement.dataset.copied=v;return Promise.resolve()},
  }}))
}
async function shared(p:Page){
  await button(p,'复制此处链接').click()
  return new URL((await p.locator('html').getAttribute('data-copied'))!)
}

test('official Qwen performance waits for a click and synchronizes all nine takes, panels, and the scene change',async({page:p})=>{
  test.setTimeout(70000)
  const requests:string[]=[]
  p.on('request',r=>{if(/\.wav($|\?)/.test(r.url()))requests.push(r.url())})
  await p.setViewportSize({width:390,height:844})
  await p.goto(entry)
  await expect(p.locator('.speech-words')).toHaveText('末班船离岸了。')
  await expect(p.locator('.dub-strip')).toContainText('千问')
  expect(requests).toEqual([])
  await p.evaluate(()=>{
    document.addEventListener('playing',e=>{
      if(!(e.target instanceof HTMLAudioElement))return
      const host=document.body.dataset
      const q=new URL(location.href).searchParams
      const image=document.querySelector<HTMLImageElement>('.guided-page')
      const words=document.querySelector('.speech-words')
      host.cues=(host.cues||'')+[q.get('ch'),q.get('cue'),e.target.currentSrc.split('/').pop()?.split('.')[0],
        image?.complete&&image.naturalWidth&&words?.textContent?'ready':'missing'].join('/')+' '
    },true)
  })
  await button(p,'播放配音').click()
  await expect(button(p,'再听一遍')).toBeVisible({timeout:55000})
  const actual=await p.locator('body').getAttribute('data-cues')
  expect(actual?.trim().split(' ')).toEqual(['boat','why','changed','when','together','breeze','sure','no','goodbye']
    .map((key,i)=>(i<5?'1':'2')+'/'+key+'/'+key+'/ready'))
  await expect(p.locator('.speech-words')).toHaveText('我还背了段告别词。')
  await button(p,'再听一遍').click()
  await waitForVoice(p,'boat.wav')
  await expect(p.locator('.guided-summary')).toContainText('第 1 格')
  await button(p,'停止配音').click()
  await expect(current(p)).not.toHaveAttribute('src',/.+/)
})

test('slow pictures hold their matching voice, pause preserves it and manual navigation cancels it',async({page:p})=>{
  let release!:()=>void
  const gate=new Promise<void>(ok=>{release=ok})
  await p.route('**'+liteAsset('ferry','pier.webp').slice(1),async r=>{await gate;await r.continue()})
  await p.goto(entry,{waitUntil:'domcontentloaded'})
  await button(p,'播放配音').click()
  await expect(button(p,'取消加载')).toBeVisible()
  expect(await src(p)).toBe('')
  release()
  await button(p,'暂停配音').click()
  const time=await current(p).evaluate((a:HTMLAudioElement)=>a.currentTime)
  await p.waitForTimeout(500)
  expect(await current(p).evaluate((a:HTMLAudioElement)=>a.currentTime)).toBeCloseTo(time,1)
  await button(p,'继续配音').click()
  await expect(button(p,'暂停配音')).toBeVisible()
  await button(p,'下一句').click()
  await expect(button(p,'播放配音')).toBeVisible()
  await expect(current(p)).not.toHaveAttribute('src',/.+/)
  await expect(p.locator('.speech-words')).toHaveText('你怎么没上船？')
  await button(p,'单独播放当前片段').click()
  await waitForVoice(p,'why.wav')
  await expect(button(p,'播放配音')).toBeVisible()
  await expect(p).toHaveURL(/cue=why/)
})

test('personal line and panel notes are private, precisely linkable, and keep their scope',async({page:p})=>{
  await p.setViewportSize({width:320,height:640})
  await clipboard(p)
  await p.goto(entry)
  await open(p)
  await expect(p.locator('.studio-quote')).toHaveText('末班船离岸了。')
  await expect(p.locator('dialog')).not.toContainText('你怎么没上船')
  await narrow(p)
  await button(p,'蔷薇标记').click()
  await p.getByLabel('私人批注').fill('这是本地的私人评论')
  await button(p,'保存批注').click()
  await expect(p.getByText('已保存私人批注。')).toBeVisible()
  await button(p,'收藏这里').click()
  const sentence=await shared(p)
  expect(sentence.searchParams.get('cue')).toBe('boat')
  expect(sentence.searchParams.get('focus')).toBe('linked')
  expect(decodeURIComponent(sentence.href)).not.toMatch(/私人|末班船|note/)
  await p.getByLabel('批注位置').selectOption('1')
  await expect(p.getByLabel('私人批注')).toHaveValue('')
  const frame=await shared(p)
  expect(frame.searchParams.get('cue')).toBe('dusk')
  expect(frame.searchParams.get('focus')).toBe('panels')
  await button(p,'薄荷标记').click()
  await button(p,'保存批注').click()
  await expect(p.getByText('已保存私人批注。')).toBeVisible()
  await p.goto(frame.href)
  await expect(p.locator('.guided-panel[aria-current]')).toHaveText('第 1 格')
  await open(p)
  await expect(button(p,'薄荷标记')).toHaveAttribute('aria-pressed','true')
  await button(p,'本书记录').click()
  await expect(p.locator('.studio-entry')).toHaveCount(2)
  await p.locator('.studio-entry').filter({hasText:'私人评论'}).click()
  await expect(p).toHaveURL(/cue=boat/)
  await expect(p.locator('.speech-words')).toHaveText('末班船离岸了。')
  expect(await p.evaluate(()=>JSON.stringify(localStorage))).not.toContain('私人评论')
})

test('two readers can exchange just personal takes, preview conflicts, and compare with originals',async({page:p,browser})=>{
  await p.setViewportSize({width:320,height:640})
  await p.goto(entry)
  await button(p,'试配').click()
  await p.getByLabel('私人批注').fill('不能随配音导出的笔记')
  await button(p,'保存批注').click()
  await expect(p.getByText('已保存私人批注。')).toBeVisible()
  const playable=await addAudio(p)
  await button(p,'导入导出').click()
  const buffer=await exportBundle(p,'配音')
  expect(buffer.toString()).not.toMatch(/笔记|末班船|why\.wav|我的试配/)
  await button(p,'批注包').click()
  const journal=await exportBundle(p,'批注')
  expect(journal.toString()).toContain('不能随配音导出的笔记')
  expect(journal.toString()).not.toMatch(/voice|data/)
  await button(p,'关闭').click()
  await narrow(p)
  await button(p,'播放配音').click()
  if(playable){
    await waitForVoice(p,'blob:')
    await button(p,'停止配音').click()
  }else await expect(p.locator('.dub-error')).toContainText('本机音频未能播放')
  await button(p,'优先使用个人配音').click()
  await button(p,'播放配音').click()
  await waitForVoice(p,'boat.wav')
  await button(p,'停止配音').click()
  const remote=await browser.newPage({viewport:{width:375,height:720}})
  try{
    await remote.goto(p.url())
    await expect(button(remote,'优先使用个人配音')).toHaveCount(0)
    await button(remote,'试配').click()
    await button(remote,'导入导出').click()
    const give=async(name:string,bytes:Buffer)=>remote.getByLabel('选择'+name+'包').setInputFiles({name:'clip.json',mimeType:'application/json',buffer:bytes})
    await give('配音',buffer)
    await expect(remote.locator('.studio-preview')).toContainText('已有 0 处')
    await button(remote,'确认导入 1 处').click()
    await expect(remote.getByText(/已导入 1 处/)).toBeVisible()
    await give('配音',buffer)
    await expect(button(remote,'确认导入 0 处')).toBeDisabled()
    await remote.getByLabel(/替换本机/).check()
    await expect(button(remote,'确认导入 1 处')).toBeEnabled()
    await button(remote,'取消导入').click()
    await button(remote,'当前位置').click()
    await expect(remote.getByLabel('私人批注')).toHaveValue('')
    await expect(remote.getByText('导入的配音')).toBeVisible()
    await button(remote,'导入导出').click()
    await button(remote,'批注包').click()
    await give('批注',journal)
    await button(remote,'确认导入 1 处').click()
    await expect(remote.getByText(/已导入 1 处/)).toBeVisible()
    await remote.reload()
    await button(remote,'播放配音').click()
    if(playable)await waitForVoice(remote,'blob:')
    else await expect(remote.locator('.dub-error')).toContainText('本机音频未能播放')
    await button(remote,'试配').click()
    await expect(remote.getByLabel('私人批注')).toHaveValue('不能随配音导出的笔记')
    await button(remote,'删除配音').click()
    await button(remote,'确认删除配音').click()
    await expect(remote.getByText('个人配音已移除。')).toBeVisible()
    await button(remote,'关闭').click()
    await expect(button(remote,'优先使用个人配音')).toHaveCount(0)
  }finally{await remote.close()}
})

test('novel highlights and sharing survive reload, keep paragraph and sentence separate and follow a personal take',async({page:p})=>{
  await p.setViewportSize({width:360,height:740})
  await clipboard(p)
  await p.goto(novel)
  await select(p)
  await expect(p.locator('.studio-quote')).toHaveText('那是爸爸的船。')
  await expect(p.getByLabel('批注位置').locator('option')).toHaveCount(3)
  await button(p,'薄荷标记').click()
  await p.getByLabel('私人批注').fill('批注仅本人可见')
  await button(p,'保存批注').click()
  await expect(p.getByText('已保存私人批注。')).toBeVisible()
  const playable=await addAudio(p)
  const sentence=await shared(p)
  expect(decodeURIComponent(sentence.href)).not.toMatch(/爸爸|批注/)
  expect(sentence.searchParams.get('sel')).toMatch(/^0\.7\.\d+$/)
  expect(sentence.searchParams.get('p')).toBe('3')
  await narrow(p)
  await p.getByLabel('批注位置').selectOption('0')
  await expect(p.locator('.studio-quote')).toContainText('西红柿')
  const paragraph=await shared(p)
  expect(paragraph.searchParams.has('sel')).toBe(false)
  await expect(p.getByLabel('私人批注')).toHaveValue('')
  await button(p,'关闭').click()
  await p.goto(sentence.href)
  await expect(p.locator('mark[data-current=link]')).toHaveText('那是爸爸的船。')
  await p.waitForTimeout(450)
  expect(new URL(p.url()).searchParams.get('sel')).toBe(sentence.searchParams.get('sel'))
  await button(p,'播放配音').click()
  if(playable){
    await waitForVoice(p,'blob:')
    await expect(p.locator('mark[data-current=voice]')).toHaveText('那是爸爸的船。')
    await button(p,'停止配音').click()
  }else await expect(p.locator('.dub-error')).toContainText('本机音频未能播放')
  await p.locator('mark').first().click()
  await expect(p.getByLabel('私人批注')).toHaveValue('批注仅本人可见')
  await button(p,'关闭').click()
  await p.reload()
  await expect(p.locator('mark[data-cut]')).toHaveCount(1)
  sentence.searchParams.set('sel','0.7.11')
  await p.goto(sentence.href)
  await expect(p.getByText(/选句与当前版本不符/)).toBeVisible()
  await expect(p.locator('mark[data-current=link]')).toHaveCount(0)
  await button(p,'下一章').click()
  await expect(p.locator('.dub-strip')).toHaveCount(0)
  await expect(p).not.toHaveURL(/sel=/)
})

test('microphone is requested explicitly, uses the real browser recorder and releases all tracks without uploading',async({page:p})=>{
  await p.addInitScript(()=>{
    // Supply a local tone, never ask for the real microphone on a test machine.
    const device={async getUserMedia(){
      const ctx=new AudioContext()
      const oscillator=ctx.createOscillator()
      const output=ctx.createMediaStreamDestination()
      oscillator.connect(output)
      oscillator.start()
      await ctx.resume()
      document.body.dataset.mic='on'
      const t=output.stream.getAudioTracks()[0]
      const stop=t.stop.bind(t)
      t.stop=()=>{stop();document.body.dataset.mic='off';void ctx.close()}
      return output.stream
    }}
    Object.defineProperty(navigator,'mediaDevices',{value:device})
  })
  const posts:string[]=[]
  p.on('request',r=>{if(r.method()!=='GET')posts.push(r.url())})
  await p.goto(entry)
  await button(p,'试配').click()
  expect(await p.locator('body').getAttribute('data-mic')).toBeNull()
  if(!await p.evaluate(()=>typeof MediaRecorder!=='undefined')){
    await expect(button(p,'开始录音')).toHaveCount(0)
    await expect(p.getByText(/此浏览器未提供录音功能/)).toBeVisible()
    await expect(button(p,'导入音频')).toBeEnabled()
    expect(posts).toEqual([])
    return
  }
  await button(p,'开始录音').click()
  await expect(p.locator('body')).toHaveAttribute('data-mic','on')
  await p.waitForTimeout(800)
  await p.getByRole('button',{name:/停止录音/}).click()
  await expect(p.locator('body')).toHaveAttribute('data-mic','off')
  await button(p,'保存配音').click()
  await expect(p.getByText('已保存个人配音。')).toBeVisible()
  await button(p,'关闭').click()
  await button(p,'单独播放当前片段').click()
  await waitForVoice(p,'blob:')
  await expect(button(p,'播放配音')).toBeVisible()
  await button(p,'试配').click()
  await button(p,'开始录音').click()
  await expect(p.locator('body')).toHaveAttribute('data-mic','on')
  p.once('dialog',dlg=>dlg.accept())
  await button(p,'关闭').click()
  await expect(p.locator('body')).toHaveAttribute('data-mic','off')
  expect(posts).toEqual([])
})

test('local reader takes expire, publishing only copies opted-in author clips to the main archive',async({page:p})=>{
  await p.goto('./?view=guide')
  await button(p,'打开本地文件夹').click()
  await p.locator('input[type=file][webkitdirectory]').setInputFiles(resolve('public/samples/ferry'))
  await expect(p.locator('.guided-frame')).toBeVisible()
  await button(p,'试配').click()
  await expect(p.locator('.studio-warning')).toContainText('关闭作品后记录将丢失')
  await expect(button(p,'复制此处链接')).toHaveCount(0)
  await addAudio(p)
  await button(p,'关闭').click()
  await button(p,'阅读设置').click()
  await button(p,'导出发布包').click()
  await p.getByRole('checkbox',{name:/黄昏码头/}).check()
  const audio=p.getByRole('checkbox',{name:/作者配音/})
  await expect(audio).toBeDisabled()
  await p.getByRole('checkbox',{name:/旁读对白/}).check()
  await expect(audio).not.toBeChecked()
  await audio.check()
  await p.getByRole('radio',{name:'双画质 WebP'}).check()
  await button(p,'核对发布内容').click()
  await expect(p.getByRole('dialog')).toContainText('5 份原始配音')
  const zip=async(name:string)=>{
    const dl=p.waitForEvent('download')
    await button(p,name).click()
    return unzipSync(readFileSync(await (await dl).path()))
  }
  const main=await zip('下载 ZIP')
  const lite=await zip('下载省流包')
  expect(Object.keys(lite).filter(k=>k.startsWith('audio/'))).toHaveLength(0)
  const manifest=JSON.parse(new TextDecoder().decode(main['comic.json']))
  const audioNames=manifest.chapters[0].pages[0].audio
  expect(Object.keys(audioNames)).toHaveLength(5)
  for(const [id,file] of Object.entries(audioNames))expect(Buffer.from(main[file as string]).equals(readFileSync('public/samples/ferry/audio/'+id+'.wav'))).toBe(true)
  expect(Object.keys(main).filter(k=>k.endsWith('.wav'))).toHaveLength(5)
})

// On Windows WebKit uses the OS player, which bypasses Playwright's request
// interception. Route only the synthetic author's WAV addresses to a real
// same-origin WAV. Playback, timing, failure handling and DOM remain native.
async function fixtureAudio(p:Page,browserName:string,requested:string[]){
  if(process.platform!=='win32'||browserName!=='webkit')return
  p.on('console',e=>{
    const value=e.text()
    if(value.startsWith('fixture-wav '))requested.push(value.slice(12))
  })
  await p.addInitScript(()=>{
    const proto=HTMLMediaElement.prototype
    const original=Object.getOwnPropertyDescriptor(proto,'src')!
    Object.defineProperty(proto,'src',{...original,set(value:string){
      const address=new URL(value,location.href)
      const prefix='/author/'+new URL(location.href).searchParams.get('repo')?.slice(7)+'/main/'
      if(address.origin==='https://raw.githubusercontent.com'&&address.pathname.startsWith(prefix)&&address.pathname.endsWith('.wav')){
        const local=new URL('./samples/ferry/audio/why.wav',location.href)
        const relative=address.pathname.slice(prefix.length)
        console.debug('fixture-wav '+relative)
        local.searchParams.set('take',relative)
        original.set!.call(this,local.href)
      }else original.set!.call(this,value)
    }})
  })
}
const allow={'Access-Control-Allow-Origin':'*'}
function audioAsset(){
  return {headers:allow,contentType:'audio/wav',path:resolve('public/samples/ferry/audio/why.wav')}
}

test('a lettered comic can play through a silent step, highlight the original, and stop on a missing recording',async({page:p,browserName})=>{
  const data=JSON.parse(readFileSync('public/samples/printed/comic.json','utf8'))
  const first=data.chapters[0].pages[0]
  first.audio={intro:'voice/intro.wav',leap:'voice/leap.wav'}
  first.transcript[1].ms=1400
  const hits:string[]=[]
  await fixtureAudio(p,browserName,hits)
  await p.route('https://raw.githubusercontent.com/author/lettered/**',r=>{
    const path=new URL(r.request().url()).pathname.split('/main/')[1]
    if(path==='comic.json')return r.fulfill({headers:allow,json:data})
    if(path.endsWith('.wav')){hits.push(path);return r.fulfill(audioAsset())}
    return r.fulfill({headers:allow,path:resolve('public/samples/printed/',path),contentType:'image/webp'})
  })
  await p.goto('./?repo=author/lettered&ref=main&ch=1&page=1')
  expect(hits).toEqual([])
  await button(p,'播放配音').click()
  await expect(p).toHaveURL(/focus=transcript&cue=intro/)
  await expect(p.locator('.ink-current')).toContainText('小满在海岛上送信')
  await expect(p.locator('.speech-words')).toHaveCount(0)
  await expect(p).toHaveURL(/cue=still/)
  await expect(p.locator('.dub-strip')).toContainText('画面停留')
  expect(hits).toContain('voice/intro.wav')
  expect(hits.every(path=>path==='voice/intro.wav')).toBe(true)
  await expect(p).toHaveURL(/cue=leap/)
  await waitForVoice(p,'leap.wav')
  await expect(p.locator('.ink-current')).toContainText('黑猫扑向')
  await expect(p.locator('.dub-error')).toContainText('没有配音')
  await expect(p).toHaveURL(/cue=surprise/)
  await expect(p.locator('.ink-current')).toContainText('咦')
  await button(p,'试配').click()
  await expect(p.locator('.studio-quote')).toContainText('小满')
  await expect(p.locator('.studio-quote')).toContainText('咦')
})

test('a novel plays an author WAV by sentence and whole paragraph without reading Markdown delimiters',async({page:p,browserName})=>{
  await fixtureAudio(p,browserName,[])
  const data={version:1,title:'桥边',author:'乙',chapters:[{id:'a',src:'a.md',title:'相遇',audio:{'1.1':'one.wav','1.2':'two.wav',2:'full.wav'}}]}
  await p.route('https://raw.githubusercontent.com/author/story/**',r=>{
    if(r.request().url().endsWith('novel.json'))return r.fulfill({headers:allow,json:data})
    if(r.request().url().endsWith('.md'))return r.fulfill({headers:allow,body:'# 相遇\n\n水面**亮了**。船开了！\n\n一群白鸟飞过。\n\n天黑了。'})
    return r.fulfill(audioAsset())
  })
  await p.goto('./?repo=author/story&format=novel&ref=main&ch=1')
  await button(p,'播放配音').click()
  await waitForVoice(p,'one.wav')
  await expect(p.locator('.novel-prose p').first().locator('strong')).toHaveText('亮了')
  await expect(p.locator('mark[data-current=voice]')).toHaveText(['水面','亮了','。'])
  await waitForVoice(p,'two.wav')
  await expect(p.locator('mark[data-current=voice]')).toHaveText('船开了！')
  await waitForVoice(p,'full.wav')
  await expect(p.locator('mark[data-current=voice]')).toHaveText('一群白鸟飞过。')
  await expect(p.locator('.dub-error')).toContainText('没有配音')
  await expect(p.locator('.novel-prose')).not.toContainText('**')
})

test('a declined recording request can be cancelled without losing a draft or raising any new permission prompt',async({page:p})=>{
  await p.addInitScript(()=>{
    let total=0
    Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>{
      document.body.dataset.requests=String(++total)
      throw new DOMException('No','NotAllowedError')
    }}})
  })
  await p.goto(entry)
  await button(p,'试配').click()
  await p.getByLabel('私人批注').fill('未保存的文字')
  if(await p.evaluate(()=>typeof MediaRecorder!=='undefined')){
    await button(p,'开始录音').click()
    await expect(p.getByRole('alert')).toContainText('浏览器权限')
    await expect(p.locator('body')).toHaveAttribute('data-requests','1')
  }
  p.once('dialog',dlg=>dlg.dismiss())
  await button(p,'导入导出').click()
  await expect(p.getByLabel('私人批注')).toHaveValue('未保存的文字')
  await p.getByLabel('选择配音文件').setInputFiles({name:'bad.wav',mimeType:'audio/wav',buffer:Buffer.from('a disguised non-wave file')})
  await expect(p.getByRole('alert')).toContainText('无法识别')
  await expect(button(p,'保存配音')).toHaveCount(0)
})

test('sparse audio stops at missing sentences, even when later audio exists in the same paragraph',async({page:p,browserName})=>{
  const data={version:1,title:'海风',chapters:[{src:'one.txt',title:'海面',audio:{'1.1':'first.wav','1.3':'later.wav'}}]}
  const requested:string[]=[]
  await fixtureAudio(p,browserName,requested)
  await p.route('https://raw.githubusercontent.com/author/sparse/**',r=>{
    const path=r.request().url()
    if(path.endsWith('novel.json'))return r.fulfill({headers:allow,json:data})
    if(path.endsWith('.txt'))return r.fulfill({headers:allow,body:'海上。波浪。后文。\n'+'海面安静了。\n'.repeat(4000)})
    requested.push(path)
    return r.fulfill(audioAsset())
  })
  await p.goto('./?repo=author/sparse&format=novel&ref=main&ch=1')
  await button(p,'播放配音').click()
  await waitForVoice(p,'first.wav')
  await expect(p.locator('.dub-error')).toContainText('没有配音')
  expect(requested.some(a=>a.endsWith('first.wav'))).toBe(true)
  expect(requested.some(a=>a.endsWith('later.wav'))).toBe(false)
  await expect(p.locator('.novel-prose p')).toHaveCount(4001)
})
