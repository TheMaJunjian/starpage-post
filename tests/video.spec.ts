import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { publishRequest } from '../src/autoListing.ts'

const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const cors={'Access-Control-Allow-Origin':'*'}
const sample='public/samples/beacon/'
const episode=readFileSync(sample+'night.mp4')
const show='https://raw.githubusercontent.com/artist/show/main/'
const remote='https://media.example.test/film.mp4'
const logMedia=(page:Page)=>{
  const seen:string[]=[]
  page.on('request',r=>{if(/\.(?:mp4|webm|vtt)(?:[?#]|$)/i.test(r.url()))seen.push(r.url())})
  return seen
}
const video=(p:Page)=>p.locator('video')
const playing=async(p:Page)=>{
  await expect.poll(()=>video(p).evaluate((v:HTMLVideoElement)=>!v.paused&&v.currentTime>.02&&v.videoWidth>0)).toBe(true)
}
const track=(p:Page)=>video(p).evaluate((v:HTMLVideoElement)=>Array.from(v.textTracks).filter(t=>t.mode==='showing'&&t.cues?.length).map(t=>t.language))
const fits=async(p:Page)=>expect(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1)

test('manual episode playback supports captions, speed, fullscreen, portrait, share and resume without prefetching',async({page:p})=>{
  const media=logMedia(p)
  await p.goto('./?format=video')
  await button(p,'试看《灯塔来信》').click()
  await expect(p.locator('.screening h1')).toHaveText('灯塔来信')
  await expect(video(p)).toHaveAttribute('preload','none')
  expect(await video(p).evaluate((v:HTMLVideoElement)=>v.currentSrc)).toBe('')
  await button(p,'收藏视频').click()
  await expect(button(p,'取消收藏')).toBeVisible()
  expect(media).toEqual([])
  await button(p,'播放').click()
  await playing(p)
  await expect.poll(()=>track(p)).toEqual(['zh-Hans'])
  await video(p).evaluate((v:HTMLVideoElement)=>v.pause())
  expect(media.some(path=>path.includes('night.mp4'))).toBe(true)
  expect(media.every(path=>!path.includes('dawn')&&!path.includes('.en.'))).toBe(true)
  await p.getByLabel('字幕',{exact:true}).selectOption('en')
  await expect.poll(()=>track(p)).toEqual(['en'])
  await p.getByLabel('字幕',{exact:true}).selectOption('')
  await expect.poll(()=>track(p)).toEqual([])
  await p.getByLabel('字幕',{exact:true}).selectOption('en')
  await p.getByLabel('播放速度').selectOption('1.5')
  await expect.poll(()=>video(p).evaluate((v:HTMLVideoElement)=>v.playbackRate)).toBe(1.5)
  await button(p,'全屏').click()
  await expect.poll(()=>p.evaluate(()=>document.fullscreenElement?.tagName)).toBe('VIDEO')
  await p.evaluate(()=>document.exitFullscreen())
  await button(p,'下一集').click()
  await expect(p.locator('.movie-current')).toContainText('晨光回信')
  await expect(p.getByLabel('字幕',{exact:true})).toHaveValue('en')
  await expect(p.getByLabel('播放速度')).toHaveValue('1.5')
  expect(media.some(path=>path.includes('dawn'))).toBe(false)
  for(const width of [300,320,390,740]){
    await p.setViewportSize({width,height:740})
    await fits(p)
  }
  await p.setViewportSize({width:375,height:770})
  await button(p,'播放').click()
  await playing(p)
  await expect(p.locator('.movie-frame.portrait')).toBeVisible()
  await expect.poll(()=>track(p)).toEqual(['en'])
  await video(p).evaluate((v:HTMLVideoElement)=>{v.pause();v.currentTime=3.2})
  await expect.poll(()=>video(p).evaluate((v:HTMLVideoElement)=>v.seeking)).toBe(false)
  await button(p,'分享视频').click()
  const url=new URL(await p.getByLabel('观看链接').inputValue())
  expect(url.searchParams.get('ch')).toBe('2')
  expect(url.searchParams.get('id')).toBe('dawn')
  expect(url.searchParams.get('t')).toBe('3')
  await button(p,'从头观看').click()
  expect(new URL(await p.getByLabel('观看链接').inputValue()).searchParams.get('ch')).toBe('1')
  await button(p,'关闭').click()
  await expect(p).toHaveURL(/t=3/)
  await p.goto('./?sample=beacon&ch=1&id=night&t=5')
  await expect(p.locator('.movie-start')).toContainText('0:05')
  await p.goto('./?sample=beacon')
  await expect(p.locator('.movie-start')).toContainText('0:03')
  await expect(button(p,'取消收藏')).toBeVisible()
  expect(await video(p).evaluate((v:HTMLVideoElement)=>v.currentSrc)).toBe('')
  await p.locator('.movie-start button').first().click()
  await playing(p)
  expect(await video(p).evaluate((v:HTMLVideoElement)=>v.currentTime)).toBeGreaterThan(2.9)
})

for(const [mode,id,next] of [['panels','night','dawn'],['spotlight','night','dawn'],['transcript','letter','reply']]){
  test('only the revealed '+mode+' position offers the clip and returns there on stop or end',async({page:p})=>{
    const media=logMedia(p)
    await p.setViewportSize({width:375,height:774})
    await p.goto('./?sample=tide&ch=1&page=1&focus='+mode+'&cue='+id+'&lang=en')
    await expect(p.locator('.guided-frame')).toBeVisible()
    const open=p.locator('.clip-bar button')
    await expect(open).toHaveCount(0)
    await p.locator('.next-cue').click()
    await expect(open).toContainText('播放第 2 格动画')
    await expect(p).toHaveURL(new RegExp('cue='+next))
    expect(media).toEqual([])
    const at=p.url()
    await open.click()
    await playing(p)
    await expect(p.locator('.clip-dialog blockquote')).toContainText('Before dawn')
    await fits(p)
    await p.keyboard.press('ArrowRight')
    await button(p,'返回漫画').click()
    await expect(video(p)).toHaveCount(0)
    expect(p.url()).toBe(at)
    await open.click()
    await playing(p)
    await video(p).evaluate((v:HTMLVideoElement)=>{v.currentTime=v.duration-.18})
    await expect(p.locator('.clip-dialog')).toHaveCount(0)
    await expect(open).toBeVisible()
    expect(p.url()).toBe(at)
  })
}

test('external hosts require an explicit click, allow retry and never receive the reader URL or cookies',async({page:p,context})=>{
  const media=logMedia(p)
  const requests:Record<string,string>[]=[]
  await context.addCookies([{name:'unused',value:'private',url:remote,sameSite:'None',secure:true}])
  await p.route(show+'video.json',r=>r.fulfill({headers:cors,json:{title:'远方的灯',chapters:[{src:remote,subtitles:{en:'text.vtt'}}]}}))
  await p.route(show+'text.vtt',r=>r.fulfill({headers:cors,status:404}))
  await p.route(remote,async r=>{
    requests.push(await r.request().allHeaders())
    if(requests.length===1)return r.fulfill({status:404,headers:cors})
    return r.fulfill({headers:cors,body:episode,contentType:'video/mp4'})
  })
  await p.goto('./?repo=artist/show&ref=main&format=video')
  await expect(p.locator('.movie-start')).toContainText('media.example.test')
  expect(media).toEqual([])
  await button(p,'播放').click()
  await expect(button(p,'重试播放')).toBeVisible()
  await button(p,'重试播放').click()
  await playing(p)
  await expect(p.locator('.movie-player p[role=alert]')).toContainText('字幕暂时无法显示')
  expect(requests.length).toBeGreaterThan(1)
  for(const request of requests){
    expect(request.referer).toBeUndefined()
    expect(request.cookie).toBeUndefined()
  }
})

test('creator checks and previews an offline video directory without uploading or requiring a comic',async({page:p})=>{
  const media=logMedia(p)
  await p.goto('./?view=check')
  await p.locator('input[type=file][webkitdirectory]').setInputFiles(resolve(sample))
  await expect(p.getByRole('region',{name:'检查报告'})).toContainText('检查通过')
  await button(p,'预览视频').click()
  await expect(p.locator('.screening h1')).toHaveText('灯塔来信')
  expect(media).toEqual([])
  await expect(button(p,'分享视频')).toHaveCount(0)
  await expect(button(p,'下载离线包')).toHaveCount(0)
  await button(p,'播放').click()
  await playing(p)
  expect(await video(p).evaluate((v:HTMLVideoElement)=>v.currentSrc)).toMatch(/^blob:/)
  await expect.poll(()=>track(p)).toEqual(['zh-Hans'])
  expect(media).toEqual([])
})

test('one-sentence video publishing, a single manifest URL and a listing check never post or fetch media',async({page:p})=>{
  await p.setViewportSize({width:320,height:740})
  const media=logMedia(p)
  const writes:string[]=[]
  p.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.url())})
  await p.route(show+'season/video.json',r=>r.fulfill({headers:cors,json:{
    title:'独立的动画',author:'阿林',description:'一片森林里的奇妙旅程。',tags:['短篇'],chapters:[{src:'night.mp4'}]}}))
  await p.route('https://api.github.com/repos/artist/show/**',r=>r.fulfill({headers:cors,json:{
    tree:['season/video.json','season/night.mp4'].map(path=>({path,type:'blob',mode:'100644',size:700}))}}))
  await p.goto('./?view=guide&task=publish#video')
  await expect(p.locator('#video .ai-note p')).toHaveText(publishRequest)
  await expect(p.getByRole('link',{name:'给 AI 的视频教程'})).toHaveAttribute('href','./kit/VIDEO_PROMPT.txt')
  await fits(p)
  await p.getByLabel('GitHub 公开仓库或作品目录链接').fill('https://github.com/artist/show/blob/main/season/video.json')
  await expect(p.getByLabel('读者链接',{exact:true})).toHaveValue(/format=video/)
  await button(p,'检查能否上架').click()
  await expect(p.getByRole('link',{name:'提交作品清单',exact:true})).toHaveAttribute('href',/video\.json/)
  await fits(p)
  expect(media).toEqual([])
  expect(writes).toEqual([])
})

test('an opted-in series checks only its manifest and opens the new episode without autoplay',async({page:p})=>{
  let add=false
  const media=logMedia(p)
  await p.route(show+'video.json',r=>r.fulfill({headers:cors,json:{title:'海面上',status:'ongoing',chapters:[
    {id:'night',title:'星夜',src:'night.mp4'},...(add?[{id:'dawn',title:'天亮了',src:'day.mp4'}]:[])]}}))
  await p.goto('./?repo=artist/show&ref=main&format=video')
  await p.locator('.movie-follow button').click()
  await expect(p.locator('.movie-follow button')).toContainText('已订阅更新')
  add=true
  await button(p,'书架').click()
  await p.locator('.nt-subscriptions summary').click()
  await p.getByRole('button',{name:'新增 1 集 · 天亮了 · 去观看'}).click()
  await expect(p.locator('.movie-current')).toContainText('天亮了')
  await expect(p).toHaveURL(/ch=2.*id=dawn/)
  expect(media).toEqual([])
  await p.locator('.movie-follow button').click()
  await expect(p.locator('.movie-follow button')).toHaveAttribute('aria-pressed','false')
})

test('clip start and end times respect the original panel and an invalid range remains dismissible',async({page:p})=>{
  let invalid=false,seekable=true
  const data=JSON.parse(readFileSync('public/samples/tide/comic.json','utf8'))
  const part=data.chapters[0].pages[0].clips[0]
  part.start=1
  await p.route(show+'comic.json',r=>{
    part.end=invalid?100:3
    return r.fulfill({headers:cors,json:data})
  })
  await p.route(show+'sheet.webp',r=>r.fulfill({headers:cors,path:resolve('public/samples/tide/sheet.webp')}))
  const reply=readFileSync('public/samples/tide/reply.mp4')
  await p.route(show+'reply.mp4',r=>{
    if(!seekable)return r.fulfill({headers:cors,body:reply,contentType:'video/mp4'})
    const begin=Number(/bytes=(\d+)/.exec(r.request().headers().range??'')?.[1]??0)
    return r.fulfill({status:206,headers:{...cors,'Accept-Ranges':'bytes',
      'Content-Range':'bytes '+begin+'-'+(reply.length-1)+'/'+reply.length},body:reply.subarray(begin),contentType:'video/mp4'})
  })
  const target='./?repo=artist/show&ref=main&ch=1&page=1&focus=panels&cue=dawn'
  await p.goto(target)
  await p.locator('.clip-bar button').click()
  await playing(p)
  expect(await video(p).evaluate((v:HTMLVideoElement)=>v.currentTime)).toBeGreaterThanOrEqual(.95)
  await expect(p.locator('.clip-dialog')).toHaveCount(0,{timeout:4500})
  await expect(p).toHaveURL(/cue=dawn/)
  seekable=false
  await p.goto(target)
  await p.locator('.clip-bar button').click()
  await expect(p.getByRole('alert')).toContainText('片源暂不支持跳转')
  expect(await video(p).evaluate((v:HTMLVideoElement)=>v.paused)).toBe(true)
  await button(p,'返回漫画').click()
  invalid=true
  await p.goto(target)
  await p.locator('.clip-bar button').click()
  await expect(p.getByRole('alert')).toContainText('片段时间超过')
  await button(p,'返回漫画').click()
  await expect(p).toHaveURL(/cue=dawn/)
})

test('saving an unwatched example persists on the shelf and never invents progress',async({page:p})=>{
  const media=logMedia(p)
  await p.goto('./?sample=beacon')
  await button(p,'收藏视频').click()
  await p.reload()
  await expect(button(p,'取消收藏')).toBeVisible()
  await button(p,'书架').click()
  await expect(p.locator('.book')).toHaveCount(1)
  await expect(p.locator('.book')).toContainText('灯塔来信')
  await expect(p.locator('.book .progress-tag')).toHaveCount(0)
  expect(media).toEqual([])
})
