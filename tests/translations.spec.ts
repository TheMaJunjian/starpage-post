import {liteAsset} from './liteAsset.ts'
import {test, expect, type Page} from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button',{name,exact:true})
const lang = (page: Page, name: RegExp) => page.getByRole('dialog').getByRole('button',{name})
const panel = (page: Page) => page.getByRole('complementary',{name:'逐页译文'})
const picture = (page: Page) => page.locator('.sheet.ok img')

test('language buttons on the book details lead straight to the matching edition', async ({page})=>{
  await page.goto('./')
  await button(page,'风的来信 详情').click()
  await lang(page,/English/).click()
  await expect(panel(page)).toContainText('Xiaoman delivers mail')
  await expect(page).toHaveURL(/sample=wind&ch=1&page=1&lang=en&images=0$/)
  await button(page,'返回书城').click()
  await button(page,'风的来信 详情').click()
  await lang(page,/日本語/).click()
  await expect(panel(page)).toContainText('小満は島で手紙を配っている。')
})

test('image-only languages start on translated artwork and keep a deliberate switch to the original',async ({page})=>{
  const headers={'Access-Control-Allow-Origin':'*'}
  await page.route('https://raw.githubusercontent.com/**',route=>route.request().url().endsWith('comic.json') ?
    route.fulfill({headers,json:{title:'译图',chapters:[{pages:[{src:'original.webp',translations:{fr:{src:'fr.webp'}}}]}]}}) :
    route.fulfill({headers,path:'public/samples/wind/ch01/001.webp'}))
  await page.goto('./?repo=test/translated&lang=fr')
  await expect(picture(page)).toHaveAttribute('src',/fr\.webp$/)
  await button(page,'原图').click()
  await expect(page).toHaveURL(/lang=fr&images=0$/)
  await page.reload()
  await expect(picture(page)).toHaveAttribute('src',/original\.webp$/)
  await button(page,'译图').click()
  await expect(picture(page)).toHaveAttribute('src',/fr\.webp$/)
})

test('page text and translated art follow navigation, share links, history and chapter changes', async ({page})=>{
  await page.goto('./?sample=wind&ch=1&page=1')
  await expect(picture(page)).toBeVisible()
  await page.keyboard.press('t')
  await expect(lang(page,/English/)).toContainText('6 页译文 · 6 页译图')
  await lang(page,/English/).click()
  await expect(panel(page)).toContainText('Xiaoman delivers mail on an island.')
  await expect(panel(page)).toContainText('小满在海岛上送信。')
  await expect(button(page,'原图')).toHaveAttribute('aria-pressed','true')
  await expect(picture(page)).toHaveAttribute('lang','zh-Hans')
  await button(page,'译图').click()
  await expect(picture(page)).toHaveAttribute('src',liteAsset('wind','translations/en/ch01/001.webp'))
  await expect(picture(page)).toHaveAttribute('lang','en')
  await button(page,'下一页').click()
  await expect(panel(page)).toContainText('To me, ten years ago')
  await expect(picture(page)).toHaveAttribute('src',liteAsset('wind','translations/en/ch01/002.webp'))
  await button(page,'分享漫画').click()
  const link = page.getByLabel('阅读链接')
  await expect(link).toHaveValue(/sample=wind&ch=1&page=2&lang=en&images=1&quality=lite$/)
  await button(page,'从头阅读').click()
  await expect(link).toHaveValue(/ch=1&page=1&lang=en&images=1&quality=lite$/)
  await button(page,'关闭').click()
  await page.reload()
  await expect(picture(page)).toHaveAttribute('src',liteAsset('wind','translations/en/ch01/002.webp'))
  await button(page,'返回书架').click()
  await expect(page.locator('.book .progress-tag')).toHaveText('第 1 话 · 第 2 页')
  await button(page,'风的来信').click()
  await expect(picture(page)).toHaveAttribute('src',liteAsset('wind','translations/en/ch01/002.webp'))
  await button(page,'原图').click()
  await expect(picture(page)).toHaveAttribute('lang','zh-Hans')
  await panel(page).getByRole('button',{name:/选择翻译语言/}).click()
  await lang(page,/日本語/).click()
  await expect(panel(page)).toContainText('十年前の私へ')
  await expect(button(page,'译图')).toHaveCount(0)
  await expect(page).toHaveURL(/page=2&lang=ja&images=0$/)
  await button(page,'下一页').click()
  await expect(page).toHaveURL(/ch=2&page=1&lang=ja&images=0$/)
  await expect(panel(page).locator('[lang=ja][dir=auto]')).toBeVisible()
  await button(page,'关闭翻译').click()
  await expect(panel(page)).toHaveCount(0)
  await expect(page).toHaveURL(/ch=2&page=1$/)
})

test('unavailable art falls back to the original, can be retried and does not hide text', async ({page})=>{
  let broken=true
  const headers = {'Access-Control-Allow-Origin':'*'}
  await page.route('https://raw.githubusercontent.com/**',route=>{
    const url=route.request().url()
    if(url.endsWith('comic.json')) return route.fulfill({headers,json:{
      title:'部分翻译',language:'zh-Hans',chapters:[{pages:[
        {src:'01.webp',text:'嗨',translations:{en:{src:'eng.webp',text:'Hi!'}}},'02.webp',
        {src:'03.webp',translations:{en:{src:'eng.webp'}}},
      ]}],
    }})
    if(url.includes('eng.webp') && broken) return route.fulfill({headers,status:404,body:''})
    return route.fulfill({headers,path:'public/samples/wind/ch01/001.webp'})
  })
  await page.goto('./?repo=demo/partial&lang=en&images=1')
  await expect(panel(page)).toContainText('已显示原图')
  await expect(panel(page)).toContainText('Hi!')
  await expect(picture(page)).toHaveAttribute('src',/01.webp$/)
  broken=false
  await button(page,'重试译图').click()
  await expect(picture(page)).toHaveAttribute('src',/eng\.webp/)
  await button(page,'下一页').click()
  await expect(panel(page)).toContainText('本页暂无翻译')
  await expect(picture(page)).toHaveAttribute('src',/02.webp$/)
  await button(page,'下一页').click()
  await expect(panel(page)).toContainText('作者提供的译图')
  await expect(picture(page)).toHaveAttribute('src',/eng\.webp/)
})

test('an untranslated comic explains how to prepare translations without contacting a translation provider',async ({page})=>{
  const headers={'Access-Control-Allow-Origin':'*'}
  const hosts = new Set<string>()
  page.on('request', r=>hosts.add(new URL(r.url()).host))
  await page.route('https://raw.githubusercontent.com/**',route=>route.request().url().endsWith('comic.json') ?
    route.fulfill({headers,json:{title:'无翻译',chapters:[{pages:['01.webp']}]}}) :
    route.fulfill({headers,path:'public/samples/wind/ch01/001.webp'}))
  await page.goto('./?repo=demo/original&ch=1&page=1&lang=xx&images=1')
  await expect(picture(page)).toBeVisible()
  await expect(page).toHaveURL(/page=1$/)
  await button(page,'漫画翻译').click()
  await expect(page.getByRole('dialog')).toContainText('还没有')
  await expect(page.getByLabel('翻译提示词',{exact:true})).toHaveValue(/不要更改原图/)
  expect([...hosts].filter(host=>host && host!==new URL(page.url()).host && host!=='raw.githubusercontent.com')).toEqual([])
})

test('the same line in a long translated strip survives rotation, zoom and artwork swaps',async ({page})=>{
  const headers={'Access-Control-Allow-Origin':'*'}
  await page.route('https://raw.githubusercontent.com/**',route=>route.request().url().endsWith('comic.json') ?
    route.fulfill({headers,json:{title:'长篇连载',mode:'scroll',chapters:[{
      pages:Array.from({length:150},(_,i)=>({src:i+'.webp',
        translations:{en:{text:'Panel '+(i+1),src:'en/'+i+'.webp'}}})),
    }]}}) : route.fulfill({headers,path:'public/samples/wind/ch01/001.webp'}))
  await page.setViewportSize({width:1040,height:800})
  await page.goto('./?repo=test/strip&ch=1&page=86&lang=en')
  const sheet=page.locator('.sheet.ok[data-page="85"]')
  const repaint=()=>page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  const readingLine=()=>sheet.evaluate(el=>{
    const view=el.closest('.viewport')!.getBoundingClientRect()
    const image=el.getBoundingClientRect()
    return (view.top + view.height*0.42 - image.top)/image.height
  })
  await expect(sheet).toBeInViewport()
  await sheet.evaluate(el=>{
    const view=el.closest('.viewport')!
    view.scrollTop=(el as HTMLElement).offsetTop + el.clientHeight*0.62 - view.clientHeight*0.42
  })
  await repaint()
  await expect.poll(readingLine).toBeCloseTo(0.62,2)
  for(const [width,height] of [[390,800],[844,390],[390,800],[1040,800]]) {
    await page.setViewportSize({width,height})
    await repaint()
    await expect(sheet).toBeInViewport()
    await expect.poll(readingLine).toBeCloseTo(0.62,2)
    await expect(panel(page)).toContainText('Panel 86')
  }
  await button(page,'放大').click()
  await repaint()
  await expect.poll(readingLine).toBeCloseTo(0.62,2)
  await button(page,'译图').click()
  await expect(sheet.locator('img')).toHaveAttribute('src',/en\/85\.webp$/)
  await expect.poll(readingLine).toBeCloseTo(0.62,2)
  await expect(page).toHaveURL(/page=86&lang=en&images=1$/)
})

test('phone layout follows scrolling and preserves translated page selection on mode changes',async ({page})=>{
  await page.setViewportSize({width:360,height:800})
  await page.goto('./?sample=wind&ch=1&page=2&lang=en')
  await expect(panel(page)).toContainText('To me, ten years ago')
  await button(page,'切换条漫模式').click()
  await expect(page.locator('.sheet.ok[data-page="1"] img')).toBeInViewport()
  await button(page,'译图').click()
  await expect(page.locator('.sheet.ok[data-page="1"] img')).toHaveAttribute('src',liteAsset('wind','translations/en/ch01/002.webp'))
  await expect(page.locator('.sheet.ok[data-page="1"] img')).toBeInViewport()
  await page.locator('.viewport').evaluate(e=>e.scrollTo(0,0))
  await expect(panel(page)).toContainText('Xiaoman delivers mail')
  await expect(page).toHaveURL(/page=1&lang=en&images=1$/)
  await button(page,'切换翻页模式').click()
  await expect(picture(page)).toHaveAttribute('src',liteAsset('wind','translations/en/ch01/001.webp'))
  for (const width of [320,375,414,610,768,1024,1280]) {
    await page.setViewportSize({width,height:800})
    await expect(panel(page)).toBeInViewport()
    await expect(button(page,'关闭翻译')).toBeInViewport()
    await expect(picture(page)).toBeInViewport()
    expect(await page.locator('body').evaluate(el=>el.scrollWidth)).toBeLessThanOrEqual(width)
  }
})
