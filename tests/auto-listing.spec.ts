import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { listingForm, publishRequest } from '../src/autoListing.ts'
import { enhanceHints, publishModes, planRequest, type PublishMode } from '../src/publishChoices.ts'
import { DRAGON } from '../src/postman.ts'

const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const raw='https://raw.githubusercontent.com/'+DRAGON+'/main/'
const reader='?repo='+DRAGON+'&ref=main'
const title='我与白龙娘的深夜对话'
const headers={'Access-Control-Allow-Origin':'*'}
const wind=JSON.parse(readFileSync('public/samples/wind/comic.json','utf8'))

test('public store offers a single pasteable, deliberately scoped publication instruction',async({page:p})=>{
  await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{
    writeText:async(text:string)=>{document.documentElement.dataset.copied=text}
  }}))
  const writes:string[]=[]
  p.on('request',r=>{if(r.method()!=='GET'&&r.method()!=='HEAD')writes.push(r.url())})
  await p.setViewportSize({width:320,height:760})
  await p.goto('./')
  await expect(p.getByRole('link',{name:'提交作品清单'})).toHaveAttribute('href','?view=guide#listing')
  await p.getByRole('link',{name:'让 AI 发布并上架'}).click()
  await expect(p.locator('#ai')).toBeInViewport()
  await expect(button(p,'发布并上架')).toHaveAttribute('aria-pressed','true')
  await expect(p.locator('.ai-note p')).toHaveText(publishRequest)
  await expect(p.getByRole('link',{name:'查看上架流程'})).toHaveAttribute('href','./kit/LISTING_PROMPT.txt')
  await button(p,'复制给我的 AI').click()
  expect(await p.locator('html').getAttribute('data-copied')).toBe(publishRequest)
  expect(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1)
  await button(p,'只学流程').click()
  await expect(p.locator('.ai-note p')).toContainText('不发布')
  expect(writes).toEqual([])
})

for(const [format,route] of [
  ['comic','?view=guide&task=plan#ai'],['novel','?view=guide&task=plan#novel'],['preview','?view=studio&task=plan#ai'],
] as const){
  test('author compares plans before giving any publication instruction for '+format,async({page:p})=>{
    await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{
      writeText:async(text:string)=>{document.documentElement.dataset.copied=text}
    }}))
    const external:string[]=[]
    p.on('request',r=>{if(!['GET','HEAD'].includes(r.method())||/^https?:\/\/(api\.|raw\.)?github/.test(r.url()))external.push(r.url())})
    await p.setViewportSize({width:format==='comic'?320:format==='novel'?390:1140,height:780})
    await p.goto('./'+route)
    await expect(button(p,'先看方案')).toHaveAttribute('aria-pressed','true')
    const group=p.getByRole('group',{name:'作品准备方式'})
    const copy=async(expected:string)=>{
      await expect(p.locator('.ai-note p')).toHaveText(expected)
      await button(p,'复制给我的 AI').click()
      await expect(p.locator('html')).toHaveAttribute('data-copied',expected)
    }
    for(const mode of Object.keys(publishModes) as PublishMode[]){
      const choice=publishModes[mode]
      const pick=group.getByRole('button',{name:new RegExp(choice.label)})
      await pick.click()
      await expect(pick).toHaveAttribute('aria-pressed','true')
      await expect(p.locator('.ai-stage')).toContainText('不发布')
      await expect(p.locator('#ai a')).toHaveAttribute('href','./kit/PUBLISH_OPTIONS.txt')
      if(mode==='enhance')await expect(p.locator('.ai-approach')).toContainText(enhanceHints[format])
      await copy(planRequest(mode,format))
      await button(p,'发布并上架').click()
      await expect(pick).toHaveAttribute('aria-pressed','true')
      await expect(p.locator('.ai-stage')).toContainText('授权公开')
      await copy(choice.publish)
      expect(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1)
      await button(p,'先看方案').click()
      await expect(p.locator('.ai-note p')).not.toContainText('用我的账号')
    }
    await p.reload()
    await expect(button(p,'先看方案')).toHaveAttribute('aria-pressed','true')
    await expect(p.locator('.ai-note p')).not.toContainText('我确认有权公开')
    expect(external).toEqual([])
  })
}

for (const [route,file] of [['?view=guide#listing','comic.json'],['?view=guide#novel','novel.json'],['?view=studio','comic.json']]) {
  test('the automatic listing link only carries a canonical public manifest '+route,async({page:p})=>{
    await p.goto('./'+route)
    const form=p.getByRole('link',{name:'提交作品清单',exact:true})
    const input=p.getByLabel('GitHub 公开仓库或作品目录链接')
    const novel=file==='novel.json'
    const text=JSON.stringify({title:'海风',author:'小澜',description:'等船的人',tags:['日常'],
      chapters:[novel?{title:'开场',src:'1.md'}:{title:'开场',pages:['1.jpg']}]})
    let attempts=0
    await p.route('https://api.github.com/repos/Artist/books/**',r=>{
      attempts++
      return r.fulfill({headers,json:{tree:[file,novel?'1.md':'1.jpg'].map(n=>({
        path:'海 风/'+n,mode:'100644',type:'blob',size:200,
      }))}})
    })
    await p.route('https://raw.githubusercontent.com/Artist/books/**',r=>{
      expect(r.request().url()).toMatch(new RegExp('/'+file+'$'))
      return r.fulfill({headers,body:text})
    })
    await input.fill('https://github.com/Artist/books/tree/stable/海%20风?token=sensitive#private')
    expect(attempts).toBe(0)
    await expect(form).toHaveCount(0)
    await button(p,'检查能否上架').click()
    await expect(p.locator('.listing-check')).toContainText('目录检查通过')
    expect(attempts).toBe(1)
    const link=new URL((await form.getAttribute('href'))!)
    expect(link.href.startsWith(listingForm+'&')).toBeTruthy()
    expect(link.searchParams.get('manifest')).toBe('https://github.com/Artist/books/blob/stable/'+encodeURIComponent('海 风')+'/'+file)
    expect(decodeURIComponent(link.href)).not.toMatch(/sensitive|private|token=/)
    await input.fill('https://github.com/TheMaJunjian/starpage-post/tree/main/public/samples/ferry')
    await expect(form).toHaveCount(0)
    await input.fill('https://github.com/Artist/books/blob/main/story.txt')
    await expect(form).toHaveCount(0)
  })
}

test('a bare image folder, incomplete manifest or dropped file cannot produce a submit button',async({page:p})=>{
  await p.setViewportSize({width:320,height:760})
  await p.goto('./?view=guide#listing')
  const input=p.getByLabel('GitHub 公开仓库或作品目录链接')
  let files=['image.webp']
  let author=''
  await p.route('https://api.github.com/repos/author/demo/**',r=>r.fulfill({headers,
    json:{tree:files.map(path=>({path,type:'blob',mode:'100644',size:300}))}}))
  await p.route('https://raw.githubusercontent.com/author/demo/**',r=>r.fulfill({headers,json:{
    title:'只有一页',author,tags:['日常'],description:'看海',chapters:[{pages:['image.webp']}],
  }}))
  await input.fill('author/demo')
  const start=button(p,'检查能否上架')
  const check=p.locator('.listing-check')
  await start.click()
  await expect(check).toContainText('没有 comic.json')
  files.push('comic.json')
  await start.click()
  await expect(check).toContainText('署名')
  files=['comic.json']
  author='小澜'
  await start.click()
  await expect(check).toContainText('image.webp')
  await expect(check.locator('a')).toHaveCount(0)
  files.push('image.webp')
  await start.click()
  await expect(check).toContainText('目录检查通过')
  expect(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1)
  await input.fill('author/next')
  await expect(check.locator('a')).toHaveCount(0)
  await input.fill(DRAGON)
  await expect(p.locator('#listing')).toContainText('已收录，无需重复提交')
})

test('choose individual comics, novels or trailers inside a shared public directory without submitting siblings',async({page:p})=>{
  await p.setViewportSize({width:320,height:750})
  const info={author:'小夏',description:'已定稿',tags:['日常']}
  const stories:Record<string,object>={
    'books/first/comic.json':{...info,title:'海风',chapters:[{pages:['1.webp']}]},
    'books/second/comic.json':{...info,title:'北山',chapters:[{pages:['1.webp']}]},
    'books/夜 读/novel.json':{...info,title:'夜读',chapters:[{title:'一',src:'1.md'}]},
    'books/film/comic.json':{...info,title:'预告',chapters:[{pages:['1.webp']}],
      trailer:JSON.parse(readFileSync('public/samples/fog/comic.json','utf8')).trailer},
  }
  const seen:string[]=[]
  let count=0
  await p.route('https://api.github.com/repos/Studio/books/**',r=>{
    count++
    const files=[...Object.keys(stories),'books/first/1.webp','books/夜 读/1.md','books/film/1.webp',
      'unrelated/comic.json','books/.hidden/comic.json','books/node_modules/a/novel.json']
    return r.fulfill({headers,json:{tree:files.map(path=>({path,mode:'100644',type:'blob',size:120}))}})
  })
  await p.route('https://raw.githubusercontent.com/Studio/books/**',r=>{
    const path=decodeURIComponent(new URL(r.request().url()).pathname.split('/main/')[1])
    seen.push(path)
    return r.fulfill({headers,json:stories[path]})
  })
  await p.goto('./?view=guide#listing')
  const input=p.getByLabel('GitHub 公开仓库或作品目录链接')
  const check=button(p,'检查能否上架')
  const form=p.getByRole('link',{name:'提交作品清单',exact:true})
  const selection=p.getByRole('combobox',{name:'选择本次上架的作品'})
  await input.fill('https://github.com/Studio/books/tree/main/books')
  await check.click()
  await expect(selection.locator('option')).toHaveCount(5)
  expect(await selection.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
  await expect(form).toHaveCount(0)
  await expect(p.getByLabel('读者链接',{exact:true})).toHaveCount(0)
  expect(seen).toEqual([])
  const memory=p.locator('.listing-prompt input[type=checkbox]')
  for(const [file,expected] of [['books/first/comic.json','海风'],['books/夜 读/novel.json','夜读'],['books/film/comic.json','漫画预告'],['books/second/comic.json','1.webp']]){
    await selection.selectOption({label:file})
    await expect(form).toHaveCount(0)
    await expect(memory).not.toBeChecked()
    await memory.check()
    await check.click()
    await expect(p.locator('.listing-check')).toContainText(expected)
    if(file.includes('film'))await expect(p.locator('.listing-prompt')).toContainText('发布这版预告')
    if(file.includes('second'))await expect(form).toHaveCount(0)
    else{
      const url=new URL((await form.getAttribute('href'))!)
      expect(decodeURI(url.searchParams.get('manifest')!)).toBe('https://github.com/Studio/books/blob/main/'+file)
      const link=new URL(await p.getByLabel('读者链接',{exact:true}).inputValue())
      expect(link.searchParams.get('path')).toBe(file.split('/').slice(0,2).join('/'))
      expect(link.searchParams.get('format')).toBe(file.endsWith('novel.json')?'novel':null)
    }
    expect(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1)
    expect(seen.at(-1)).toBe(file)
  }
  expect(seen.length).toBe(4)
  expect(count).toBe(1)
  await input.fill('Studio/other')
  await expect(selection).toHaveCount(0)
  await expect(memory).not.toBeChecked()
})

test('opening one repository lets a reader select books and remembers different pages independently',async({page:p})=>{
  await p.route('https://api.github.com/repos/Studio/books/**',r=>r.fulfill({headers,json:{tree:
    ['first','second','story'].map(f=>({type:'blob',path:'books/'+f+'/'+(f==='story'?'novel.json':'comic.json')}))}}))
  await p.route('https://raw.githubusercontent.com/Studio/books/**',r=>{
    const path=new URL(r.request().url()).pathname
    const title=path.includes('/first/')?'海风':path.includes('/second/')?'北山':''
    if(!title)return r.fulfill({headers,status:404,body:''})
    if(path.endsWith('comic.json'))return r.fulfill({headers,json:{title,chapters:[{pages:['1.webp','2.webp','3.webp']}]}})
    return r.fulfill({headers,path:'public/samples/wind/cover.webp'})
  })
  const home='./?repo=Studio/books&ref=main&path=books'
  await p.goto(home)
  await expect(p.getByText('发现多部作品，选择一个目录')).toBeVisible()
  await button(p,'second').click()
  await expect(p.locator('.reader h1')).toHaveText('北山')
  await expect(p.locator('.sheet.ok').first()).toBeVisible()
  await button(p,'下一页').click()
  await expect(p).toHaveURL(/path=books\/second&ch=1&page=2/)
  await p.goto(home+'/first')
  await expect(p.locator('.reader h1')).toHaveText('海风')
  await expect(p).toHaveURL(/path=books\/first&ch=1&page=1/)
  await p.goto(home+'/second')
  await expect(p.locator('.reader h1')).toHaveText('北山')
  await expect(p).toHaveURL(/path=books\/second&ch=1&page=2/)
})

for(const status of [404,0]){
  test('opening a listed work keeps the card, favorite and retry target after '+(status?'closure':'timeout'),async({page:p})=>{
    await p.setViewportSize({width:375,height:780})
    const calls:string[]=[]
    let restored=false
    await p.route('https://raw.githubusercontent.com/**',route=>{
      const url=route.request().url()
      calls.push(url)
      if(url===raw+'comic.json') {
        if(!restored)return status?route.fulfill({status,headers,body:''}):route.abort('timedout')
        return route.fulfill({headers,json:{...wind,title,lite:false}})
      }
      return route.fulfill({headers,path:'public/samples/wind/cover.webp'})
    })
    await p.goto('./')
    await button(p,'收藏漫画').click()
    await button(p,'开始阅读').click()
    const dialog=p.getByRole('dialog')
    await expect(dialog).toContainText('暂时无法读取')
    await expect(dialog.getByRole('link',{name:'查看原仓库'})).toHaveAttribute('href','https://github.com/'+DRAGON+'/tree/main')
    await expect(dialog.getByText('移出书架')).toHaveCount(0)
    await button(p,'关闭').click()
    await expect(p.locator('.hero h1')).toHaveText(title)
    await expect(p.locator('.book').filter({hasText:title})).toBeVisible()
    await expect(button(p,'取消收藏')).toBeVisible()
    expect(calls).toEqual([raw+'comic.json'])
    await p.goto('./'+reader+'&ch=2&page=2')
    await expect(dialog).toContainText('暂时无法读取')
    restored=true
    await button(p,'重试').click()
    await expect(p).toHaveURL(/ch=2&page=2/)
    await expect(p.locator('.sheet.ok img').first()).toBeVisible()
    expect(calls.filter(x=>x===raw+'comic.json')).toHaveLength(3)
    expect(calls.includes(raw+'novel.json')).toBe(false)
  })
}
