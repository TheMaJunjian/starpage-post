import { expect, test, type Page } from '@playwright/test'
import { resolve } from 'node:path'

test.use({hasTouch:true,viewport:{width:390,height:844}})
const sample='./?sample=ferry&ch=1&page=1&focus='
const go='./?repo=owner/book&ref=main&ch=1&page=1&focus=page'
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const field=(page:Page,name:string)=>page.getByRole(['问题类型','画格','接收作品反馈'].includes(name)?'combobox':'textbox',{name,exact:true})
const link=(page:Page)=>page.getByRole('link',{name:'前往 GitHub'})
const headers={'access-control-allow-origin':'*'}
const message='盾牌的颜色在前后两格发生了变化，有什么含义吗？'
const noOverflow=(page:Page)=>expect.poll(()=>page.getByRole('dialog').evaluate(d=>d.scrollWidth-d.clientWidth)).toBeLessThanOrEqual(1)

async function repo(page:Page,feedback?:unknown) {
  const art={version:1,title:'海边故事',author:'作者',feedback,chapters:[{title:'傍晚',pages:['pier.webp']}]}
  await page.route('https://raw.githubusercontent.com/owner/book/main/**',r=>r.request().url().endsWith('comic.json')?
    r.fulfill({json:art,headers}):r.fulfill({path:resolve('public/samples/ferry/pier.webp'),contentType:'image/webp',headers}))
  await page.goto(go+'&irrelevant=never-copy')
  await expect(page.locator('.sheet.ok img')).toBeVisible()
}
async function github(page:Page,status=200,has_issues=true) {
  const requests:string[]=[]
  await page.route('https://api.github.com/repos/**',r=>{
    requests.push(r.request().method()+' '+r.request().url())
    return r.fulfill({status,json:{has_issues},headers})
  })
  return requests
}
async function enter(page:Page,via='阅读设置',name='反馈问题') {
  await button(page,via).tap()
  await button(page,name).tap()
  await expect(page.getByRole('dialog',{name:'读者反馈'})).toBeVisible()
}
async function review(page:Page) {
  await field(page,'问题或建议').fill(message)
  await button(page,'预览反馈').tap()
  await expect(page.getByRole('dialog',{name:'预览反馈'})).toBeVisible()
}
async function issue(page:Page) {
  await expect(link(page)).toBeVisible()
  return new URL((await link(page).getAttribute('href'))!)
}

test('a reader can preview a page correction, switch recipients and copy without sending anything',async({page})=>{
  const requests=await github(page)
  const leaked:string[]=[]
  page.on('request',r=>{if (r.url().startsWith('https://github.com/')||r.url().includes(encodeURIComponent(message))||r.method()==='POST') leaked.push(r.url())})
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(new Error('denied'))}}))
  await repo(page)
  await expect(button(page,'整页聚焦')).toHaveCount(0)
  await enter(page,'目录')
  await expect(field(page,'画格')).toHaveCount(0)
  await expect(button(page,'预览反馈')).toBeDisabled()
  await field(page,'问题类型').selectOption({label:'文字错漏'})
  await field(page,'补充位置（可选）').fill('右下角第二个气泡')
  expect(requests).toHaveLength(0)
  await review(page)
  const to=await issue(page)
  expect(to.origin+to.pathname).toBe('https://github.com/owner/book/issues/new')
  expect(to.searchParams.get('title')).toContain('文字错漏')
  expect(to.searchParams.get('title')).not.toContain(message)
  const body=to.searchParams.get('body')!
  expect(body).toContain(message)
  expect(body).toContain('右下角第二个气泡')
  expect(body).toContain('海边故事')
  expect(body).toContain('第 1 话 · 第 1 页 · 傍晚')
  expect(body).toContain('https://themajunjian.github.io/starpage-post/?repo=owner/book&ref=main&ch=1&page=1')
  expect(body).not.toMatch(/never-copy|cue=|\.webp/)
  await button(page,'复制反馈').tap()
  await expect(button(page,'请手动复制')).toBeVisible()
  expect(await field(page,'反馈内容').evaluate((t:HTMLTextAreaElement)=>t.selectionStart===0&&t.selectionEnd===t.value.length)).toBe(true)
  await button(page,'返回修改').tap()
  await expect(field(page,'问题或建议')).toHaveValue(message)
  await field(page,'问题类型').selectOption({label:'阅读器故障'})
  await button(page,'预览反馈').tap()
  expect((await issue(page)).pathname).toBe('/TheMaJunjian/starpage-post/issues/new')
  expect(requests).toEqual(['GET https://api.github.com/repos/owner/book','GET https://api.github.com/repos/TheMaJunjian/starpage-post'])
  expect(leaked).toEqual([])
  await button(page,'关闭').tap()
  await enter(page)
  await expect(field(page,'问题或建议')).toHaveValue('')
})

test('linked dialogue reports the current panel and language, changing the target preserves the reader position',async({page})=>{
  await github(page)
  await page.setViewportSize({width:320,height:568})
  await page.goto(sample+'linked&cue=together&pace=art&phase=before&lang=en&images=0')
  await expect(page.locator('.guided-frame')).toBeVisible()
  const reading=page.url()
  await enter(page)
  await expect(field(page,'画格')).toHaveValue('invite')
  await noOverflow(page)
  await field(page,'问题类型').selectOption({label:'翻译问题'})
  await review(page)
  const to=await issue(page)
  expect(to.pathname).toBe('/TheMaJunjian/starpage-post/issues/new')
  expect(to.searchParams.get('body')).toMatch(/第 3 格[\s\S]*invite[\s\S]*第 5 句 · together/)
  expect(to.searchParams.get('body')).toContain('focus=linked&cue=together&pace=art&phase=before&lang=en&images=0')
  await noOverflow(page)
  await button(page,'返回修改').tap()
  await field(page,'画格').selectOption('hesitate')
  await button(page,'预览反馈').tap()
  const change=(await issue(page)).searchParams.get('body')!
  expect(change).toContain('focus=spotlight&cue=hesitate')
  expect(change).not.toMatch(/invite|together|phase=|line=/)
  await button(page,'关闭').tap()
  await expect(page).toHaveURL(reading)
  await expect(page.locator('.art-state')).toHaveText('开场原画')
  await page.goto(sample+'spotlight&cue=hesitate')
  await expect(page.locator('.spotlight-window')).toBeVisible()
  await enter(page)
  await expect(field(page,'画格')).toHaveValue('hesitate')
  await field(page,'画格').selectOption('')
  await review(page)
  expect((await issue(page)).searchParams.get('body')).not.toMatch(/第 2 格|cue=|spotlight/)
})

test('a closed repository falls back to copy at the end of a chapter and an API outage is explained',async({page})=>{
  await github(page,200,false)
  await repo(page)
  await button(page,'下一页').tap()
  await expect(page.getByRole('dialog',{name:'已读至最后一页'})).toBeVisible()
  await button(page,'反馈问题').tap()
  await review(page)
  await expect(page.getByText(/暂时无法接收 Issue/)).toBeVisible()
  await expect(link(page)).toHaveCount(0)
  await expect(button(page,'复制反馈')).toBeVisible()
  await button(page,'返回修改').tap()
  await github(page,403)
  await button(page,'预览反馈').tap()
  await expect(page.getByText(/暂时无法确认仓库是否开放/)).toBeVisible()
  await expect(link(page)).toBeVisible()
})

test('authors can accept email or an external form without an automatic visit or an Issue fallback',async({page})=>{
  const calls=await github(page)
  const visits:string[]=[]
  page.on('request',r=>{if (r.url().includes('example.org')) visits.push(r.url())})
  await repo(page,{email:'editor+book@example.org'})
  await enter(page)
  await review(page)
  const email=new URL((await page.getByRole('link',{name:'打开邮件草稿'}).getAttribute('href'))!)
  expect(email.protocol).toBe('mailto:')
  expect(email.pathname).toBe('editor+book@example.org')
  expect(email.searchParams.get('body')).toContain(message)
  await expect(link(page)).toHaveCount(0)
  await page.unroute('https://raw.githubusercontent.com/owner/book/main/**')
  await repo(page,{form:'https://forms.example.org/report'})
  await enter(page)
  await review(page)
  await expect(page.getByText('forms.example.org')).toBeVisible()
  await expect(page.getByRole('link',{name:'打开作者表单'})).toHaveAttribute('href','https://forms.example.org/report')
  await expect(link(page)).toHaveCount(0)
  expect(visits).toEqual([])
  expect(calls).toEqual([])
})

test('closed and malformed author channels leave only reader support',async({page})=>{
  await github(page)
  for (const feedback of [false,{form:'javascript:alert(1)'}]) {
    await page.unroute('https://raw.githubusercontent.com/owner/book/main/**')
    await repo(page,feedback)
    await enter(page,'阅读设置','阅读器报错')
    await expect(field(page,'问题类型')).toHaveCount(0)
    await expect(page.getByText(/作者已关闭作品反馈/)).toBeVisible()
    await review(page)
    expect((await issue(page)).pathname).toBe('/TheMaJunjian/starpage-post/issues/new')
  }
})

test('offline drafts have no public destination and only a selected author contact enters the exported manifest',async({page,browserName})=>{
  test.skip(browserName!=='chromium','Directory input works in the Chromium release test')
  const calls=await github(page)
  await page.goto('./?view=guide')
  await button(page,'打开本地文件夹').click()
  await page.locator('input[type=file][webkitdirectory]').setInputFiles(resolve('public/samples/ferry'))
  await expect(page.locator('.guided-frame')).toBeVisible()
  await enter(page)
  await review(page)
  await expect(page.getByRole('dialog').getByRole('link')).toHaveCount(0)
  expect(await field(page,'反馈内容').inputValue()).not.toMatch(/https?:|file:|\/ferry|\.webp/)
  expect(calls).toHaveLength(0)
  await button(page,'关闭').tap()
  await button(page,'阅读设置').click()
  await button(page,'导出发布包').click()
  await page.getByRole('checkbox',{name:/黄昏码头/}).check()
  await page.getByRole('dialog').locator('summary').filter({hasText:'读者反馈'}).click()
  await field(page,'接收作品反馈').selectOption('email')
  await field(page,'公开邮箱地址').fill('broken')
  await expect(button(page,'核对发布内容')).toBeDisabled()
  await field(page,'公开邮箱地址').fill('editor@example.org')
  await button(page,'核对发布内容').click()
  await expect(page.getByRole('dialog')).toContainText('将公开 editor@example.org')
  const json=JSON.parse(await page.getByLabel('待发布的 comic.json').inputValue())
  expect(json.feedback).toEqual({email:'editor@example.org'})
})
