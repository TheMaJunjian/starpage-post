import {test,expect,type Page} from '@playwright/test'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'

const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const report=(p:Page)=>p.getByRole('region',{name:'检查报告'})
const start=async (p:Page)=>{
  await p.goto('./?view=check')
  await expect(p.getByRole('heading',{name:'发布前检查'})).toBeVisible()
}
test('custom creator prompt keeps the chosen languages and strips query strings from repository URLs',async({page})=>{
  await page.goto('./?view=guide')
  await page.getByText('填写翻译需求与发布目标（可选）').click()
  await page.getByLabel('章节范围').fill('第 1 至 3 话')
  await page.getByLabel('翻译需求',{exact:true}).fill('英语、日语，已有英文译图')
  const destination=page.getByLabel('准备发布到哪个公开作品仓库')
  await destination.fill('https://example.org/invalid')
  await expect(page.getByRole('alert')).toContainText('已从提示词中排除')
  await destination.fill('https://github.com/author/stories/tree/main/first?ignore=do-not-copy')
  await page.getByText('查看完整提示词').click()
  const prompt=page.getByRole('textbox',{name:'AI 提示词'})
  await expect(prompt).toHaveValue(/第 1 至 3 话/)
  await expect(prompt).toHaveValue(/英语、日语，已有英文译图/)
  await expect(prompt).toHaveValue(/author\/stories，使用分支 main，作品放在目录 first/)
  await expect(prompt).not.toHaveValue(/do-not-copy/)
  await button(page,'翻译漫画').click()
  await expect(prompt).toHaveValue(/逐页翻译/)
  const [saved]=await Promise.all([page.waitForEvent('download'),button(page,'下载文本').click()])
  expect(readFileSync(await saved.path(),'utf8').replaceAll('\r\n','\n')).toBe(await prompt.inputValue())
})
test('guide contains a self-contained publication prompt and leads to a private local preview', async ({page})=>{
  await page.goto('./?view=guide')
  await page.getByText('查看完整提示词').click()
  const prompt=page.getByRole('textbox',{name:'AI 提示词'})
  await expect(prompt).toHaveValue(/translations\/en\/ch01\/001.webp/)
  await expect(prompt).toHaveValue(/--require-images en/)
  await button(page,'检查漫画').click()
  await expect(page).toHaveURL(/view=check$/)
  const requests:string[]=[]
  const origin=new URL(page.url()).origin
  await expect(button(page,'选择文件夹')).toBeVisible()
  page.on('request',r=>{
    if (r.method()!=='GET'||(!r.url().startsWith('blob:')&&new URL(r.url()).origin!==origin)) requests.push(r.url())
  })
  await page.locator('input[type=file]').setInputFiles(resolve('public/samples/wind'))
  await expect(report(page)).toContainText('检查通过')
  await expect(report(page)).toContainText('找到 13 张')
  await expect(report(page)).toContainText('译文 6 页 · 译图 6 页')
  const [download]=await Promise.all([page.waitForEvent('download'),button(page,'下载 JSON 报告').click()])
  const info=JSON.parse(readFileSync(await download.path(),'utf8'))
  expect(info.summary.checkedFiles).toBe(13)
  expect(info.ok).toBeTruthy()
  expect(info.scope).toBe('local')
  expect(info.languages[1]).toMatchObject({code:'ja',textPages:6,imagePages:0,covered:6})
  await button(page,'预览漫画').click()
  await expect(page.locator('.sheet.ok img')).toHaveAttribute('src',/^blob:/)
  await button(page,'返回书架').click()
  await expect(page).toHaveURL(/view=check$/)
  await expect(report(page)).toBeVisible()
  expect(requests).toEqual([])
})
test('checks manifest-only coverage without claiming to have inspected the files',async({page})=>{
  await page.setViewportSize({width:360,height:820})
  await start(page)
  await button(page,'粘贴清单').click()
  const field=page.getByLabel('comic.json 清单内容')
  await field.fill('{"title": "坏数据",}')
  await button(page,'开始检查').click()
  await expect(report(page)).toContainText('invalid_json')
  await button(page,'填入翻译示例').click()
  await button(page,'开始检查').click()
  await expect(report(page)).toContainText('清单格式通过')
  await expect(report(page)).toContainText('尚未核实图片文件')
  await page.getByText('翻译要求与检查选项').click()
  const codes=page.getByLabel('要求完整的语言（可选）')
  await codes.fill('ja,EN')
  await page.getByLabel('每页需要提供').selectOption('images')
  await expect(page.locator('.cli-help code')).toContainText('--require-images ja,en')
  await button(page,'开始检查').click()
  await expect(report(page)).toContainText('有 6 页缺少译图')
  await expect(report(page)).toContainText('第 3 话 · 第 2 页')
  await expect(button(page,'复制 AI 修复提示词')).toBeVisible()
  await codes.fill('bad_lang')
  await button(page,'开始检查').click()
  await expect(page.getByRole('alert')).toContainText('语言代码无效')
  await expect(page.locator('.cli-help code')).toHaveCount(0)
  await codes.fill('en')
  await button(page,'开始检查').click()
  await expect(report(page)).toContainText('清单格式通过')
  expect(await page.locator('body').evaluate(el=>el.scrollWidth)).toBeLessThanOrEqual(360)
})
test('directory picker, multiple file diagnostics and reusable AI repair prompt',async({page},info)=>{
  const dir=info.outputPath('works')
  for (const name of ['first','second']) mkdirSync(join(dir,name),{recursive:true})
  writeFileSync(join(dir,'first/comic.json'),JSON.stringify({title:'第一部',chapters:[{pages:['1.png']}]}))
  const json={title:'第二部',language:'zh-Hans',chapters:[{pages:[
    {src:'1.webp',text:'这句话不能进入报告',translations:{en:{src:'en.webp'}}},
    '2.png','3.png','4.webp','1.webp',
  ]}]}
  writeFileSync(join(dir,'second/comic.json'),JSON.stringify(json))
  writeFileSync(join(dir,'second/1.WEBP'),readFileSync('public/samples/wind/cover.webp'))
  writeFileSync(join(dir,'second/2.png'),'not an image')
  writeFileSync(join(dir,'second/3.png'),'')
  writeFileSync(join(dir,'second/4.webp'),'version https://git-lfs.github.com/spec/v1')
  await start(page)
  await page.locator('input[type=file]').setInputFiles(dir)
  await page.getByRole('combobox',{name:/发现 2 部作品/}).selectOption('second')
  await button(page,'开始检查').click()
  const result=report(page)
  await expect(result).toContainText('5 个错误')
  await expect(result).toContainText('1.WEBP')
  await expect(result).toContainText('第 1 话 · 第 1 页 · en')
  for(const code of ['path_case','missing_image','empty_image','invalid_image','lfs_pointer','duplicate_page','translation_gap']){
    await expect(result).toContainText(code)
  }
  await page.getByLabel('筛选问题').selectOption('warning')
  await expect(result).not.toContainText('path_case')
  await expect(result).toContainText('translation_gap')
  await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject()}})})
  await button(page,'复制 AI 修复提示词').click()
  const prompt=page.getByLabel('AI 修复提示词',{exact:true})
  await expect(prompt).toHaveValue(/missing_image/)
  await expect(prompt).not.toHaveValue(/这句话不能进入报告/)
  await expect(button(page,'预览漫画')).toHaveCount(0)
})
test('checks repository inventories without downloading page images or writing credentials',async({page})=>{
  const headers={'Access-Control-Allow-Origin':'*'}
  let changed=false
  const urls:string[]=[]
  await page.route('https://api.github.com/**',route=>{
    urls.push(route.request().url())
    return route.fulfill({headers,json:{tree:[
      {path:'vol/comic.json',type:'blob',sha:'cab',size:200},
      {path:'vol/1.webp',type:'blob',size:400},
      {path:'vol/en/1.webp',type:'blob',size:changed?500:0},
    ]}})
  })
  await page.route('https://raw.githubusercontent.com/**',route=>{
    urls.push(route.request().url())
    return route.fulfill({headers,json:{title:'示例书',language:'zh-Hans',chapters:[{pages:[
      {src:'1.webp',translations:{en:{src:'en/1.webp'}}},
    ]}]}})
  })
  await start(page)
  await button(page,'公开仓库').click()
  await page.getByLabel('GitHub 公开仓库或作品目录').fill('https://github.com/user/book/tree/main/vol')
  await button(page,'开始检查').click()
  await expect(report(page)).toContainText('empty_image')
  changed=true
  await button(page,'重新检查').click()
  await expect(report(page)).toContainText('检查通过')
  await expect(report(page)).toContainText('未解码图片')
  await expect(page.getByLabel('读者链接')).toHaveValue(/repo=user\/book&ref=main&path=vol$/)
  expect(urls).toHaveLength(4)
  expect(urls.every(url=>!url.includes('webp')&&!url.includes('token'))).toBeTruthy()
})
test('missing manifest can generate a reviewable draft and the standalone checker is downloadable',async({page})=>{
  await start(page)
  await page.locator('input[type=file]').setInputFiles(resolve('public/samples/wind/ch01'))
  await expect(report(page)).toContainText('missing_manifest')
  const [draft]=await Promise.all([page.waitForEvent('download'),button(page,'生成参考清单').click()])
  expect(JSON.parse(readFileSync(await draft.path(),'utf8')).chapters[0].pages).toEqual(['001.webp','002.webp'])
  const [tool]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'下载命令行工具'}).click()])
  const content=readFileSync(await tool.path(),'utf8')
  expect(content).toContain('node:fs')
  expect(content).toContain('--require-images')
  expect(content).not.toContain('../src/model.ts')
})
