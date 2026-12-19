import { test,expect,type Page } from '@playwright/test'
import { unzipSync, strFromU8 } from 'fflate'
import { dirname,join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdirSync,readFileSync,writeFileSync } from 'node:fs'

const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const request=(p:Page)=>p.locator('.offline-card')
const collect=(p:Page)=>{
  const files:string[]=[]
  p.on('request',r=>{if(/\.(?:webp|png|mp4|webm|vtt|wav|jpg|md)(?:[?#]|$)/.test(r.url()))files.push(r.url())})
  return files
}
const unpack=async(p:Page,root:string)=>{
  const event=p.waitForEvent('download')
  await button(p,'开始下载').click()
  const file=await event
  const entries=unzipSync(readFileSync(await file.path()))
  for(const [path,body] of Object.entries(entries)){
    expect(path).toMatch(/^(?:index\.html|(?:comic|novel|video)\.json|assets\/\d+\.[a-z0-9]+|read\/(?:ch-\d+|\d+-text)\.html)$/)
    const target=join(root,path)
    mkdirSync(dirname(target),{recursive:true})
    writeFileSync(target,body)
  }
  await expect(request(p)).toContainText('已生成离线包')
  return {entries,name:file.suggestedFilename()}
}

for(const [id,kind,title] of [['wind','comic','风的来信'],['stars','novel','借星人'],['beacon','video','灯塔来信']]){
  test('manual per-work ZIP for '+id+' reads offline and reopens from the full local folder',async({page:p,context},info)=>{
    await p.setViewportSize({width:360,height:782})
    const files=collect(p)
    await p.goto('./?sample='+id)
    if(kind!=='video')await button(p,'阅读设置').click()
    await button(p,'下载离线包').click()
    await expect(request(p)).toContainText('解压后打开')
    if(kind==='comic')await expect(p.getByLabel('离线画质')).toHaveValue('lite')
    else await expect(p.getByLabel('离线画质')).toHaveCount(0)
    expect(await request(p).evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
    expect(files.some(u=>/\.(mp4|webm|vtt)/.test(u))).toBe(false)
    const root=info.outputPath('unpacked')
    const {entries,name}=await unpack(p,root)
    expect(name).toContain(title)
    expect(JSON.parse(strFromU8(entries[kind+'.json'])).title).toBe(title)
    if(kind==='comic'){
      expect(files.some(u=>u.includes('/lite/wind/images/'))).toBe(true)
      expect(files.some(u=>u.includes('/samples/wind/ch'))).toBe(false)
    }
    const offline=await context.newPage()
    const unexpected:string[]=[]
    offline.on('request',r=>{if(r.url().startsWith('http'))unexpected.push(r.url())})
    await context.setOffline(true)
    await offline.goto(pathToFileURL(join(root,'index.html')).href)
    await expect(offline.locator('h1')).toHaveText(title)
    await offline.locator('ol a').first().click()
    await expect(offline.locator('nav').first()).toContainText('目录')
    if(kind==='comic')await expect.poll(()=>offline.locator('img').first().evaluate((i:HTMLImageElement)=>i.naturalWidth)).toBeGreaterThan(100)
    if(kind==='novel')expect(await offline.locator('p').count()).toBeGreaterThan(2)
    if(kind==='video'){
      await offline.locator('video').evaluate(async(v:HTMLVideoElement)=>{v.muted=true;await v.play()})
      await expect.poll(()=>offline.locator('video').evaluate((v:HTMLVideoElement)=>v.currentTime)).toBeGreaterThan(0)
      await offline.getByText(/查看 en 字幕/).click()
      await expect(offline.locator('p').first()).toContainText('s')
    }
    await offline.locator('nav a').first().or(offline.getByText('目录',{exact:true}).first()).first().click()
    await expect(offline.locator('h1')).toHaveText(title)
    expect(unexpected).toEqual([])
    await offline.close()
    await context.setOffline(false)
    await p.goto('./')
    await button(p,'打开仓库').click()
    await button(p,'本地文件夹').click()
    await p.locator('input[type=file][webkitdirectory]').setInputFiles(root)
    if(kind==='video'){
      await expect(p.locator('.screening h1')).toHaveText(title)
      await button(p,'播放').click()
      await expect.poll(()=>p.locator('video').evaluate((v:HTMLVideoElement)=>v.currentTime)).toBeGreaterThan(0)
    }else{
      if(kind==='comic')await expect(p.locator('.sheet.ok')).toBeVisible()
      else await expect(p.locator('.novel-prose')).toBeVisible()
      await button(p,'阅读设置').click()
    }
    await expect(button(p,'下载离线包')).toHaveCount(0)
  })
}

test('first visit is lite, manual quality is remembered, and a shared quality does not change the offline default',async({page:p})=>{
  const files=collect(p)
  const home='./?sample=wind'
  await p.goto(home)
  const img=p.locator('.sheet.ok img').first()
  await expect(img).toHaveAttribute('src',/lite\/wind\/images\//)
  expect(files.some(u=>u.includes('/samples/wind/ch'))).toBe(false)
  await button(p,'省流中，切换到原画质').click()
  await expect(img).toHaveAttribute('src',/samples\/wind\/ch/)
  await p.goto(home)
  await expect(img).toHaveAttribute('src',/samples\/wind\/ch/)
  await button(p,'阅读设置').click()
  await button(p,'下载离线包').click()
  await expect(p.getByLabel('离线画质')).toHaveValue('lite')
  await p.goto(home+'&quality=lite')
  await expect(img).toHaveAttribute('src',/lite\/wind\/images\//)
  await p.goto(home+'&quality=original')
  await expect(img).toHaveAttribute('src',/samples\/wind\/ch/)
})

test('a missing lite file never triggers a silent full-size download and cancelling never returns a partial ZIP',async({page:p})=>{
  const files=collect(p)
  const downloads:string[]=[]
  p.on('download',d=>downloads.push(d.suggestedFilename()))
  await p.goto('./?sample=wind')
  await expect(p.locator('.sheet.ok')).toBeVisible()
  await button(p,'阅读设置').click()
  await button(p,'下载离线包').click()
  const glob='**/lite/wind/images/**'
  await p.route(glob,r=>r.fulfill({status:404}))
  await button(p,'开始下载').click()
  await expect(request(p).getByRole('alert')).toContainText('未能生成完整离线包')
  expect(files.some(u=>u.includes('/samples/wind/ch'))).toBe(false)
  await p.unroute(glob)
  let release!:()=>void
  const block=new Promise<void>(r=>{release=r})
  await p.route(glob,async r=>{await block;await r.abort().catch(()=>{})})
  await button(p,'重试下载').click()
  await button(p,'取消下载').click()
  release()
  await expect(request(p)).toContainText('已取消下载')
  expect(downloads).toEqual([])
})

test('a public repository needs no extra flag, external media is excluded and a neighbouring title is never downloaded',async({page:p},info)=>{
  const urls:string[]=[]
  const headers={'Access-Control-Allow-Origin':'*'}
  const raw='https://raw.githubusercontent.com/artist/books/main/'
  await p.route(raw+'**',r=>{
    urls.push(r.request().url())
    if(r.request().url()===raw+'one/video.json')return r.fulfill({headers,json:{title:'外站片源',chapters:[{
      src:'https://video.example.test/movie.mp4',subtitles:{en:'caption.vtt'}}]}})
    if(r.request().url()===raw+'one/caption.vtt')return r.fulfill({headers,body:'WEBVTT\n\n00:00.000 --> 00:02.000\nHello\n'})
    return r.fulfill({headers,status:404})
  })
  await p.route('https://video.example.test/**',r=>{urls.push(r.request().url());return r.abort()})
  await p.goto('./?repo=artist/books&path=one&ref=main&format=video')
  await button(p,'下载离线包').click()
  await expect(request(p)).toContainText('1 个外站片源')
  expect(urls).toEqual([raw+'one/video.json'])
  const {entries}=await unpack(p,info.outputPath('part'))
  expect(urls).toEqual([raw+'one/video.json',raw+'one/caption.vtt'])
  expect(Object.keys(entries).some(f=>f.endsWith('.vtt'))).toBe(true)
  expect(Object.keys(entries).some(f=>f.endsWith('.mp4'))).toBe(false)
})
