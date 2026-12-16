import {expect,test,type Page} from '@playwright/test'
import {readFileSync} from 'node:fs'

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const click=(page:Page,name:string)=>button(page,name).click()
const sample=JSON.parse(readFileSync('public/samples/fog/comic.json','utf8'))

test('preview channel excludes regular comics and keeps the release filter on reload and return',async({page})=>{
  await page.goto('./')
  await click(page,'漫画')
  await expect(page.locator('.book')).toHaveCount(6)
  await expect(page.locator('.book-release')).toHaveCount(0)
  await click(page,'预告')
  await expect(page).toHaveURL(/\?format=preview$/)
  await expect(button(page,'漫画预告')).toHaveAttribute('aria-current','page')
  await expect(button(page,'预告')).toHaveAttribute('aria-pressed','true')
  await expect(page.locator('.hero')).toHaveCount(0)
  await expect(page.locator('.book')).toHaveCount(1)
  await expect(page.locator('.book-info .book-release')).toHaveText('概念预告 · 暂无正片')
  await expect(page.locator('.cover-link')).toHaveText('')
  await expect(page.locator('.cover-link img')).toHaveCSS('object-fit','contain')
  for(const status of ['已上映','未上映','待确认']) {
    await click(page,status)
    await expect(page.locator('.book')).toHaveCount(0)
    await expect(page.locator('.empty')).toContainText('没有符合条件的预告')
  }
  await click(page,'查看全部预告')
  await expect(button(page,'预告')).toHaveAttribute('aria-pressed','true')
  await click(page,'概念预告')
  await page.getByLabel('影片题材').selectOption('悬疑')
  await page.getByLabel('翻译语言').selectOption('en')
  const url=page.url()
  expect(url).toContain('format=preview&release=concept&translation=en')
  await page.reload()
  await expect(button(page,'概念预告')).toHaveAttribute('aria-pressed','true')
  await page.locator('.cover-link').click()
  await expect(page.locator('.film-release')).toHaveText('概念预告 · 暂无正片')
  await page.goBack()
  await expect(page).toHaveURL(url)
  await expect(button(page,'概念预告')).toHaveAttribute('aria-pressed','true')
  await expect(page.getByLabel('影片题材')).toHaveValue('悬疑')
  await click(page,'重置筛选')
  await expect(page).toHaveURL(/\?format=preview$/)
  await click(page,'小说')
  await expect(page).toHaveURL(/\?format=novel$/)
  await expect(button(page,'书城')).toHaveAttribute('aria-current','page')
  await expect(page.locator('.book')).toHaveCount(2)
  await page.goBack()
  await expect(button(page,'预告')).toHaveAttribute('aria-pressed','true')
})

test('the creator prompt includes only the release fields chosen for the current film',async({page})=>{
  await page.goto('./?format=preview')
  await click(page,'发布漫画预告')
  await page.getByLabel('发布身份').selectOption('original')
  await page.getByLabel('上映状态').selectOption('upcoming')
  await page.getByLabel('上映地区').fill('中国大陆')
  await page.getByLabel('预计上映日期').fill('2096-02-29')
  await page.getByLabel('广告声明').selectOption('非广告')
  await page.getByText('查看本次完整提示词').click()
  const settings=async()=>{
    const value=await page.getByLabel('漫画预告提示词',{exact:true}).inputValue()
    return JSON.parse(value.slice(value.indexOf('{'),value.indexOf('\n\n')))
  }
  expect((await settings()).上映资料).toEqual({releaseStatus:'upcoming',releaseDate:'2096-02-29',releaseRegion:'中国大陆'})
  await page.getByLabel('上映状态').selectOption('released')
  expect((await settings()).上映资料).toEqual({releaseStatus:'released',releaseRegion:'中国大陆'})
  await page.getByLabel('发布身份').selectOption('fictional')
  await expect(page.getByLabel('上映状态')).toHaveCount(0)
  expect((await settings()).上映资料).toBeUndefined()
  expect((await settings()).上映状态).toContain('暂无正片')
  await page.getByLabel('发布身份').selectOption('independent')
  await expect(page.getByLabel('上映状态')).toHaveValue('')
  expect((await settings()).上映资料).toBeUndefined()
})

test('a preview may be unreleased without being an ad, and an old real film stays unconfirmed',async({page})=>{
  await page.route('https://raw.githubusercontent.com/**',route=>{
    const url=new URL(route.request().url())
    const headers={'Access-Control-Allow-Origin':'*'}
    if (url.pathname.endsWith('poster.webp')) return route.fulfill({headers,path:'public/samples/fog/poster.webp'})
    if (!url.pathname.endsWith('comic.json')) return route.abort()
    const plan=url.pathname.includes('/new/')?{releaseStatus:'upcoming',releaseDate:'2099-09-01',releaseRegion:'中国大陆'}:{}
    return route.fulfill({headers,json:{...sample,trailer:{...sample.trailer,kind:'independent',ad:false,...plan}}})
  })
  await page.goto('./?repo=studio/new')
  await expect(page.locator('.film-release')).toHaveText('未上映 · 中国大陆 · 预计 2099-09-01')
  await expect(page.locator('.film-kicker')).not.toContainText('广告')
  await click(page,'分享漫画预告')
  await expect(page.getByLabel('推荐语和链接')).toHaveValue(/未上映 · 中国大陆 · 预计 2099-09-01/)
  await page.goto('./?repo=studio/old')
  await expect(page.locator('.film-release')).toHaveText('上映状态待确认')
  await click(page,'书架')
  await page.reload()
  await expect(page.locator('.book-release')).toHaveCount(2)
  await page.getByRole('searchbox').fill('未上映')
  await expect(page.locator('.book')).toHaveCount(1)
  await expect(page.locator('.book-release')).toContainText('预计 2099-09-01')
  await click(page,'漫画预告')
  await expect(page.locator('.book-release')).toHaveText('概念预告 · 暂无正片')
})

test('channel controls fit at compact widths and never cover the poster',async({page})=>{
  await page.goto('./?format=preview')
  await expect(page.locator('.wide-cover')).toBeVisible()
  for (const layout of ['网格视图','列表视图']) {
    await click(page,layout)
    for (const width of [300,320,375,376,386,390,450,516,641,740,741,1024,1366]) {
      await page.setViewportSize({width,height:800})
      const clear=await page.evaluate(()=>{
        const box=(s:string)=>document.querySelector(s)!.getBoundingClientRect()
        const art=box('.cover-link')
        const release=box('.book-release')
        return document.documentElement.scrollWidth<=innerWidth && box('.media-tabs').right<=box('.search').left &&
          (release.top>=art.bottom || release.left>=art.right)
      })
      expect(clear,layout+' '+width).toBe(true)
    }
    if(layout==='网格视图') await click(page,'切换深色模式')
  }
})
