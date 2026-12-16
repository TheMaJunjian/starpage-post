import { test,expect,type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { unzipSync } from 'fflate'

const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const entry=(p:Page)=>button(p,'制作漫画明信片')
const ready=async(p:Page,params:string)=>{
  await p.goto('./?'+params)
  await expect(p.locator('.sheet.ok img').first()).toBeVisible()
  await button(p,'分享漫画').click()
}
const save=async(p:Page)=>{
  const [download]=await Promise.all([p.waitForEvent('download'),button(p,'保存明信片').click()])
  const png=readFileSync(await download.path())
  expect(png.toString('ascii',1,4)).toBe('PNG')
  expect(png.readUInt32BE(16)).toBe(1080)
  return png.readUInt32BE(20)
}
const headers={'Access-Control-Allow-Origin':'*'}

test('a visitor can crop and stack up to three panels, resize with the keyboard, and stay on the same page',async({page})=>{
  await ready(page,'sample=wind&ch=1&page=2')
  await button(page,'从头阅读').click()
  await expect(entry(page)).toHaveCount(0)
  await button(page,'当前页').click()
  await entry(page).click()
  const frame=page.locator('.crop-image')
  await expect(frame).toBeVisible()
  const box=(await frame.boundingBox())!
  const drag=async(x:number,y:number,a:number,b:number)=>{
    await page.mouse.move(box.x+x*box.width,box.y+y*box.height)
    await page.mouse.down()
    await page.mouse.move(box.x+a*box.width,box.y+b*box.height,{steps:6})
    await page.mouse.up()
  }
  await drag(.13,.51,.71,.83)
  const selection=page.locator('.crop-box')
  const before=(await selection.boundingBox())!
  expect(before.width/box.width).toBeCloseTo(.58,1)
  await frame.press('ArrowLeft')
  await frame.press('Shift+ArrowDown')
  const after=(await selection.boundingBox())!
  expect(after.x).toBeLessThan(before.x)
  expect(after.height).toBeGreaterThan(before.height)
  const height=await save(page)
  await button(page,'再加一格').click()
  await button(page,'再加一格').click()
  await expect(button(page,'再加一格')).toHaveCount(0)
  await expect(button(page,'选择第 3 格')).toHaveAttribute('aria-pressed','true')
  await button(page,'选择第 2 格').click()
  await button(page,'移除当前格').click()
  expect(await save(page)).toBeGreaterThan(height)
  await button(page,'重置').click()
  await expect(button(page,'选择第 2 格')).toHaveCount(0)
  await button(page,'关闭').click()
  await expect(page).toHaveURL(/sample=wind&ch=1&page=2$/)
})

test('phone preview reuses only the authorized translated lite image from the author repository',async({page})=>{
  await page.setViewportSize({width:350,height:760})
  const wind=JSON.parse(readFileSync('public/samples/wind/comic.json','utf8'))
  const index=JSON.parse(readFileSync('public/lite/wind/lite.json','utf8'))
  const network:string[]=[]
  await page.route('https://raw.githubusercontent.com/**',route=>{
    const url=route.request().url()
    network.push(url)
    if (url.endsWith('/comic.json')) return route.fulfill({headers,json:wind})
    if (url.endsWith('/lite.json')) return route.fulfill({headers,json:index})
    if (url.includes('starpage-lite/images/')) return route.fulfill({headers,path:'public/lite/wind/images/'+url.split('/').at(-1)})
    return route.abort()
  })
  await ready(page,'repo=artist/series&ref=main&lang=en&images=1&quality=lite')
  await expect(page.getByLabel('阅读链接')).toHaveValue(/lang=en&images=1&quality=lite$/)
  await entry(page).click()
  await button(page,'再加一格').click()
  await button(page,'预览明信片').click()
  await expect(page.getByText(/第 1 话 · 第 1 页 · 省流版/)).toBeVisible()
  expect(await save(page)).toBeGreaterThan(1000)
  expect(await page.locator('dialog').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true)
  await button(page,'调整').click()
  await expect(button(page,'选择第 2 格')).toBeVisible()
  await button(page,'关闭').click()
  expect(network.filter(path=>path.endsWith('.webp'))).toHaveLength(1)
  expect(network.every(url=>url.endsWith('comic.json') || url.includes('/starpage-lite/'))).toBe(true)
})

test('regular link sharing stays available on unapproved pages and translated images',async({page})=>{
  for (const params of ['sample=wind&ch=1&page=2&lang=en&images=1','sample=wind&ch=2&page=1']) {
    await ready(page,params)
    await expect(entry(page)).toHaveCount(0)
    await expect(button(page,'复制链接')).toBeVisible()
  }
  await ready(page,'sample=wind&ch=1&page=2&lang=en&images=0')
  await expect(entry(page)).toBeVisible()
})

test('fallback after a missing translation uses the permissions of the image actually displayed',async({page})=>{
  await page.route('https://raw.githubusercontent.com/**',route=>{
    const url=route.request().url()
    if (url.endsWith('comic.json')) return route.fulfill({headers,json:{
      title:'一封信',author:'作者',language:'zh-Hans',chapters:[{pages:[
        {src:'01.webp',translations:{en:{src:'missing.webp',postcard:true}}}
      ]}],
    }})
    if (url.endsWith('missing.webp')) return route.fulfill({headers,status:404,body:''})
    return route.fulfill({headers,path:'public/samples/wind/ch01/001.webp'})
  })
  await ready(page,'repo=demo/broken&lang=en&images=1')
  await expect(page.locator('.sheet.ok img')).toHaveAttribute('src',/01.webp$/)
  await expect(entry(page)).toHaveCount(0)
})

test('an image server that disallows canvas export does not break ordinary reading or links',async({page})=>{
  await page.route('https://raw.githubusercontent.com/**',route=>{
    if (route.request().url().endsWith('comic.json')) return route.fulfill({headers,json:{
      title:'隔岸',author:'林',chapters:[{pages:[{src:'01.webp',postcard:true}]}],
    }})
    return route.fulfill({headers:{'Access-Control-Allow-Origin':'https://example.invalid'},path:'public/samples/wind/ch01/001.webp'})
  })
  await ready(page,'repo=demo/no-export')
  await entry(page).click()
  await expect(page.getByRole('alert')).toContainText('跨域')
  await button(page,'返回分享链接').click()
  await expect(button(page,'复制链接')).toBeVisible()
  await button(page,'关闭').click()
  await expect(page.locator('.sheet.ok img')).toBeVisible()
})

test.describe('touch selection',()=>{
  test.use({hasTouch:true,viewport:{width:375,height:812}})
  test('a tall strip can be scrolled and tapped without compressing the whole page to a sliver',async({page})=>{
    await page.route('https://raw.githubusercontent.com/**',route=>{
      if (route.request().url().endsWith('comic.json')) return route.fulfill({headers,json:{
        title:'长卷',author:'林',mode:'scroll',chapters:[{pages:[{src:'01.png',postcard:true}]}],
      }})
      return route.fulfill({headers,contentType:'image/svg+xml',body:
        '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="4800"><rect width="360" height="4800" fill="#143552"/><circle cx="180" cy="1600" r="90" fill="white"/></svg>'})
    })
    await ready(page,'repo=demo/strip')
    await entry(page).click()
    const desk=page.locator('.crop-tall')
    const bounds=(await desk.boundingBox())!
    expect((await page.locator('.crop-image').boundingBox())!.width).toBeGreaterThan(200)
    await desk.evaluate(e=>e.scrollTop=1100)
    const x=bounds.x+bounds.width/2,y=bounds.y+bounds.height*.56
    await page.touchscreen.tap(x,y)
    await expect.poll(async()=>{
      const b=(await page.locator('.crop-box').boundingBox())!
      return Math.abs(b.y+b.height/2-y)
    }).toBeLessThan(4)
    await button(page,'再加一格').tap()
    await button(page,'预览明信片').tap()
    expect(await save(page)).toBeGreaterThan(1200)
    await button(page,'调整').tap()
    await button(page,'重置').tap()
    expect(await desk.evaluate(e=>e.scrollTop)).toBe(0)
  })
})

test('a local export starts with no opt-ins, validates each selected range and checks the release',async({page})=>{
  await page.goto('./?view=guide')
  await button(page,'打开本地文件夹').click()
  await page.locator('input[type=file][webkitdirectory]').setInputFiles(resolve('public/samples/wind'))
  await expect(page.locator('.sheet.ok img')).toBeVisible()
  await expect(button(page,'分享漫画')).toHaveCount(0)
  await button(page,'阅读设置').click()
  await button(page,'导出发布包').click()
  await page.getByRole('checkbox',{name:/海风邮局/}).check()
  await page.getByLabel('第 1 话页码',{exact:true}).fill('2')
  await page.getByRole('checkbox',{name:'English 译图'}).check()
  await page.getByRole('dialog').getByText('漫画明信片（可选）').click()
  const original=page.getByLabel('第 1 话 原图明信片页码')
  const english=page.getByLabel('第 1 话 English译图明信片页码')
  await expect(original).toHaveValue('')
  await expect(english).toHaveValue('')
  await original.fill('1')
  await button(page,'核对发布内容').click()
  await expect(page.getByRole('alert')).toContainText('署名')
  await page.getByLabel('作者（可选）').fill('笔名')
  await button(page,'核对发布内容').click()
  await expect(page.getByRole('alert')).toContainText('没有选中')
  await original.fill('')
  await english.fill('2')
  await button(page,'核对发布内容').click()
  await expect(page.getByText(/第 1 话第 1 页（en 译图）/)).toBeVisible()
  const [download]=await Promise.all([page.waitForEvent('download'),button(page,'下载 ZIP').click()])
  const contents=unzipSync(readFileSync(await download.path()))
  const data=JSON.parse(new TextDecoder().decode(contents['comic.json']))
  const art=data.chapters[0].pages[0]
  expect(art.postcard).toBeUndefined()
  expect(art.translations.en.postcard).toBe(true)
  expect(data.author).toBe('笔名')
})
