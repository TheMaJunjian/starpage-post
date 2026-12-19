import {test,expect,type Page} from '@playwright/test'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {unzipSync} from 'fflate'
import {actions,api,composeCommission,example,hall,parseCommission,shareUrl} from '../src/commissions.ts'
import {PUBLIC_URL} from '../src/sources.ts'

const route='.'+hall
const gh='https://github.com/Example/Books/blob/main/library/'
const user={type:'User',login:'Example',id:987}
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Expose-Headers':'Link'}
const one=composeCommission({...example,title:'给码头的两个人配音',brief:'一段配音。\n![外图](https://bad.example/track)\n<img src=x>'})
const post={title:one.heading,body:one.body,number:125,user,locked:false,state:'open',comments:6,created_at:'2026-12-19T12:00:00Z'}
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const clip=(page:Page)=>page.locator('html').getAttribute('data-clipboard')
const width=async(page:Page,w:number)=>{
  await page.setViewportSize({width:w,height:850})
  await page.evaluate(()=>document.fonts.ready)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),String(w)).toBeLessThanOrEqual(1)
}
async function clipboard(page:Page) {
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{
    writeText:async(text:string)=>{document.documentElement.dataset.clipboard=text}
  }}))
}
test('commission drafts stay on device, require disclosure and link only to the review page, even on mobile',async({page:p})=>{
  await clipboard(p)
  const outgoing:string[]=[]
  await p.route('https://**github.com/**',r=>{outgoing.push(r.request().url());return r.abort()})
  await p.goto(route+'&new=1')
  await expect(p.locator('h1')).toHaveText('发起创作委托')
  await width(p,360)
  await p.getByLabel('标题',{exact:true}).fill('海边的第 42 号信箱')
  await p.getByLabel('想要的成果').selectOption({label:'漫画预告'})
  await p.getByLabel('委托内容').fill('希望采用一个新故事。\n借用已有资料前先核对许可。')
  await p.getByLabel(/涉及已有作品/).check()
  await p.getByLabel(/希望如何署名/).fill('看海的猫')
  const submit=button(p,'生成委托草稿')
  await expect(submit).toBeDisabled()
  await p.getByRole('checkbox').check()
  await submit.click()
  const link=p.getByRole('link',{name:/去 GitHub 确认发帖/})
  const draft=new URL((await link.getAttribute('href'))!)
  expect(draft.origin+draft.pathname).toBe('https://github.com/TheMaJunjian/portfolio-gallery/issues/new')
  expect(parseCommission({...post,title:draft.searchParams.get('title'),body:draft.searchParams.get('body')}))
    .toMatchObject({kind:'漫画预告',title:'海边的第 42 号信箱',byline:'看海的猫'})
  await button(p,'复制委托正文').click()
  expect(await clip(p)).toBe(draft.searchParams.get('body'))
  await p.getByText('交给我的 AI 发帖').click()
  await button(p,'复制发帖指令').click()
  expect(await clip(p)).toContain('仅授权这一个委托帖')
  await width(p,320)
  await p.getByLabel('委托内容').fill('很长'.repeat(500))
  await expect(link).toHaveCount(0)
  await p.getByRole('checkbox').check()
  await submit.click()
  await expect(p.getByText(/正文较长/)).toBeVisible()
  expect(new URL((await link.getAttribute('href'))!).searchParams.has('body')).toBe(false)
  await width(p,390)
  expect(outgoing).toEqual([])
})
test('hall reads only on demand, shows valid issues, pages, filters, exports and contains no external post instructions',async({page:p})=>{
  await clipboard(p)
  const requests:string[]=[],outside:string[]=[]
  await p.route('https://bad.example/**',r=>{outside.push(r.request().url());return r.abort()})
  await p.route(api+'**',r=>{
    const address=r.request().url()
    requests.push(address)
    const link={...headers,Link:'<https://bad.example/page2>; rel="next"'}
    return address.includes('page=2')?r.fulfill({headers,json:[{...post,number:127,title:'[创作委托] 猫的脚步声'}]}):
      r.fulfill({headers:link,json:[{...post,pull_request:{}},{...post,title:'[星页来信] unrelated'},post]})
  })
  await p.goto('./')
  await button(p,'委托大厅').waitFor()
  expect(requests).toEqual([])
  await button(p,'委托大厅').click()
  await expect(p.locator('.co-post')).toHaveCount(1)
  await expect(p.locator('.co-post img')).toHaveCount(0)
  await expect(p.locator('.co-post')).toContainText('<img src=x>')
  await button(p,'继续加载').click()
  await expect(p.locator('.co-post')).toHaveCount(2)
  await p.getByLabel('筛选委托类型').selectOption('翻译')
  await expect(p.locator('.co-post')).toHaveCount(0)
  await button(p,'清除筛选').click()
  await p.getByLabel('搜索已加载的委托').fill('脚步')
  await expect(p.locator('.co-post')).toHaveCount(1)
  const [file]=await Promise.all([p.waitForEvent('download'),button(p,'导出当前结果 JSON').click()])
  const result=JSON.parse(readFileSync(await file.path(),'utf8'))
  expect(result.untrusted).toBe(true)
  expect(result.domain).toBe('creative')
  expect('https://github.com/'+result.repository).toBe('https://github.com/TheMaJunjian/portfolio-gallery')
  expect(result.items.map((item:{number:number})=>item.number)).toEqual([127])
  await button(p,'复制挑选指令').click()
  expect(await clip(p)).toContain('不要接单')
  expect(requests).toHaveLength(2)
  expect(outside).toEqual([])
  for(const w of [320,360,390,520,641,701,811,931,1061,1181,1366]) await width(p,w)
  await button(p,'切换深色模式').click()
  await expect(p.locator('html')).toHaveAttribute('data-theme','dark')
})
test('join, leave, credit and deliver isolate untrusted material without submitting or fetching the work',async({page:p})=>{
  await clipboard(p)
  const calls:string[]=[]
  await p.route('https://**github.com/**',r=>{
    const req=r.request()
    calls.push(req.method()+' '+req.url())
    const comment=(id:number,body:string,actor=user)=>({id,body,user:actor})
    if(req.url()===api+'/125') return r.fulfill({headers,json:post})
    if(req.url().startsWith(api+'/125/comments?')) return r.fulfill({headers,json:[
      comment(1,actions.join),comment(2,actions.join,{...user,login:'Painter',id:83}),
      comment(3,'[交付] https://bad.example/who'),comment(4,actions.deliver+' '+gh+'novel.json'),
      comment(5,'hello'),comment(6,actions.join,{...user,type:'Bot'}),
    ]})
    return r.abort()
  })
  await p.goto(route+'&issue=125')
  await expect(p.getByText(/正在接单.*Painter/)).toBeVisible()
  await expect(p.locator('.co-work')).toHaveCount(1)
  await expect(p.getByRole('link',{name:'打开作品'})).toHaveAttribute('href',PUBLIC_URL+'?repo=Example/Books&ref=main&path=library&format=novel')
  await width(p,360)
  await button(p,'复制委托链接').click()
  expect(await clip(p)).toBe(shareUrl(125))
  await button(p,'复制接单标记').click()
  expect(await clip(p)).toBe(actions.join)
  await p.getByText('想退出接单').click()
  await button(p,'复制退出标记').click()
  expect(await clip(p)).toBe(actions.leave)
  await p.locator('.credit-fields summary').click()
  const fixed=p.getByLabel(/委托原帖编号/)
  await expect(fixed).toHaveValue('125')
  await expect(fixed).not.toBeEditable()
  await button(p,'添加分工').click()
  await p.getByLabel('第 1 项类别').selectOption('ai')
  await p.getByLabel('第 1 项分工',{exact:true}).fill('字幕')
  await p.getByLabel('第 1 项名称').fill('工具 A')
  await button(p,'复制署名字段').click()
  expect(JSON.parse((await clip(p))!)).toEqual({credits:[{kind:'ai',role:'字幕',name:'工具 A'}],commission:125})
  const input=p.getByLabel('已发布的作品链接')
  await input.fill('https://bad.example/work')
  await expect(p.getByRole('alert')).toBeVisible()
  await input.fill(PUBLIC_URL+'?repo=Example/Books&ref=main&path=library&format=video&ch=4&t=30')
  await button(p,'复制交付回复').click()
  expect(await clip(p)).toBe(actions.deliver+' '+gh+'video.json')
  await p.getByText('让 AI 发布、上架并交付').click()
  await button(p,'复制发布交付指令').click()
  expect(await clip(p)).toContain('定稿')
  expect(await clip(p)).not.toContain('bad.example')
  for(const w of [320,390,881,1280]) await width(p,w)
  expect(calls).toEqual(['GET '+api+'/125','GET '+api+'/125/comments?per_page=100&page=1'])
})
test('closed, locked and malformed threads and outages cannot masquerade as new open work',async({page:p})=>{
  let limit=true
  await p.route(api+'**',r=>{
    const path=r.request().url()
    if(path.endsWith('/126'))return r.fulfill({headers,json:{...post,number:126,state:'closed',comments:0}})
    if(path.endsWith('/127'))return r.fulfill({headers,json:{...post,number:127,locked:true,comments:0}})
    if(path.endsWith('/128'))return r.fulfill({headers,json:{...post,number:128,title:'ordinary'}})
    if(limit)return r.fulfill({headers,status:429,json:{}})
    return r.fulfill({headers,json:[]})
  })
  await p.goto(route)
  await expect(p.getByRole('alert')).toContainText('限制')
  await expect(p.locator('.co-empty')).toHaveCount(0)
  limit=false
  await button(p,'重试').click()
  await expect(p.locator('.co-empty')).toBeVisible()
  for(const [id,text] of [[126,'已停止接单'],[127,'原帖已锁定'],[128,'不符合委托格式'],['0','编号无效']] as const){
    await p.goto(route+'&issue='+id)
    await expect(p.locator('main')).toContainText(text)
    await expect(button(p,'复制接单标记')).toHaveCount(0)
    await expect(p.locator('.co-handoff')).toHaveCount(0)
  }
})
test('the labeled demonstration opens voiced reading and displays the real AI model in the chapter directory',async({page:p})=>{
  await p.goto(route+'&demo=1')
  await expect(p.locator('h1')).toContainText('明早的船')
  await width(p,360)
  await expect(p.locator('main a[href*="/issues/"]')).toHaveCount(0)
  await p.getByRole('link',{name:'打开配音样例'}).click()
  await expect(p.getByRole('button',{name:'播放配音',exact:true})).toBeVisible()
  await button(p,'目录').click()
  await p.locator('.work-credits summary').click()
  await expect(p.locator('.work-credits')).toContainText('Qwen3-TTS')
  await width(p,360)
})

for (const format of ['comic','novel'] as const) test('private '+format+' package includes only the entered attribution and checks without contacting a post',async({page:p})=>{
  const calls:string[]=[]
  await p.route('https://api.github.com/**',r=>{calls.push(r.request().url());return r.abort()})
  if(format==='comic'){
    await p.goto('./')
    await button(p,'打开仓库').click()
    await button(p,'本地文件夹').click()
    await p.locator('input[type=file][webkitdirectory]').setInputFiles(resolve('public/samples/wind'))
    await expect(p.locator('.sheet.ok')).toBeVisible()
    await button(p,'阅读设置').click()
    await button(p,'导出发布包').click()
    await p.getByLabel('作品名',{exact:true}).fill('制作样例')
    await p.getByRole('radio',{name:'保留原文件'}).check()
    await p.getByLabel('作者（可选）').fill('原署名')
    await p.getByRole('checkbox',{name:/灯塔之夜/}).check()
  } else {
    await p.goto('./?view=guide#novel')
    await p.locator('.story-studio input[multiple]').setInputFiles({name:'海边.md',mimeType:'text/markdown',
      buffer:Buffer.from('# 海边\n## 雨天\n春天快来了。')})
    await p.getByLabel('公开署名',{exact:true}).fill('原署名')
  }
  const box=p.locator(format==='comic'?'.credit-fields:visible':'.story-studio .credit-fields')
  await box.locator('summary').click()
  await box.getByRole('button',{name:'添加分工'}).click()
  await box.getByLabel('第 1 项分工',{exact:true}).fill('故事构想')
  await box.getByLabel('第 1 项名称').fill('水手')
  await box.getByLabel('委托原帖编号').fill('125')
  await width(p,390)
  if (format==='comic') await button(p,'核对发布内容').click()
  const [file]=await Promise.all([p.waitForEvent('download'),button(p,format==='comic'?'下载 ZIP':'导出小说发布包').click()])
  const index=unzipSync(readFileSync(await file.path()))
  const data=JSON.parse(new TextDecoder().decode(index[format==='comic'?'comic.json':'release/novel.json']))
  expect(data.author).toBe('原署名')
  expect(data.credits).toEqual([{role:'故事构想',name:'水手'}])
  expect(data.commission).toBe(125)
  expect(calls).toEqual([])
})

test('the local check shows counts only and rejects invalid credit fields without studio lookups',async({page:p})=>{
  const calls:string[]=[]
  await p.route('https://api.github.com/**',r=>{calls.push(r.request().url());return r.abort()})
  await p.goto('./?view=check')
  await button(p,'粘贴清单').click()
  const data={title:'测试',author:'笔名',credits:[{role:'配音',name:'模型 A',kind:'ai'}],commission:125,chapters:[{pages:['p.png']}]}
  const field=p.getByLabel('清单内容')
  await field.fill(JSON.stringify(data))
  await button(p,'开始检查').click()
  await expect(p.getByText(/创作分工 1 项.*AI 工具 1 项.*委托 #125/)).toBeVisible()
  await field.fill(JSON.stringify({...data,credits:[{role:'配音'}]}))
  await button(p,'开始检查').click()
  await expect(p.getByText('invalid_attribution')).toBeVisible()
  expect(calls).toEqual([])
})
