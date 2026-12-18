import {test,expect,type Page} from '@playwright/test'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {unzipSync,strFromU8} from 'fflate'

const btn=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const tool=async(p:Page,name?:string)=>{
  await btn(p,'阅读工具').click()
  await expect(p.getByRole('dialog')).toBeVisible()
  if(name)await p.getByRole('dialog').getByRole('button',{name:new RegExp('^'+name)}).first().click()
}
const wind='./?sample=wind&ch=1&page=1'
const story='./?sample=wind-text&ch=1&id=letter&p=9'
const ferry='./?sample=ferry&ch=1&page=1&focus=linked&cue=why'
const mark=(p:Page,id='sample/wind')=>p.evaluate(key=>JSON.parse(localStorage.getItem('aimanpost-v1:shelf')!).marks[key],id)
const ready=(p:Page)=>expect(p.locator('.sheet.ok img').first()).toBeVisible()
const headers={'Access-Control-Allow-Origin':'*'}

test('temporary lookup preserves the original progress on exit, commits only on request, and multiple private bookmarks survive reload',async({page:p})=>{
  await p.goto(wind);await ready(p)
  await tool(p,'添加书签');await btn(p,'临时夹页').click()
  await btn(p,'下一页').click();await ready(p)
  await expect(p.locator('.sheet.ok')).toHaveAttribute('data-page','1')
  expect((await mark(p)).page).toBe(0)
  await tool(p,'添加书签');await btn(p,'关闭').click()
  await p.reload();await ready(p)
  await expect(p.locator('.sheet.ok')).toHaveAttribute('data-page','0')
  await tool(p,'我的书签')
  await expect(p.locator('.nt-pin')).toHaveCount(2)
  await p.locator('.nt-pin').first().locator('button').first().click()
  await expect(p).toHaveURL(/page=2/)
  await tool(p,'临时夹页');await btn(p,'上一页').click()
  await btn(p,'从这里续读').click()
  await expect(p).toHaveURL(/page=1/);expect((await mark(p)).page).toBe(0)
})

test('comic search defaults to visited speech, people and narration respect the current line',async({page:p})=>{
  await p.goto(ferry)
  await expect(p.locator('.guided-frame')).toBeVisible()
  await p.waitForTimeout(550)
  await tool(p,'人物发言')
  await btn(p,'阿宁').click()
  await expect(p.locator('.nt-hit')).toContainText('你怎么没上船')
  await expect(p.locator('dialog')).not.toContainText('改签到')
  await btn(p,'工具').click()
  await p.locator('dialog').getByText('书内搜索').click()
  await p.getByLabel('书内关键词').fill('我改签了')
  await btn(p,'查找').click()
  await expect(p.locator('.nt-hit')).toHaveCount(0)
  await btn(p,'全书 · 可能剧透').click()
  await btn(p,'查找').click();await p.locator('.nt-hit').first().click()
  await expect(p).toHaveURL(/cue=changed/)
  await tool(p,'听读与口述')
  await expect(p.locator('.nt-sentence')).toHaveCount(1)
  await expect(p.locator('.nt-sentence')).toContainText('我改签了')
  await p.getByRole('checkbox',{name:/整页口述/}).check()
  await expect(p.locator('.nt-sentence')).toHaveCount(6)
})

test('speech uses only explicit clicks and stops on dismiss, can switch to the supplied translation',async({page:p})=>{
  await p.addInitScript(()=>{
    const log:string[]=[]
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
      speak:(u:SpeechSynthesisUtterance)=>log.push(u.lang+' '+u.text), cancel:()=>log.push('stop'),
    }})
    Object.assign(window,{spoken:log})
  })
  const calls=()=>p.evaluate(()=>(window as unknown as {spoken:string[]}).spoken)
  await p.goto(ferry);await tool(p,'听读与口述')
  await p.locator('.nt-choices button').nth(1).click()
  await expect(p.locator('.nt-sentence')).toHaveCount(1)
  expect(await calls()).toHaveLength(0)
  await p.locator('.nt-sentence button').first().click()
  expect((await calls())[0]).toMatch(/^en/)
  await btn(p,'关闭').click()
  await expect.poll(async()=>(await calls()).at(-1)).toBe('stop')
})

test('routes include only selected same-book positions and survive another tab; history can be reset independently',async({page:p,context})=>{
  await p.goto(wind);await ready(p);await p.waitForTimeout(480)
  await tool(p,'选读路线')
  await p.getByLabel('新路线名称').fill('送信的两幕')
  await btn(p,'从这里新建').click()
  await btn(p,'关闭').click();await btn(p,'下一页').click();await ready(p)
  await tool(p,'选读路线');await btn(p,'加入当前位置').click()
  const link=await p.getByLabel('选读路线链接').inputValue()
  expect(link).toContain('#route=')
  expect(decodeURIComponent(link)).not.toMatch(/小满|我的字|webp|\.png|pins|recent/)
  const q=await context.newPage()
  await q.goto(link);await q.locator('.nt-trail-name').click()
  await btn(q,'开始选读').click()
  await btn(q,'路线下一站').click()
  await expect(q).toHaveURL(/page=2/)
  await btn(q,'退出路线').click()
  await tool(q,'前情回看')
  await expect(q.locator('.nt-hit').first()).toContainText('1 页')
  await q.locator('.nt-hit').first().click()
  await expect(q.locator('.sheet.ok')).toHaveAttribute('data-page','0')
  await q.getByRole('button',{name:/回到夹页/}).click()
  await expect(q.locator('.sheet.ok')).toHaveAttribute('data-page','1')
})

test('double-page layout, loupe and responsive toolbar fit phones without changing the current file',async({page:p})=>{
  await p.goto(wind);await ready(p)
  await tool(p,'跨页合看')
  await expect(p.locator('.nt-spread .sheet.ok')).toHaveCount(2)
  await btn(p,'退出跨页').click()
  await ready(p)
  await tool(p,'局部放大镜')
  const box=(await p.locator('.sheet img').boundingBox())!
  await p.mouse.move(box.x+box.width/2,box.y+box.height/2)
  await p.mouse.down()
  await expect(p.locator('.nt-lens')).toBeVisible()
  await p.mouse.up()
  await expect(p.locator('.nt-lens')).toBeHidden()
  await p.getByRole('button',{name:/关闭放大镜/}).click()
  for(const width of [320,390,568,780,1100]){
    await p.setViewportSize({width,height:width===568?320:730})
    await tool(p)
    for(const part of ['.reader-top','.nt-dialog','.reader-bar']){
      expect(await p.locator(part).evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
    }
    await btn(p,'关闭').click()
  }
})

test('novel search and temporary lookup keep paragraph and language, bookmarks do not expose excerpts',async({page:p})=>{
  await p.setViewportSize({width:375,height:740})
  await p.goto(story);await expect(p.locator('.novel-prose')).toBeVisible()
  await p.waitForTimeout(500)
  await tool(p,'添加书签');await btn(p,'临时夹页').click()
  await btn(p,'下一章').click()
  await expect(p.locator('.story-heading h1')).toHaveText('灯塔之夜')
  expect((await mark(p,'sample/wind-text')).paragraph).toBe(8)
  await p.getByRole('button',{name:/回到夹页/}).click()
  await expect(p.locator('.story-heading h1')).toHaveText('海风邮局')
  await tool(p,'书内搜索')
  await p.getByLabel('书内关键词').fill('橘子汁')
  await btn(p,'查找').click()
  await expect(p.locator('.nt-hit')).toHaveCount(0)
  await btn(p,'全书 · 可能剧透').click();await btn(p,'查找').click()
  await expect(p.locator('.nt-hit')).toHaveCount(2)
  await p.locator('.nt-hit').last().click()
  await expect(p).toHaveURL(/id=wind&p=11/)
  expect(await p.evaluate(()=>JSON.stringify(localStorage))).not.toContain('第一滴橘子汁')
})

test('the opt-in shelf checks only manifests, preserves unseen releases, and allows unsubscribe',async({page:p})=>{
  const chapters=[{title:'原章',pages:['1.png']}]
  const seen:string[]=[]
  await p.route('https://raw.githubusercontent.com/author/test/**',r=>{
    const file=r.request().url().split('/').pop()!
    seen.push(file)
    return file==='comic.json'?r.fulfill({headers,json:{title:'夜航',chapters}}):
      r.fulfill({headers,contentType:'image/webp',body:readFileSync('public/samples/wind/thumb.webp')})
  })
  await p.goto('./?repo=author/test&ref=main');await ready(p)
  await tool(p,'订阅更新');await btn(p,'关闭').click()
  chapters.push({title:'番外',pages:['2.png']})
  await p.goto('./?view=shelf')
  await expect(p.locator('.nt-subscriptions summary')).toContainText('1 部有新章')
  expect(seen).not.toContain('2.png')
  await p.locator('.nt-subscriptions summary').click()
  await expect(p.locator('.nt-sub-row')).toContainText('番外')
  await btn(p,'标为已知').click()
  await expect(p.locator('.nt-subscriptions summary')).toContainText('暂无新章')
  await btn(p,'取消订阅').click()
  await expect(p.locator('.nt-subscriptions')).toHaveCount(0)
})

test('feedback offers a checked fixed version without posting anything',async({page:p})=>{
  const sha='0123456789'.repeat(4)
  await p.route('https://raw.githubusercontent.com/author/test/**',r=>r.request().url().endsWith('.json')?
    r.fulfill({headers,json:{title:'夜航',chapters:[{pages:['1.png']}]}}):
    r.fulfill({headers,contentType:'image/webp',body:readFileSync('public/samples/wind/thumb.webp')}))
  await p.route('https://api.github.com/repos/author/test**/*',r=>r.fulfill({headers,json:{sha}}))
  await p.route('https://api.github.com/repos/author/test/commits/main',r=>r.fulfill({headers,json:{sha}}))
  await p.route('https://api.github.com/repos/author/test',r=>r.fulfill({headers,json:{has_issues:true}}))
  await p.goto('./?repo=author/test&ref=main');await ready(p)
  await btn(p,'目录').click();await btn(p,'反馈问题').click()
  await btn(p,'核对并附上版本').click()
  await expect(p.getByRole('link',{name:/查看核对快照/})).toHaveAttribute('href',new RegExp(sha))
  await p.getByLabel('问题或建议').fill('检查船名')
  await btn(p,'预览反馈').click()
  const text=await p.getByLabel('反馈内容').inputValue()
  expect(text).toContain('ref='+sha)
  expect(text).toContain('ref=main')
})

test('a local CBZ contains only the approved composite pages and valid metadata',async({page:p})=>{
  await p.goto('./')
  await btn(p,'打开仓库').click()
  await btn(p,'本地文件夹').click()
  await p.locator('input[webkitdirectory]').setInputFiles(resolve('public/samples/wind'))
  await ready(p)
  await btn(p,'阅读设置').click()
  await btn(p,'导出发布包').click()
  await p.getByLabel('作品名',{exact:true}).fill('甲 & 乙 <精选>')
  await p.getByRole('radio',{name:'保留原文件'}).check()
  await p.getByRole('checkbox',{name:/灯塔之夜/}).check()
  await btn(p,'核对发布内容').click()
  await p.getByText('另存为 CBZ 漫画').click()
  const [download]=await Promise.all([p.waitForEvent('download'),btn(p,'下载 CBZ').click()])
  const zip=unzipSync(readFileSync(await download.path()))
  expect(Object.keys(zip)).toEqual(['00001.webp','00002.webp','ComicInfo.xml','Starpage.acbf'])
  expect(strFromU8(zip['Starpage.acbf'])).toContain('甲 &amp; 乙 &lt;精选&gt;')
  expect(Buffer.from(zip['00001.webp']).equals(readFileSync('public/samples/wind/ch02/001.webp'))).toBeTruthy()
})

test('EPUB and TXT preserve selected chapters, escape HTML and do not export rejected drafts',async({page:p})=>{
  await p.goto('./?view=guide#novel')
  await p.locator('.story-studio input[multiple]').setInputFiles({name:'我的小说.md',mimeType:'text/markdown',
    buffer:Buffer.from('# 星夜\n## 雨天\n正是三月。<img src="test"/>\n## 暗号\n这段草稿不能入包。\n## 好天气\n春天来的时候。')})
  await p.getByLabel('公开署名').fill('夏')
  await btn(p,'移除第 2 章').click()
  await p.getByText('另存为 EPUB 或 TXT').click()
  const [epub]=await Promise.all([p.waitForEvent('download'),btn(p,'下载 EPUB').click()])
  const data=readFileSync(await epub.path())
  expect(data.readUInt16LE(8)).toBe(0)
  const zip=unzipSync(data)
  expect(Object.keys(zip)[0]).toBe('mimetype')
  expect(strFromU8(zip.mimetype)).toBe('application/epub+zip')
  expect(strFromU8(zip['EPUB/c1.xhtml'])).toContain('&lt;img')
  expect(strFromU8(zip['EPUB/nav.xhtml'])).toContain('好天气')
  for(const [name,file] of Object.entries(zip)){
    if(name==='mimetype')continue
    expect(strFromU8(file)).not.toContain('草稿')
    expect(await p.evaluate(s=>new DOMParser().parseFromString(s,'application/xml').querySelector('parsererror')?.textContent,strFromU8(file))).toBeUndefined()
  }
  const [plain]=await Promise.all([p.waitForEvent('download'),btn(p,'下载 TXT').click()])
  expect(readFileSync(await plain.path(),'utf8')).not.toContain('草稿')
})
