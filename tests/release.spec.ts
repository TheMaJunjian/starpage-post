import {test,expect, type Page} from '@playwright/test'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {crc32} from 'node:zlib'
import {unzipSync} from 'fflate'

const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const check=(p:Page,name:string)=>p.getByRole('checkbox',{name,exact:true})
const report=(p:Page)=>p.getByRole('region',{name:'检查报告'})
const input=(p:Page)=>p.locator('input[type=file]')

// A real ancillary PNG tEXt chunk represents a generation prompt embedded by an authoring tool.
async function imageWithNote(p:Page) {
  const png=Buffer.from(await p.evaluate(()=>{
    const canvas=document.createElement('canvas')
    canvas.width=30
    canvas.height=54
    const ctx=canvas.getContext('2d')!
    ctx.fillStyle='#409abc'
    ctx.fillRect(0,0,30,54)
    return canvas.toDataURL().split(',')[1]
  }),'base64')
  const note=Buffer.from('tEXtprompt\0metadata-private')
  const chunk=Buffer.alloc(note.length+8)
  chunk.writeUInt32BE(note.length-4)
  note.copy(chunk,4)
  chunk.writeUInt32BE(crc32(note),note.length+4)
  return Buffer.concat([png.subarray(0,33),chunk,png.subarray(33)])
}

test('mobile release selects just one page and its approved text, strips embedded notes, and verifies the unpacked result',async({page},info)=>{
  await page.setViewportSize({width:375,height:810})
  await page.goto('./?view=guide')
  const working=info.outputPath('private-source')
  const output=info.outputPath('public-copy')
  mkdirSync(working,{recursive:true})
  mkdirSync(output,{recursive:true})
  const original=await imageWithNote(page)
  expect(original.includes('metadata-private')).toBeTruthy()
  for (const name of ['first.png','approved.png','unreviewed.png','draft.png']) writeFileSync(join(working,name),original)
  writeFileSync(join(working,'private-notes.txt'),'personal-notes')
  writeFileSync(join(working,'comic.json'),JSON.stringify({
    title:'测试书',author:'private-author',description:'private-synopsis',cover:'first.png',language:'zh-Hans',
    chapters:[{title:'private-chapter',pages:['first.png',{
      src:'approved.png',text:'private-text',alt:'private-alt',translations:{
        en:{text:'Approved',src:'unreviewed.png'},ja:'private-translation',
      },
    }]}],
  }))
  const network:string[]=[]
  const origin=new URL(page.url()).origin
  page.on('request',r=>{
    const url=new URL(r.url())
    if(r.method()!=='GET'||(url.protocol!=='blob:' && url.origin!==origin)||url.href.includes('private-'))network.push(r.url())
  })
  await button(page,'打开本地文件夹').click()
  await input(page).setInputFiles(working)
  await expect(page.locator('.sheet.ok')).toBeVisible()
  await expect(page).toHaveTitle('本地试读 · 爱漫邮局')
  await button(page,'阅读设置').click()
  await button(page,'导出发布包').click()
  await expect(page.getByLabel('作者（可选）')).toHaveValue('')
  await expect(button(page,'核对发布内容')).toBeDisabled()
  await page.getByRole('checkbox',{name:/private-chapter/}).check()
  const range=page.getByLabel('第 1 话页码')
  await range.fill('2-3')
  await expect(page.getByRole('alert')).toContainText('页码')
  await expect(button(page,'核对发布内容')).toBeDisabled()
  await range.fill('2')
  await check(page,'English 译文').check()
  await check(page,'使用原封面').check()
  await button(page,'核对发布内容').click()
  const modal=page.getByRole('dialog')
  await expect(modal).toContainText('1 话 · 1 页 · 1 张图片')
  await expect(modal).toContainText('内嵌')
  await button(page,'上一步').click()
  await expect(range).toHaveValue('2')
  await expect(check(page,'English 译文')).toBeChecked()
  await check(page,'导出为静态 PNG').check()
  await button(page,'核对发布内容').click()
  await expect(page.getByRole('img',{name:'待发布图片 ch01/001.png'})).toBeVisible()
  await page.getByText('查看将要公开的 comic.json').click()
  const review=await page.getByLabel('待发布的 comic.json').inputValue()
  expect(review).not.toMatch(/private-|unreviewed|approved\.png|first\.png/)
  expect(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  const [download]=await Promise.all([page.waitForEvent('download'),button(page,'下载 ZIP').click()])
  const contents=unzipSync(readFileSync(await download.path()))
  expect(Object.keys(contents)).toEqual(['comic.json','ch01/001.png'])
  const meta=new TextDecoder().decode(contents['comic.json'])
  expect(meta).toBe(review)
  expect(JSON.parse(meta)).toMatchObject({cover:'ch01/001.png',chapters:[{title:'第 1 话',pages:[
    {src:'ch01/001.png',translations:{en:{text:'Approved'}}},
  ]}]})
  const png=Buffer.from(contents['ch01/001.png'])
  expect(png.includes('metadata-private')).toBe(false)
  expect([png.readUInt32BE(16),png.readUInt32BE(20)]).toEqual([30,54])
  expect(readFileSync(join(working,'approved.png')).equals(original)).toBe(true)
  mkdirSync(join(output,'ch01'))
  for (const [path,bytes] of Object.entries(contents)) writeFileSync(join(output,path),bytes)

  await expect(page.getByRole('link',{name:'检查发布目录'})).toHaveAttribute('href','?view=check&release=1')
  await button(page,'完成').click()
  await page.goto('./?view=check&release=1')
  await expect(check(page,'检查独立发布目录')).toBeChecked()
  await expect(page.locator('.cli-help code')).toContainText('../check-comic.mjs . --json --release')
  await input(page).setInputFiles(output)
  await expect(report(page)).toContainText('检查通过')
  await expect(report(page)).toContainText('发布目录检查')
  writeFileSync(join(output,'secret-notes.md'),'private text')
  await input(page).setInputFiles(output)
  await expect(report(page)).toContainText('检查未通过')
  await expect(report(page)).toContainText('extra_files')
  await expect(report(page)).not.toContainText('secret-notes.md')
  expect(network).toEqual([])
})

test('checking a release never silently narrows the selected directory to a nested work',async({page},info)=>{
  const root=info.outputPath('staging')
  mkdirSync(join(root,'comic'),{recursive:true})
  writeFileSync(join(root,'notes.txt'),'draft')
  writeFileSync(join(root,'comic','comic.json'),JSON.stringify({title:'样书',chapters:[{pages:['01.webp']}]}))
  writeFileSync(join(root,'comic','01.webp'),readFileSync('public/samples/wind/cover.webp'))
  await page.goto('./?view=check')
  await check(page,'检查独立发布目录').check()
  await input(page).setInputFiles(root)
  await expect(report(page)).toContainText('missing_manifest')
  await expect(button(page,'生成参考清单')).toHaveCount(0)
  await input(page).setInputFiles(join(root,'comic'))
  await expect(report(page)).toContainText('检查通过')
  await button(page,'粘贴清单').click()
  await expect(page.locator('.cli-help code')).not.toContainText('--release')
})

test('a failed static conversion never substitutes an original file or starts a download',async({page},info)=>{
  const root=info.outputPath('book')
  mkdirSync(root,{recursive:true})
  writeFileSync(join(root,'comic.json'),JSON.stringify({title:'校验',chapters:[{pages:['01.webp','02.webp']}]}))
  writeFileSync(join(root,'01.webp'),readFileSync('public/samples/wind/cover.webp'))
  writeFileSync(join(root,'02.webp'),'corrupt image and private data')
  await page.goto('./')
  await button(page,'打开仓库').click()
  await button(page,'打开本地副本').click()
  await input(page).setInputFiles(root)
  await expect(page.locator('.sheet.ok')).toBeVisible()
  await button(page,'阅读设置').click()
  await button(page,'导出发布包').click()
  await button(page,'全选').click()
  await check(page,'导出为静态 PNG').check()
  await button(page,'核对发布内容').click()
  let downloads=0
  page.on('download',()=>downloads++)
  await button(page,'下载 ZIP').click()
  await expect(page.getByRole('alert')).toContainText('未导出原文件')
  await expect(button(page,'上一步')).toBeEnabled()
  expect(downloads).toBe(0)
})
