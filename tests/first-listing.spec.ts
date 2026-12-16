import {test,expect,type Page} from '@playwright/test'
import {readFileSync} from 'node:fs'

const kit=(file:string)=>readFileSync('public/kit/'+file,'utf8').replaceAll('\r\n','\n').trim()
const listing=(page:Page)=>page.getByRole('region',{name:'首次上架',exact:true})
const destination=(page:Page)=>page.getByLabel('GitHub 公开仓库或作品目录链接')
const consent=(page:Page)=>listing(page).getByRole('checkbox')
const prompt=(page:Page)=>listing(page).getByRole('textbox',{name:'首次上架提示词'})

test('first listing deep link shows the public destination and offers one-time setup without silent consent',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  await page.goto('./?view=guide&remember=1&project=untrusted/other#listing')
  await expect(listing(page)).toBeInViewport()
  await expect(destination(page)).toBeInViewport()
  await expect(consent(page)).not.toBeChecked()
  await page.getByText('查看首次上架提示词',{exact:true}).click()
  const generic=await prompt(page).inputValue()
  expect(generic).toContain(kit('LISTING_PROMPT.txt'))
  expect(generic).toContain(kit('AGENTS.example.md'))
  expect(generic).not.toMatch(/我同意你在本地|untrusted\/other/)
  await page.getByRole('button',{name:'用《风的来信》试一试'}).click()
  await expect(listing(page)).toContainText('示例地址不会作为你的上架目标')
  await page.getByText('查看首次上架提示词',{exact:true}).click()
  await expect(prompt(page)).not.toHaveValue(/public\/samples\/wind/)
})

for (const [format,route] of [['comic','?view=guide'],['novel','?view=guide#novel'],['preview','?view=studio']]) {
  test('a '+format+' first listing binds consent only to its work, copies the same text it downloads',async({page})=>{
    await page.setViewportSize({width:360,height:812})
    await page.goto('./'+route)
    await expect(listing(page)).toBeVisible()
    const release=format==='preview'?'发布这版预告':format==='comic'?'发布这一话':'发布这一章'
    await expect(listing(page)).toContainText('定稿后，等你说「'+release+'」')
    await expect(listing(page)).toContainText('创作期间不查公告')
    await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{
      writeText:async(text:string)=>{document.body.dataset.copied=text},
    }}))
    if(format==='comic') await page.getByRole('link',{name:'直接准备首次上架'}).click()
    const input=destination(page)
    await input.fill('https://github.com/Example/works/tree/stable/风的来信?token=private-material#private-notes')
    await expect(listing(page)).toContainText('Example/works · stable / 风的来信')
    await expect(consent(page)).not.toBeChecked()
    await consent(page).check()
    await listing(page).getByRole('button',{name:'复制首次上架提示词'}).click()
    await expect(listing(page).getByRole('button',{name:'已复制'})).toBeVisible()
    const text=(await page.locator('body').getAttribute('data-copied'))!
    expect(text).toContain('我同意你在本地')
    expect(text).toContain('这项授权不包括发帖、改稿、提交或推送')
    expect(text).toContain('<!-- starpage-post:maintenance:v1 -->')
    expect(text).toContain('每次准备发布下表中的作品时，重新获取')
    expect(text).toContain('本次内容定稿且我要求发布')
    expect(text).toContain('不查公告或 Issue，不提醒上架，不改维护记录')
    expect(text).not.toMatch(/每次更新前|今后每次更新本作|开工前/)
    expect(text).toContain('https://themajunjian.github.io/starpage-post/updates.json')
    expect(text).not.toMatch(/private-material|private-notes/)
    const work=JSON.parse(text.slice(text.lastIndexOf('\n{')))
    expect(work).toMatchObject({repo:'Example/works',ref:'stable',path:'风的来信',format})
    expect(new URL(work.reader).searchParams.get('format')).toBe(format==='novel'?'novel':null)
    await page.getByText('查看首次上架提示词',{exact:true}).click()
    await expect(prompt(page)).toHaveValue(text)
    const [download]=await Promise.all([page.waitForEvent('download'),
      listing(page).getByRole('button',{name:'下载首次上架提示词'}).click()])
    expect(download.suggestedFilename()).toBe('starpage-listing.txt')
    expect(readFileSync(await download.path(),'utf8').replaceAll('\r\n','\n')).toBe(text)
    await input.fill('https://github.com/Example/works/tree/stable/第二本')
    await expect(consent(page)).not.toBeChecked()
    await expect(listing(page)).toContainText('第二本')
    await page.getByText('查看首次上架提示词',{exact:true}).click()
    await expect(prompt(page)).not.toHaveValue(/我同意你在本地|风的来信/)
    for(const width of [320,390,650,820,1366]) {
      await page.setViewportSize({width,height:840})
      expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBe(0)
    }
  })
}

test('an unsupported direct TXT link is not stored as a listing and denied clipboard opens the complete fallback',async({page})=>{
  await page.goto('./?view=guide#novel')
  await destination(page).fill('https://github.com/Example/notes/blob/main/private-title.txt')
  await expect(listing(page)).toContainText('请先准备含 novel.json 的作品目录')
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  await listing(page).getByRole('button',{name:'复制首次上架提示词'}).click()
  await expect(prompt(page)).toBeVisible()
  await expect(prompt(page)).not.toHaveValue(/private-title\.txt|Example\/notes/)
  expect(await prompt(page).evaluate((el:HTMLTextAreaElement)=>el.selectionEnd-el.selectionStart===el.value.length)).toBeTruthy()
})
