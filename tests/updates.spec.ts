import {test,expect,type Page} from '@playwright/test'
import {readFileSync} from 'node:fs'

const repo='TheMaJunjian/astra-after-hours-comic'
const project='./?view=updates&project='+repo
const github='https://github.com/'+repo
const memory=(p:Page)=>p.getByRole('checkbox',{name:'允许 AI 记在本地创作仓库里'})
const selector=(p:Page)=>p.getByRole('combobox',{name:'选择上架仓库'})

test('creator guide leads to filtered updates and the actual reader and checker',async({page})=>{
  const external:string[]=[]
  await page.route(/^https:\/\/(api\.github\.com|raw\.githubusercontent\.com)\//,async route=>{
    external.push(route.request().url())
    await route.abort()
  })
  await page.goto('./?view=guide')
  await page.getByRole('link',{name:'上架作品更新',exact:true}).click()
  await expect(page.getByRole('heading',{name:'上架作品更新'})).toBeVisible()
  await expect(page.getByText('预告可以标明上映状态')).toBeVisible()
  await selector(page).selectOption(repo)
  expect(new URL(page.url()).searchParams.get('project')).toBe(repo)
  await expect(page.getByText('预告可以标明上映状态')).toHaveCount(0)
  await expect(page.getByRole('heading',{name:'定稿并准备发布时再查公告'})).toBeVisible()
  await expect(page.getByLabel('维护工具')).toContainText('写作、绘画或改稿时不打扰')
  await expect(page.getByText('我与白龙娘的深夜对话',{exact:true})).toBeVisible()
  await expect(page.locator('.update-works')).toContainText('省流分支 aimanpost-lite')
  await expect(page.getByRole('link',{name:'查看 Issue #1',exact:true})).toHaveAttribute('href',github+'/issues/1')
  await expect(page.getByRole('link',{name:'试读',exact:true})).toHaveAttribute('href','?repo='+repo+'&ref=main')
  await page.getByRole('link',{name:'检查公开仓库'}).click()
  await expect(page.locator('#check-url')).toHaveValue(github+'/tree/main')
  await expect(page.getByRole('button',{name:'开始检查'})).toBeEnabled()
  expect(external).toEqual([])
  await page.goto('./?view=check&book=unknown%7Cmain%7C')
  await expect(page.getByRole('button',{name:'选择文件夹'})).toBeVisible()
  expect(external).toEqual([])
})

test('copying local memory authorization is explicit and resets when project changes',async({page})=>{
  await page.goto(project.toLowerCase()+'&remember=true')
  await expect(selector(page)).toHaveValue(repo)
  await expect(memory(page)).not.toBeChecked()
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{
    writeText:async(text:string)=>{document.body.dataset.copied=text},
  }}))
  const copy=async()=>{
    await page.getByRole('button',{name:'复制维护提示词'}).click()
    await expect(page.getByRole('button',{name:'已复制'})).toBeVisible()
    return (await page.locator('body').getAttribute('data-copied'))!
  }
  const standard=await copy()
  expect(standard).toContain(repo)
  expect(standard).toContain('2026-12-reader-links')
  expect(standard).toContain('2026-12-release-checks')
  expect(standard).toContain('我单独请你检查已发布版本时，只读核对指定范围')
  expect(standard).toContain(github+'/issues/1')
  expect(standard).toContain('aimanpost-lite')
  expect(standard).not.toContain('2026-12-film-release')
  expect(standard).not.toContain('2026-12-clear-covers')
  expect(standard).not.toContain('<!-- starpage-post:maintenance:v1 -->')
  await memory(page).check()
  const local=await copy()
  expect(local).toContain('本次我同意')
  expect(local).toContain('仅限本地维护记录')
  expect(local).toContain('今后只在定稿并按我的要求发布时主动核对')
  expect(local).toContain('不查公告或 Issue，不提醒上架，不改维护记录')
  expect(local).not.toMatch(/每次更新前|每次更新下表中的作品前|下次更新重试/)
  expect(local).toContain('<!-- starpage-post:maintenance:v1 -->')
  expect(local).toContain('核对日期')
  await selector(page).selectOption('')
  await expect(memory(page)).not.toBeChecked()
  const generic=await copy()
  expect(generic).not.toContain(repo)
  expect(generic).not.toContain('本次我同意')
  expect(new URL(page.url()).searchParams.has('project')).toBeFalsy()
})

test('mobile fallback selects the current prompt and keeps the two downloads separate',async({page})=>{
  await page.setViewportSize({width:320,height:760})
  await page.goto(project)
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  await memory(page).check()
  await page.getByRole('button',{name:'复制维护提示词'}).click()
  const text=page.getByRole('textbox',{name:'维护提示词',exact:true})
  await expect(text).toBeVisible()
  await expect(text).toHaveValue(/本次我同意/)
  expect(await text.evaluate((t:HTMLTextAreaElement)=>t.selectionEnd-t.selectionStart===t.value.length)).toBeTruthy()
  const [custom]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'下载本次提示词'}).click()])
  expect(custom.suggestedFilename()).toBe('starpage-update.txt')
  expect(readFileSync(await custom.path(),'utf8').replaceAll('\r\n','\n')).toBe(await text.inputValue())
  await selector(page).selectOption('')
  await page.getByText('查看维护提示词',{exact:true}).click()
  await page.getByRole('button',{name:'复制仓库约定'}).click()
  await expect(page.getByRole('textbox',{name:'仓库约定'})).toHaveValue(/<!-- starpage-post:maintenance:v1 -->/)
  for (const [label,file] of [['下载通用提示词','UPDATE_PROMPT.txt'],['下载约定示例','AGENTS.example.md']]) {
    const link=page.getByRole('link',{name:label})
    await expect(link).toHaveAttribute('href','./kit/'+file)
    const [download]=await Promise.all([page.waitForEvent('download'),link.click()])
    expect(readFileSync(await download.path(),'utf8').replaceAll('\r\n','\n')).toBe(
      readFileSync('public/kit/'+file,'utf8').replaceAll('\r\n','\n'))
  }
  for(const width of [300,320,390,516,780,781,1024,1366]) {
    await page.setViewportSize({width,height:840})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBe(0)
  }
})

test('unlisted projects cannot inject text or pre-authorize local changes',async({page})=>{
  await page.goto('./?view=updates&project=unlisted%2Fexample%0Aprivate-data&remember=1')
  await expect(page.getByText(/未找到这个上架仓库/)).toBeVisible()
  await expect(selector(page)).toHaveValue('')
  await expect(memory(page)).not.toBeChecked()
  await page.getByText('查看维护提示词',{exact:true}).click()
  await expect(page.getByRole('textbox',{name:'维护提示词'})).not.toHaveValue(/private-data|本次我同意/)
  await expect(page.locator('.update-works')).toHaveCount(0)
  await expect(page.getByRole('link',{name:'更新清单'})).toHaveAttribute('href','./updates.json')
})
