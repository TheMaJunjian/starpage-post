import { test, expect, type Page } from '@playwright/test'

const ferry = './?sample=ferry&ch=1&page=1'
const button = (page:Page, name:string) => page.getByRole('button', {name,exact:true})
const modes = (page:Page) => page.getByRole('group',{name:'漫画阅读方式'})
const labels = ['整页','逐格','旁读','逐句跟读']
const cue = (page:Page, id:string) => expect.poll(()=>new URL(page.url()).searchParams.get('cue')).toBe(id)

test.use({hasTouch:true,viewport:{width:390,height:844}})

test('full page keeps the same visible mode buttons and the exact line, even after hiding the toolbar',async({page})=>{
  await page.goto(ferry+'&focus=linked&cue=when')
  const words=page.locator('.speech-words')
  await expect(words).toHaveText('改到什么时候？')
  const group=modes(page)
  await expect(group.getByRole('button')).toHaveText(labels)
  const start=await group.boundingBox()
  await button(page,'整页').tap()
  await expect(page.locator('.sheet.ok img')).toBeVisible()
  await expect(group.getByRole('button')).toHaveText(labels)
  await expect(button(page,'整页')).toHaveAttribute('aria-pressed','true')
  expect(await group.boundingBox()).toEqual(start)
  expect(new URL(page.url()).searchParams.get('line')).toBe('when')
  await page.locator('.viewport').tap()
  await expect(group).toBeHidden()
  await expect(button(page,'显示工具栏')).toHaveText('工具栏')
  await button(page,'显示工具栏').tap()
  await button(page,'逐格').tap()
  await cue(page,'hesitate')
  await expect(page.locator('.guided-panel[aria-current]')).toHaveText('第 2 格')
  await button(page,'旁读').tap()
  await expect(words).toHaveText('改到什么时候？')
  await button(page,'整页').tap()
  await page.reload()
  await button(page,'逐句跟读').tap()
  await expect(words).toHaveText('改到什么时候？')
  await cue(page,'when')
  await expect(group.locator('[aria-pressed=true]')).toHaveText('逐句跟读')
  await button(page,'下一格').tap()
  await cue(page,'together')
})

test('mobile navigation fits short landscape and narrow portrait screens without shrinking the artwork behind controls',async({page})=>{
  await page.goto(ferry+'&focus=dialogue&cue=together')
  await button(page,'分层视差').tap()
  await expect(page.locator('.guided-layer')).toHaveCount(2)
  const frame=page.locator('.guided-frame')
  // Layer nodes are mounted before the network images have loaded and set the frame ratio.
  await expect(frame).toBeVisible()
  for(const [width,height] of [[300,568],[320,568],[375,667],[390,844],[430,932],[568,320],[640,360],[740,360],[844,390]]){
    await page.setViewportSize({width,height})
    await expect(frame).toBeInViewport({ratio:.98})
    expect((await frame.boundingBox())!.height).toBeGreaterThan(120)
    expect(await page.locator('.reader-bar').evaluate(e=>e.getBoundingClientRect().height)).toBeLessThanOrEqual(60)
    const bounds=await modes(page).locator('button').evaluateAll(els=>els.map(b=>b.getBoundingClientRect().toJSON()))
    expect(bounds).toHaveLength(4)
    for(const [i,r] of bounds.entries()){
      expect(r.width).toBeGreaterThanOrEqual(44)
      expect(r.height).toBeGreaterThanOrEqual(44)
      expect(r.y).toBe(bounds[0].y)
      expect(r.left).toBeGreaterThanOrEqual(i===0?0:bounds[i-1].right)
      expect(r.right).toBeLessThanOrEqual(width)
    }
    const overlap=await page.locator('.reader-top,.reader-bar,.guided-bar nav,.picture-choices,.reading-modes').evaluateAll(areas=>
      areas.filter(el=>el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1).map(el=>el.className))
    expect(overlap).toEqual([])
    await expect(button(page,'下一话')).toBeInViewport({ratio:.98})
    await expect(button(page,'收藏漫画')).toBeInViewport({ratio:.98})
  }
  await button(page,'下一话').tap()
  await expect(modes(page).getByRole('button')).toHaveText(['整页','旁读'])
  await button(page,'整页').tap()
  await button(page,'旁读').tap()
  await expect(page.locator('.guided-frame')).toBeVisible()
})

test('the full-page link and the settings switcher both restore the same translated line',async({page})=>{
  await page.setViewportSize({width:320,height:568})
  await page.goto(ferry+'&focus=page&cue=dusk&line=why&lang=en&images=0')
  await expect(page.locator('.sheet.ok')).toBeVisible()
  await button(page,'阅读设置').tap()
  const settings=page.getByRole('dialog')
  const controls=settings.getByRole('group',{name:'漫画画面'})
  await expect(controls.getByRole('button')).toHaveText(labels)
  await expect(settings.getByRole('button',{name:'省流版',exact:true})).toBeVisible()
  await controls.getByRole('button',{name:'逐句跟读'}).tap()
  await expect(settings).toHaveCount(0)
  await expect(page.locator('.speech-words')).toHaveText('Why are you still here?')
  await button(page,'整页').tap()
  await button(page,'逐句跟读').tap()
  await expect(page.locator('.speech-words')).toHaveText('Why are you still here?')
  await expect(button(page,'下一格')).toBeVisible()
})

test('regular pages label scrolling and paging in text and scene controls never cover the page turn buttons',async({page})=>{
  await page.goto('./?sample=wind&ch=1&page=2')
  await expect(page.locator('.sheet.ok')).toBeVisible()
  await expect(modes(page)).toHaveCount(0)
  const scroll=button(page,'切换条漫模式')
  await expect(scroll.locator('span')).toBeVisible()
  await expect(scroll).toHaveText('条漫')
  await scroll.tap()
  await expect(page.locator('.strips')).toBeVisible()
  await expect(button(page,'切换翻页模式')).toHaveText('翻页')
  await button(page,'切换翻页模式').tap()
  await expect(button(page,'画内文字，1 处')).toBeVisible()
  for (const width of [300,320,360,365,375,390,410,430]){
    await page.setViewportSize({width,height:740})
    const bar=page.locator('.reader-bar')
    const rects=await bar.locator('button:visible,input:visible').evaluateAll(els=>els.map(b=>b.getBoundingClientRect().toJSON()))
    for(const [i,r] of rects.entries()){
      expect(r.left).toBeGreaterThanOrEqual(i===0?0:rects[i-1].right-.5)
      expect(r.right).toBeLessThanOrEqual(width)
    }
  }
  await button(page,'上一页').tap()
  await expect(page.getByLabel('跳转页码')).toHaveValue('1')
})
