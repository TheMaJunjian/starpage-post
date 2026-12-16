import {test,expect,type Page} from '@playwright/test'

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})

// Check the rendered rectangles too. A sibling positioned over a cover is still an obstruction.
async function clearCovers(page:Page) {
  const cards=page.locator('.book')
  await expect(cards.first()).toBeVisible()
  expect(new Set(await cards.locator('.book-kind').allTextContents())).toEqual(new Set(['漫画','小说','预告']))
  const problems=await cards.evaluateAll(books=>{
    const issues:string[]=[]
    for (const book of books) {
      const link=book.querySelector('.cover-link')!
      const image=link.querySelector('img')!
      const rect=image.getBoundingClientRect()
      const title=image.alt
      if (link.textContent || getComputedStyle(image).objectFit!=='contain' || getComputedStyle(image).transform!=='none')
        issues.push(title+' cropped or labelled')
      for (const marker of ['::before','::after']) {
        if (getComputedStyle(link,marker).content!=='none') issues.push(title+marker)
      }
      for (const el of book.querySelectorAll('*')) {
        if (el===link || el===image || +getComputedStyle(el).zIndex<0) continue
        const r=el.getBoundingClientRect()
        if (r.width && r.height && r.right>rect.left && r.left<rect.right && r.bottom>rect.top && r.top<rect.bottom)
          issues.push(title+' overlaps '+el.tagName+'.'+el.getAttribute('class'))
      }
    }
    return issues
  })
  expect(problems).toEqual([])
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
}

for (const width of [320,390,1366]) {
  test('cover art stays clear in both catalog layouts at '+width+'px',async({page})=>{
    await page.setViewportSize({width,height:850})
    await page.goto('./')
    await expect(page.locator('.hero-nav')).toBeVisible()
    expect(await page.evaluate(()=>document.querySelector('.hero-nav')!.getBoundingClientRect().top >=
      document.querySelector('.hero')!.getBoundingClientRect().bottom)).toBe(true)
    await button(page,'收藏「借星人」').click()
    await expect(button(page,'取消收藏「借星人」')).toHaveAttribute('aria-pressed','true')
    await page.locator('.cover-link').first().hover()
    await clearCovers(page)
    await button(page,'列表视图').click()
    await clearCovers(page)
    const poster=page.locator('.book').filter({hasText:'雾里多了一站'}).locator('.cover-link')
    await poster.scrollIntoViewIfNeeded()
    await expect.poll(()=>poster.locator('img').evaluate((img:HTMLImageElement)=>img.naturalWidth>img.naturalHeight)).toBe(true)
    await poster.click()
    await expect(page.locator('.film-intro h1')).toHaveText('雾里多了一站')
  })
}

test('saved books and reading progress stay off the art on the shelf and in history',async({page})=>{
  await page.goto('./?sample=wind&ch=1&page=2')
  await expect(page.locator('.sheet.ok')).toBeVisible()
  await page.goto('./?sample=fog&ch=1&page=1')
  await expect(page.locator('.sheet.ok')).toBeVisible()
  await page.goto('./?sample=stars')
  await expect(page.locator('.novel-prose')).toBeVisible()
  await button(page,'收藏小说').click()
  await page.goto('./?view=shelf')
  await expect(page.locator('.book-info .progress-tag')).toHaveCount(3)
  await expect(page.locator('.book-info .card-save[aria-pressed="true"]')).toHaveCount(1)
  await clearCovers(page)
  await button(page,'切换深色模式').click()
  await page.setViewportSize({width:320,height:760})
  await button(page,'列表视图').click()
  await clearCovers(page)
  await button(page,'阅读历史').click()
  await expect(page.locator('.book-info .progress-tag')).toHaveCount(3)
  await clearCovers(page)
  await button(page,'网格视图').click()
  await clearCovers(page)
  await button(page,'借星人 详情').click()
  await expect(page.locator('.info-cover img')).toHaveCSS('object-fit','contain')
})
