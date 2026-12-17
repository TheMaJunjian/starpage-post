import {expect,test,type Page} from '@playwright/test'
import {resolve} from 'node:path'
import sharp from 'sharp'

test.use({hasTouch:true,viewport:{width:390,height:844}})
const base='./?sample=ferry&ch=1&page=1&focus='
const start=base+'spotlight&cue=dusk'
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const frame=(page:Page)=>page.locator('.guided-frame')
const query=(page:Page)=>new URL(page.url()).searchParams
const ready=async(page:Page,id:string)=>{
  await expect(page.locator('.spotlight-window')).toBeVisible()
  await expect.poll(()=>[query(page).get('focus'),query(page).get('cue')]).toEqual(['spotlight',id])
}
const tapPanel=async(page:Page,id:string)=>{
  const region=page.locator(query(page).get('cue')===id?'.spotlight-window':'[data-panel="'+id+'"]')
  const r=(await region.boundingBox())!
  await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2)
}
const mask=async(page:Page,name:string)=>{
  await button(page,'阅读设置').tap()
  await page.getByRole('group',{name:'整页聚焦'}).getByRole('button',{name}).tap()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

test('whole page keeps its composition, a tap can jump or advance, and the paused line survives sharing and reload',async({page})=>{
  await page.goto(base+'page&cue=invite&line=together&pace=art&phase=before')
  await expect(page.locator('.sheet.ok img')).toBeVisible()
  const art=await page.locator('.sheet.ok img').evaluate((img:HTMLImageElement)=>{
    const box=img.getBoundingClientRect(),fit=Math.min(box.width/img.naturalWidth,box.height/img.naturalHeight)
    return {w:fit*img.naturalWidth,h:fit*img.naturalHeight}
  })
  await button(page,'整页聚焦').tap()
  await ready(page,'invite')
  const original=(await frame(page).boundingBox())!
  expect(Math.abs(original.width-art.w)).toBeLessThan(1)
  expect(Math.abs(original.height-art.h)).toBeLessThan(1)
  await expect(page.locator('.guided-rail,.speech-words')).toHaveCount(0)
  await expect(button(page,'整页')).toHaveAttribute('aria-pressed','true')
  await button(page,'分享漫画').tap()
  const link=new URL(await page.getByLabel('阅读链接',{exact:true}).inputValue())
  expect(Object.fromEntries(link.searchParams)).toMatchObject({focus:'spotlight',cue:'invite',line:'together',pace:'art',phase:'before'})
  await page.goto('./'+link.search)
  await ready(page,'invite')
  await button(page,'逐句跟读').tap()
  await expect(page.locator('.art-state')).toHaveText('开场原画')
  await button(page,'整页').tap()
  await button(page,'整页聚焦').tap()
  await tapPanel(page,'dusk')
  await ready(page,'dusk')
  expect(query(page).has('line')).toBe(false)
  expect(query(page).has('phase')).toBe(false)
  await expect(button(page,'上一话')).toBeDisabled()
  await tapPanel(page,'dusk')
  await ready(page,'hesitate')
  expect(await frame(page).boundingBox()).toEqual(original)
  await page.reload()
  await ready(page,'hesitate')
  await button(page,'逐格').tap()
  await expect(page.locator('.guided-panel[aria-current]')).toHaveText('第 2 格')
  await mask(page,'柔雾')
  await ready(page,'hesitate')
  await button(page,'退出聚焦').tap()
  await expect(page.locator('.sheet.ok')).toBeVisible()
  await expect(page.locator('.spotlight-mask')).toHaveCount(0)
  expect(query(page).get('cue')).toBe('hesitate')
})

test('only the selected panel stays sharp, solid hides the rest and no other image is loaded between panels',async({page})=>{
  const seen:string[]=[]
  page.on('request',req=>{if(req.resourceType()==='image'&&req.url().includes('/ferry/'))seen.push(req.url())})
  await page.goto(start+'&quality=lite')
  await ready(page,'dusk')
  await expect(page.locator('.guided-page')).toHaveAttribute('src',/\/lite\/ferry\//)
  await page.mouse.move(0,0)
  // Measure the same interior of panel one across states, away from all edges.
  const bounds=(await page.locator('.spotlight-window').boundingBox())!
  const clip={x:Math.ceil(bounds.x)+12,y:Math.ceil(bounds.y)+12,width:Math.floor(bounds.width)-24,height:Math.floor(bounds.height)-24}
  async function sample() {
    const pixels=await sharp(await page.screenshot({clip})).greyscale().raw().toBuffer()
    let edges=0
    for (let i=1;i<pixels.length;i++) if (i%clip.width) edges+=Math.abs(pixels[i]-pixels[i-1])
    return {pixels,detail:edges/pixels.length}
  }
  const clear=await sample()
  await button(page,'下一格').tap()
  await ready(page,'hesitate')
  const fog=await sample()
  expect(clear.detail).toBeGreaterThan(5)
  expect(fog.detail).toBeLessThan(clear.detail*.25)
  await mask(page,'遮住')
  await expect(page.locator('.spotlight-mask')).toHaveClass(/solid/)
  expect((await sample()).detail).toBeLessThan(.1)
  await tapPanel(page,'dusk')
  await ready(page,'dusk')
  // A separate compositor pass can round a few channel values differently.
  // Compare the entire interior with a small sub-pixel tolerance.
  const restored=await sample()
  let delta=0
  for (let i=0;i<clear.pixels.length;i++) delta+=Math.abs(clear.pixels[i]-restored.pixels[i])
  expect(delta/clear.pixels.length).toBeLessThan(.1)
  expect(Math.abs(restored.detail-clear.detail)).toBeLessThan(.1)
  expect(seen).toHaveLength(1)
  await page.reload()
  await ready(page,'dusk')
  await expect(page.locator('.spotlight-mask')).toHaveClass(/solid/)
  await page.keyboard.press('End')
  await ready(page,'invite')
  await page.keyboard.press('Home')
  await ready(page,'dusk')
  await page.keyboard.press('Escape')
  await expect(page.locator('.sheet.ok')).toBeVisible()
})

test('translations follow just the current panel and an unmarked chapter returns to full page',async({page})=>{
  await page.goto(start+'&lang=en&images=0')
  await ready(page,'dusk')
  const caption=page.getByRole('complementary',{name:'本格译文'})
  await expect(caption).toContainText('Why are you still here?')
  await expect(caption).not.toContainText('I changed my ticket.')
  const box=await frame(page).boundingBox()
  await page.keyboard.press('ArrowRight')
  await ready(page,'hesitate')
  await expect(caption).toContainText('I changed my ticket.')
  await expect(caption).not.toContainText('Tomorrow morning.')
  await button(page,'下一格').tap()
  await ready(page,'invite')
  await expect(caption).toContainText('Tomorrow morning.')
  expect(await frame(page).boundingBox()).toEqual(box)
  await button(page,'下一话').tap()
  await expect(page.locator('.sheet.ok')).toBeVisible()
  await expect(button(page,'整页聚焦')).toHaveCount(0)
  await button(page,'阅读设置').tap()
  await expect(page.getByRole('group',{name:'整页聚焦'})).toHaveCount(0)
  await button(page,'关闭').tap()
  await page.keyboard.press('ArrowLeft')
  await ready(page,'invite')
})

test('a remote page uses the supplied order, filters sign hot spots and never reveals an unlinked translation',async({page})=>{
  const remote='https://raw.githubusercontent.com/owner/book/main/'
  const art={src:'sheet.webp',panels:[
    {id:'right',rect:[.5,0,.5,1]}, {id:'left',rect:[0,0,.5,1]},
  ],sceneText:[
    {id:'exit',text:'出口',kind:'sign',rect:[.65,.3,.2,.2]},
    {id:'ticket',text:'终点',kind:'ticket',rect:[.1,.3,.2,.2]},
  ],translations:{en:{text:'This is a full page spoiler.',sceneText:{exit:'Exit',ticket:'Last stop'}}}}
  const book={version:1,title:'乘船',author:'作者',direction:'rtl',chapters:[{pages:[art,{...art,src:'another.webp'}]}]}
  await page.route(remote+'**',r=>r.request().url().endsWith('comic.json')?
    r.fulfill({json:book,headers:{'access-control-allow-origin':'*'}}):
    r.fulfill({path:resolve('public/samples/ferry/pier.webp'),contentType:'image/webp'}))
  await page.goto('./?repo=owner/book&ref=main&ch=1&page=1&focus=spotlight')
  await ready(page,'right')
  await button(page,'漫画翻译').tap()
  await page.getByRole('button',{name:/English/}).tap()
  await expect(page.locator('.spotlight-caption')).toContainText('退出聚焦')
  await expect(page.getByText(/full page spoiler/)).toHaveCount(0)
  await expect(page.locator('.scene-hit')).toHaveCount(1)
  await expect(page.locator('.scene-hit')).toHaveAttribute('data-scene','exit')
  await page.locator('.scene-hit').tap()
  const dialog=page.getByRole('dialog',{name:'画内文字',exact:true})
  await expect(dialog).toContainText('Exit')
  await expect(dialog).not.toContainText('终点')
  await button(page,'关闭').tap()
  await ready(page,'right')
  await page.keyboard.press('ArrowLeft')
  await ready(page,'left')
  await expect(page.locator('.scene-hit')).toHaveAttribute('data-scene','ticket')
  await button(page,'下一页').tap()
  await ready(page,'right')
  expect(query(page).get('page')).toBe('2')
  await button(page,'上一页').tap()
  await ready(page,'left')
  expect(query(page).get('page')).toBe('1')
  await button(page,'整页').tap()
  await expect(page.locator('.sheet.ok')).toBeVisible()
  await expect(page.getByText(/full page spoiler/)).toBeVisible()
})

test('the spotlight fits compact portrait and landscape, swipes advance once and the settings can dismiss it',async({page,browserName})=>{
  await page.goto(start)
  await ready(page,'dusk')
  for(const [width,height] of [[300,568],[320,568],[390,844],[568,320],[740,360],[820,390],[1220,760]]) {
    await page.setViewportSize({width,height})
    await expect(frame(page)).toBeInViewport({ratio:.98})
    await expect(button(page,'退出聚焦')).toBeInViewport({ratio:.98})
    await expect(button(page,'下一格')).toBeInViewport({ratio:.98})
    const overlap=await page.locator('.reader-top,.reader-bar,.spotlight-bar nav,.spotlight-bar nav > *,.reading-modes')
      .evaluateAll(els=>els.filter(el=>el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1).map(el=>el.className))
    expect(overlap,width+'x'+height).toEqual([])
    const rect=await frame(page).boundingBox(),hole=await page.locator('.spotlight-window').boundingBox()
    expect(Math.abs(hole!.width/rect!.width-.955)).toBeLessThan(.002)
    expect(Math.abs((hole!.y-rect!.y)/rect!.height-.011364)).toBeLessThan(.002)
  }
  await page.setViewportSize({width:320,height:568})
  if (browserName==='chromium') {
    // A mouse drag cannot reproduce a browser consuming the tap after a fling.
    const session=await page.context().newCDPSession(page)
    for (let i=0;i<=6;i++) await session.send('Input.dispatchTouchEvent',{
      type:i?'touchMove':'touchStart',touchPoints:[{x:238-i*25,y:235,id:1}],
    })
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await session.detach()
  } else {
    await page.mouse.move(238,235)
    await page.mouse.down()
    await page.mouse.move(85,238,{steps:5})
    await page.mouse.up()
  }
  await ready(page,'hesitate')
  await mask(page,'关闭整页聚焦')
  await expect(page.locator('.sheet.ok')).toBeVisible()
  await button(page,'整页聚焦').tap()
  await ready(page,'hesitate')
})
