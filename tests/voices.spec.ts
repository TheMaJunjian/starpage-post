import {expect,test,type Page} from '@playwright/test'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {sample} from './printed-fixture'

const ferry='./?sample=ferry&ch=1&page=1&focus=linked&cue=why'
const printed='./?repo=author/voices&ref=main&ch=1&page=1&focus=transcript&cue=first'
const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const dialog=(p:Page)=>p.getByRole('dialog',{name:'分角色朗读'})
const open=async(p:Page)=>{
  await button(p,'分角色朗读').click()
  await expect(dialog(p)).toBeVisible()
}
const listen=async(p:Page)=>{
  await button(p,'阅读工具').click()
  await p.getByRole('button',{name:/^听读与口述/}).click()
  await expect(p.locator('.nt-sentence').first()).toBeVisible()
}
type Line={name:string;lang:string;text:string;pitch:number;rate:number}
type SpeechWindow=Window&{calls:Line[];step:()=>void;setCount:(n:number)=>void;cancelCount:number}
const calls=(p:Page)=>p.evaluate(()=>(window as unknown as SpeechWindow).calls)
const next=(p:Page)=>p.evaluate(()=>(window as unknown as SpeechWindow).step())
const count=(p:Page,n:number)=>p.evaluate(n=>(window as unknown as SpeechWindow).setCount(n),n)

async function devices(p:Page,n=3){
  await p.addInitScript((initial)=>{
    const w=window as unknown as SpeechWindow
    const voice=(name:string,lang='zh-CN',localService=true)=>({name,lang,voiceURI:name,localService})
    let current:SpeechSynthesisUtterance|undefined
    let size=initial
    class Utterance {
      text:string
      pitch=1
      constructor(text:string){this.text=text}
    }
    class Device extends EventTarget {
      getVoices(){
        return [...['L1','L2','L3'].slice(0,size).map(name=>voice(name)),
          voice('Cloud','zh-CN',false),voice('E1','en-US'),voice('E2','en-GB')]
      }
      speak(line:SpeechSynthesisUtterance){
        current=line
        const {voice,lang,text,pitch,rate}=line
        w.calls.push({name:voice?.name||'default',lang,text,pitch,rate})
      }
      cancel(){w.cancelCount++;current=undefined}
    }
    const engine=new Device()
    Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:Utterance})
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:engine})
    w.calls=[];w.cancelCount=0
    w.setCount=num=>{size=num;engine.dispatchEvent(new Event('voiceschanged'))}
    w.step=()=>current?.onend?.call(current,{} as SpeechSynthesisEvent)
  },n)
}
async function loadPage(p:Page){
  await p.route('https://raw.githubusercontent.com/author/voices/**',r=>{
    const headers={'Access-Control-Allow-Origin':'*'}
    return r.request().url().endsWith('comic.json')?r.fulfill({headers,json:sample}):
      r.fulfill({headers,contentType:'image/webp',body:readFileSync('public/samples/wind/ch01/002.webp')})
  })
  await p.goto(printed)
  await expect(p.locator('.ink-current')).toContainText('在等谁')
}

test('voice controls show only revealed lines, support preview and share a choice with printed playback',async({page:p})=>{
  await p.setViewportSize({width:320,height:640})
  await devices(p)
  await loadPage(p)
  await open(p)
  await expect(dialog(p)).not.toContainText('乙')
  await expect(dialog(p)).not.toContainText('等雨停')
  await expect(dialog(p)).not.toContainText('Cloud')
  expect(await calls(p)).toEqual([])
  expect(await dialog(p).evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
  await p.getByLabel('甲的音色').selectOption({label:'L2 · zh-CN'})
  await button(p,'试听甲').click()
  expect(await calls(p)).toEqual([expect.objectContaining({name:'L2',text:'在等谁？'})])
  await button(p,'完成').click()
  expect(await p.evaluate(()=>(window as unknown as SpeechWindow).cancelCount)).toBe(1)
  await expect(p).toHaveURL(/cue=first/)
  await listen(p)
  await open(p)
  await expect(p.getByLabel('甲的音色').locator('option:checked')).toHaveText('L2 · zh-CN')
  await expect(dialog(p)).not.toContainText('乙')
  await p.keyboard.press('Escape')
  await expect(dialog(p)).toHaveCount(0)
  await p.getByLabel('语速').selectOption('1.2')
  await p.locator('.nt-sentence button').first().click()
  expect((await calls(p)).at(-1)).toMatchObject({name:'L2',rate:1.2})
  await button(p,'关闭').click()
  await p.reload()
  await button(p,'连续朗读').click()
  for(const cue of ['second','again','silent','end']){
    await next(p)
    await expect(p).toHaveURL(new RegExp('cue='+cue))
  }
  await next(p)
  expect((await calls(p)).map(c=>[c.name,c.text])).toEqual([
    ['L2','在等谁？'],['L1','等雨停。'],['L1','等雨停。'],['L3','她合上了伞。'],['L2','明天见。']])
  const saved=await p.evaluate(()=>JSON.stringify(JSON.parse(localStorage.getItem('aimanpost-v1:notebook:author%2Fvoices|main|')||'{}').voices))
  expect(saved).toBeTruthy()
  expect(saved).not.toMatch(/甲|乙|等雨停|L2|Cloud/)
  expect(p.url()).not.toMatch(/L2|voice=/)
})
test('changes in device inventory, explicit online consent, mono fallback and reset',async({page:p})=>{
  await devices(p,0)
  await p.goto(ferry)
  await listen(p)
  await open(p)
  await expect(dialog(p)).toContainText('系统默认')
  const chooser=p.getByLabel('阿宁的音色')
  await count(p,1)
  await expect(dialog(p)).toContainText('只有一种')
  await count(p,3)
  await expect(dialog(p)).toContainText('可用 3 种')
  await p.getByLabel('加入联网音色').check()
  await chooser.selectOption({label:'Cloud · zh-CN · 联网'})
  await button(p,'试听阿宁').click()
  expect((await calls(p)).at(-1)).toMatchObject({name:'Cloud',text:'你怎么没上船？'})
  await p.getByLabel('加入联网音色').uncheck()
  await expect(dialog(p)).toContainText('已选音色暂不可用')
  await button(p,'恢复此语言默认设置').click()
  await count(p,1)
  await button(p,'完成').click()
  await button(p,'连续朗读').click()
  expect((await calls(p)).at(-1)).toMatchObject({name:'L1',text:'阿宁，你怎么没上船？',pitch:1.08})
  await open(p)
  await p.getByLabel('连续朗读时报名字').selectOption('never')
  await button(p,'完成').click()
  await button(p,'连续朗读').click()
  expect((await calls(p)).at(-1)).toMatchObject({name:'L1',text:'你怎么没上船？'})
  await open(p)
  await p.getByLabel('按角色分配音色').uncheck()
  await button(p,'完成').click()
  await button(p,'连续朗读').click()
  expect((await calls(p)).at(-1)).toMatchObject({name:'default',pitch:1,text:'阿宁，你怎么没上船？'})
})

test('the dialogue format keeps a speaker across pages and separates original and translated voice choices',async({page:p})=>{
  await devices(p)
  await p.goto(ferry)
  await listen(p)
  await open(p)
  await p.getByLabel('阿宁的音色').selectOption({label:'L3 · zh-CN'})
  await button(p,'完成').click()
  await p.locator('.nt-choices button').nth(1).click()
  await expect(p.locator('.nt-sentence')).toContainText('Why are you still here')
  await open(p)
  await expect(dialog(p)).not.toContainText('L3')
  await p.getByLabel('阿宁的音色').selectOption({label:'E2 · en-GB'})
  await button(p,'完成').click()
  await button(p,'连续朗读').click()
  expect((await calls(p)).at(-1)).toMatchObject({name:'E2',lang:'en-GB',text:'Why are you still here?'})
  await button(p,'关闭').click()
  await p.goto('./?sample=ferry&ch=2&page=1&focus=page')
  await listen(p)
  await button(p,'连续朗读').click()
  const rows=await p.locator('.nt-sentence').count()
  for(let i=0;i<rows;i++)await next(p)
  const played=await calls(p)
  expect(played.slice(-3).map(c=>[c.name,c.text])).toEqual([
    ['L3','你就知道我会来？'],['L1','哪敢啊。'],['L1','我还背了段告别词。']])
  expect(played[0].name).toBe('L2')
  await button(p,'关闭').click()
  await p.goto('./?sample=wind&ch=1&page=1')
  await listen(p)
  await expect(button(p,'分角色朗读')).toHaveCount(0)
})

test('translated printed playback uses the correct language on each fallback and never previews the next step',async({page:p})=>{
  await devices(p)
  await loadPage(p)
  await p.goto(printed+'&lang=en&images=0')
  await expect(p.locator('.ink-current')).toContainText('Waiting for whom?')
  await open(p)
  await expect(dialog(p)).not.toContainText('乙')
  await p.keyboard.press('Escape')
  await expect(dialog(p)).toHaveCount(0)
  await expect(p).toHaveURL(/focus=transcript/)
  await button(p,'连续朗读').click()
  await next(p)
  await expect(p.locator('.ink-current')).toContainText('For the rain to stop.')
  await next(p)
  await expect(p.locator('.ink-current')).toContainText('本句暂无译文')
  expect((await calls(p)).map(r=>r.name)).toEqual(['E1','E2','L2'])
  await button(p,'停止朗读').click()
  await button(p,'复读').click()
  await next(p)
  expect((await calls(p)).slice(-2).map(c=>[c.name,c.text])).toEqual([['L2','等雨停。'],['L2','等雨停。']])
  await button(p,'下一句').click()
  await expect(button(p,'连续朗读')).toBeVisible()
})

test('a local marked-up comic keeps its voice settings in memory only',async({page:p})=>{
  await devices(p)
  await p.goto('./')
  await button(p,'打开仓库').click()
  await button(p,'本地文件夹').click()
  await p.locator('input[webkitdirectory]').setInputFiles(resolve('public/samples/printed'))
  await button(p,'原图逐句').click()
  await p.getByLabel('文字稿进度').press('End')
  await expect(p.locator('.ink-current')).toContainText('小满')
  await open(p)
  await expect(dialog(p)).toContainText('本次打开')
  await p.getByLabel('小满的音色').selectOption({label:'L3 · zh-CN'})
  await button(p,'完成').click()
  await button(p,'听本句').click()
  expect((await calls(p))[0]).toMatchObject({name:'L3',text:'咦？'})
  expect(await p.evaluate(()=>JSON.stringify(localStorage))).not.toMatch(/notebook:local|voices|小满|L3|咦/)
})

test('devices without speech synthesis still support reading and jumping to the original speech',async({page:p})=>{
  await p.addInitScript(()=>Object.defineProperty(window,'speechSynthesis',{value:undefined,configurable:true}))
  await loadPage(p)
  await expect(p.locator('.ink-current')).toContainText('没有语音服务')
  await expect(button(p,'分角色朗读')).toHaveCount(0)
  await listen(p)
  await expect(p.locator('.nt-dialog')).toContainText('不支持语音')
  await expect(p.locator('.nt-sentence')).toContainText('在等谁？')
  await button(p,'定位第 1 条').click()
  await expect(p.locator('.ink-current')).toHaveText(/在等谁/)
})
