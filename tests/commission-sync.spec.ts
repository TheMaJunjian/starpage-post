// Set GALLERY_URL to the portfolio-gallery base (ending in /) to exercise
// both independently built sites. GitHub posts and replies stay in this fixture.
import {test,expect,type Page} from '@playwright/test'
import {readFileSync} from 'node:fs'
import {api,compose,detailUrl,home,issueUrl,materials,root} from '../src/commission-core.mjs'
import {hall,shareUrl} from '../src/commissions.ts'
import {PUBLIC_URL} from '../src/sources.ts'

const reader='.'+hall
const gallery=process.env.GALLERY_URL
const requests=gallery&&new URL('commissions/',gallery).href
const user={type:'User',login:'Maker',id:570}
const item={user,state:'open',locked:false,comments:0,created_at:'2026-12-19T01:00:00Z'}
const general=compose({title:'独立游戏',domain:'general',kind:'游戏',byline:'',material:materials[0],brief:'工具测试'})
const creative=compose({title:'书页与海',domain:'creative',kind:'漫画',byline:'水手',material:materials[0],brief:'公开的短篇'})
const game={...item,title:general.heading,body:general.body,number:42}
const story={...item,title:creative.heading,body:creative.body,number:43}
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Expose-Headers':'Link'}
const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
async function narrow(p:Page,w=320) {
  await p.setViewportSize({width:w,height:850})
  await p.evaluate(()=>document.fonts.ready)
  expect(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1)
}

test('creative client filters general work and points a direct visitor back to the same gallery thread',async({page:p})=>{
  const visited:string[]=[]
  await p.route(api+'**',r=>{
    const url=r.request().url()
    visited.push(url)
    return r.fulfill({headers,json:url.endsWith('/42')?game:[game,story]})
  })
  await p.goto(reader)
  await expect(p.locator('.co-post')).toHaveCount(1)
  await expect(p.locator('.co-post')).toContainText('书页与海')
  await expect(p.getByRole('link',{name:/浏览全部委托/})).toHaveAttribute('href',home)
  await p.goto(reader+'&issue=42')
  await expect(p.getByRole('alert')).toContainText('通用委托')
  await expect(p.getByRole('link',{name:'在作品广场查看'})).toHaveAttribute('href',detailUrl(42))
  await expect(button(p,'复制接单标记')).toHaveCount(0)
  await expect(p.locator('.co-handoff')).toHaveCount(0)
  expect(visited).toHaveLength(2)
})

if (gallery&&requests) {
  test('two distributed contracts identify the same reviewed core and issue repository',async({request,baseURL})=>{
    const get=async (base:string)=>{
      const r=await request.get(new URL('commissions.json',base).href)
      expect(r.ok()).toBe(true)
      return r.json()
    }
    const [a,b]=await Promise.all([get(baseURL!),get(requests)])
    expect(a.coreSha256).toMatch(/^[a-f0-9]{64}$/)
    expect(b.coreSha256).toBe(a.coreSha256)
    expect(b.repository).toBe(a.repository)
    expect(b.live.issue).toBe(a.live.issue)
    expect(b.actions).toEqual(a.actions)
    expect(b.domains.creative).toEqual(a.kinds)
    expect(b.starpage).toBe(a.hall)
    expect(a.shared).toBe(home+'commissions.json')
  })

  test('gallery homepage keeps the saved list and language, then filters, searches and exports only the selected group',async({page:p})=>{
    const calls:string[]=[]
    await p.route(api+'**',r=>{
      calls.push(r.request().url())
      return r.fulfill({headers,json:[game,story,{...game,pull_request:{}},{...story,title:'收录作品集'}]})
    })
    await p.goto(gallery)
    await narrow(p)
    await p.locator('button[data-save]').first().click()
    await expect(p.locator('#favCount')).toHaveText('1')
    await p.locator('.saved-tab').click()
    await expect(p.locator('button[data-save][aria-pressed=true]').first()).toBeVisible()
    await p.locator('[data-lang]').click()
    await expect(p.locator('.requests-tab')).toHaveText('Requests')
    await expect(p.locator('.join')).toBeVisible()
    expect(calls).toEqual([])
    await p.locator('.requests-tab').click()
    await expect(p.locator('h1')).toHaveText('Requests')
    await expect(p.locator('a.request')).toHaveCount(2)
    await narrow(p)
    await button(p,'中文').click()
    await expect(p.locator('h1')).toHaveText('委托大厅')
    await button(p,'通用委托').click()
    await expect(p.locator('a.request')).toHaveCount(1)
    await expect(p.locator('a.request')).toContainText('独立游戏')
    await p.getByLabel('搜索已加载的委托').fill('#43')
    await expect(p.locator('a.request')).toHaveCount(0)
    await button(p,'创作委托').click()
    await expect(p.locator('a.request')).toContainText('书页与海')
    const [file]=await Promise.all([p.waitForEvent('download'),button(p,'导出结果 JSON').click()])
    const data=JSON.parse(readFileSync(await file.path(),'utf8'))
    expect(data.items).toHaveLength(1)
    expect(data.items[0]).toMatchObject({number:43,post:issueUrl(43),gallery:detailUrl(43),starpage:shareUrl(43)})
    expect(data.untrusted).toBe(true)
    expect(calls).toHaveLength(2)
    await p.locator('#gallery').click()
    await expect(p.locator('#favCount')).toHaveText('1')
    await expect(p.locator('.requests-tab')).toHaveText('委托大厅')
  })

  test('a gallery draft and a creative draft generate one identical thread. Edits invalidate preview and public consent',async({page:p})=>{
    const external:string[]=[]
    await p.route('https://**github.com/**',r=>{external.push(r.request().url());return r.abort()})
    const fill=async (fromGallery:boolean)=>{
      await p.goto(fromGallery?requests+'?new=1':reader+'&new=1')
      await p.getByRole('heading',{level:1}).first().waitFor()
      if(fromGallery) {
        await p.getByLabel('委托范围').selectOption('creative')
        await p.getByLabel('成果类型').selectOption('漫画')
      } else await p.getByLabel('想要的成果').selectOption('漫画')
      await p.getByLabel('标题',{exact:true}).fill('书页与海')
      await p.getByLabel('委托内容').fill('公开的短篇')
      await p.getByLabel(/希望如何署名/).fill('水手')
      const submit=button(p,'生成委托草稿')
      await expect(submit).toBeDisabled()
      await p.getByRole('checkbox').check()
      await submit.click()
      const link=p.getByRole('link',{name:/去 GitHub 确认发帖/})
      await expect(link).toHaveAttribute('href',creative.url)
      await narrow(p)
      await p.getByLabel('委托内容').fill('更新内容')
      await expect(link).toHaveCount(0)
      await expect(submit).toBeDisabled()
    }
    await fill(true)
    await fill(false)
    expect(new URL(creative.url).pathname).toBe(new URL(root+'/new').pathname)
    expect(external).toEqual([])
  })

  test('same thread, paged replies, withdrawal, two deliveries, safe link and locked state in both clients',async({page:p})=>{
    const user2={...user,login:'Helper',id:571}
    const user3={...user,login:'Artist',id:572}
    const rec=(id:number,body:string,actor=user)=>({id,body,user:actor})
    const link='https://github.com/Someone/Stories/blob/main/voice/comic.json'
    const pack='https://example.org/voices/demo.zip'
    const log:string[]=[]
    let locked=false
    const unexpected:string[]=[]
    await p.route('https://example.org/**',r=>{unexpected.push(r.request().url());return r.abort()})
    await p.route('https://**github.com/**',r=>{
      const req=r.request()
      if(req.method()!=='GET'||!req.url().startsWith(api+'/43')){
        unexpected.push(req.url())
        return r.abort()
      }
      log.push(req.url())
      if(req.url()===api+'/43')return r.fulfill({headers,json:{...story,locked,comments:104,body:story.body.replace('公开的短篇','<img src="https://example.org/pixel">')}})
      if(req.url().endsWith('page=1'))return r.fulfill({
        headers:{...headers,Link:'<https://example.org/next>; rel="next"'},
        json:[rec(1,'[接单]'),rec(2,'[接单]',user2),rec(3,'[接单]',user3),rec(4,'[交付] '+link,user3)]
      })
      return r.fulfill({headers,json:[rec(101,'[退出接单]'),rec(102,'[交付] '+pack,user3),rec(103,'[交付] '+pack,user3),rec(104,'[交付] https://example.org/?token=private')]})
    })
    for(const isGallery of [true,false]) {
      const target=isGallery?requests+'?issue=43':reader+'&issue=43'
      locked=false
      await p.goto(target)
      await expect(p.locator('h1')).toHaveText('书页与海')
      await expect(p.locator('main')).toContainText('<img src=')
      await expect(p.locator('a[href="'+issueUrl(43)+'"]').first()).toBeVisible()
      await expect(p.locator('a[href="'+(isGallery?shareUrl(43):detailUrl(43))+'"]').first()).toBeVisible()
      await expect(p.locator('main')).toContainText(isGallery?'接单状态待核对':'接单状态可能有变化')
      await button(p,isGallery?'继续加载回复':'继续加载').click()
      await expect(p.locator('p').filter({hasText:'正在接单'})).toHaveText(/正在接单\s*Helper$/)
      await expect(p.locator(isGallery?'.delivery':'.co-work')).toHaveCount(2)
      await expect(p.locator('a[href="'+pack+'"]')).toHaveCount(1)
      await expect(p.locator('a[href="'+PUBLIC_URL+'?repo=Someone/Stories&ref=main&path=voice"]')).toHaveCount(1)
      await expect(p.locator('main')).not.toContainText('private')
      await p.getByLabel(isGallery?'公开成果链接':'已发布的作品链接').fill(pack)
      await expect(button(p,'复制交付回复')).toBeVisible()
      await narrow(p)
      locked=true
      await button(p,'刷新').click()
      await expect(p.locator('main')).toContainText('原帖已锁定')
      await expect(button(p,'复制接单标记')).toHaveCount(0)
      await expect(p.locator('a[href="'+issueUrl(43)+'#issuecomment-4"]')).toHaveCount(1)
    }
    expect(log.filter(url=>url.endsWith('page=2'))).toHaveLength(2)
    expect(unexpected).toEqual([])
  })

  test('gallery shows a readable error on a quota failure and provides a review-only general request flow',async({page:p})=>{
    let limited=true
    await p.route(api+'**',r=>limited?r.fulfill({headers,status:429,json:{}}):
      r.fulfill({headers,json:r.request().url().endsWith('/42')?game:[game]}))
    await p.goto(requests)
    await expect(p.getByRole('alert')).toContainText('限制')
    await expect(p.locator('.empty')).toHaveCount(0)
    limited=false
    await button(p,'重试').click()
    await p.locator('a.request').click()
    await expect(p.locator('h1')).toHaveText('独立游戏')
    await expect(p.locator('main a[href*="starpage-post"]')).toHaveCount(0)
    await p.getByLabel('公开成果链接').fill('https://example.org/?token=private')
    await expect(p.getByRole('alert')).toBeVisible()
    await expect(button(p,'复制交付回复')).toHaveCount(0)
    await p.getByLabel('公开成果链接').fill('https://example.org/play')
    await expect(p.locator('textarea[aria-label="复制交付回复"]')).toHaveValue('[交付] https://example.org/play')
    await narrow(p)
  })
}
