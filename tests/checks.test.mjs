import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { dirname, join, resolve } from 'node:path'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { unzipSync } from 'fflate'
import { imageProblem, inspectComic, requiredLanguages } from '../src/checks.ts'
import { checkTarget, folderTarget, repairRequest, roots } from '../src/checkInputs.ts'
import { MAX_MANIFEST } from '../src/model.ts'
import { inspectDirectory } from '../scripts/check-comic.mjs'

const wind='public/samples/wind'
const basic=pages=>({title:'样例',language:'zh-Hans',chapters:[{pages}]})
const check=(data,extra={})=>inspectComic({scope:'manifest',text:JSON.stringify(data),...extra}).report
const codes=r=>r.issues.map(i=>i.code)
const directory=(t)=>{
  const folder=resolve('test-results')
  mkdirSync(folder,{recursive:true})
  const root=mkdtempSync(join(folder,'unit-comic-'))
  t.after(()=>{ if (dirname(root)===folder) rmSync(root,{recursive:true,force:true}) })
  return root
}

test('a partial translation warns, required languages and strict mode block publication',()=>{
  const partial=basic([
    {src:'a.webp',text:'原文',translations:{en:'Hello',ja:{src:'ja.webp'}}},
    {src:'b.webp',translations:{en:{src:'en.webp'}}},
  ])
  const r=check(partial)
  assert.equal(r.ok,true)
  assert.equal(r.summary.pages,2)
  assert.equal(r.summary.images,4)
  assert.deepEqual(r.languages[0],{code:'en',textPages:1,imagePages:1,covered:2,missing:0})
  assert.equal(r.issues[0].code,'translation_gap')
  assert.deepEqual(r.issues[0].positions,[{chapter:1,page:2}])
  assert.equal(check(partial,{strict:true}).ok,false)
  const needed=requiredLanguages('EN,ja、fr-ca，EN','any')
  assert.deepEqual(needed.map(n=>n.code),['en','ja','fr-CA'])
  const full=check(partial,{required:needed})
  assert.equal(full.ok,false)
  assert.equal(full.summary.errors,2)
  assert.equal(full.issues.find(i=>i.language==='fr-CA').missing,2)
  const requireBoth=check(partial,{required:[...requiredLanguages('en','images'),...requiredLanguages('en','text')]})
  assert.equal(requireBoth.issues.find(i=>i.code==='missing_art').positions[0].page,1)
  assert.equal(requireBoth.issues.find(i=>i.code==='missing_text').positions[0].page,2)
  assert.throws(()=>requiredLanguages('en,--bad','any'),/语言代码/)
})

test('file errors have exact fields, actual casing, one-based page numbers and separate translated art',()=>{
  const data={...basic(['ch1/1.png',{src:'ch1/2.png',translations:{ja:{src:'jp/2.png'}}},'ch1/1.png']),cover:'cover.webp'}
  const report=check(data,{scope:'local',files:new Set(['ch1/1.PNG','ch1/2.png'])})
  assert.equal(report.ok,false)
  assert.equal(report.summary.duplicates,1)
  assert.equal(report.summary.errors,3)
  assert.equal(report.summary.warnings,2)
  assert.equal(report.issues[0].suggestion,'ch1/1.PNG')
  const ja=report.issues.find(i=>i.path==='jp/2.png')
  assert.equal(ja.chapter,1)
  assert.equal(ja.page,2)
  assert.equal(ja.language,'ja')
  assert.equal(ja.field,'chapters[0].pages[1].translations.ja.src')
  assert.equal(report.issues.find(i=>i.field==='cover').path,'cover.webp')
})

test('reports multiple schema mistakes in one pass and rejects repeated keys before data can be lost',()=>{
  const invalid={...basic(['../a.jpg',{src:'valid.png',translations:{en:{}}},'not-an-image.txt']),title:'',mode:'ltr'}
  const r=check(invalid)
  assert.equal(r.ok,false)
  assert.equal(r.summary.errors,5)
  assert.deepEqual(r.issues.filter(i=>i.page).map(i=>i.page),[1,2,3])
  const dup = String.raw`{"title":"x","chapters":[{"pages":[{"src":"a.png","translations":{"en":"x","\u0065n":"y"}}]}]}`
  assert.equal(inspectComic({scope:'manifest',text:dup}).report.issues[0].code,'duplicate_key')
  assert.equal(check(basic([{src:'a.png',text:'"en":{}'},{src:'b.png',text:'"en":{}'}])).ok,true)
  for (const [text,expected] of [['{unquoted}','invalid_json'],[' '.repeat(MAX_MANIFEST+1),'manifest_too_large'],[undefined,'missing_manifest']]){
    const r=inspectComic({scope:'manifest',text}).report
    assert.equal(r.issues[0].code,expected)
    assert.equal(r.ok,false)
  }
  const typos=check(basic([{src:'page.png',translation:{en:'Hi'}}]))
  assert.ok(codes(typos).includes('unknown_translation_field'))
})

test('the checker recognizes empty files, Git LFS pointers, wrong extensions and truncated WebP',()=>{
  assert.equal(imageProblem('a.png',0).code,'empty_image')
  assert.equal(imageProblem('a.webp',122,Buffer.from('version https://git-lfs.github.com/spec/v1')).code,'lfs_pointer')
  assert.equal(imageProblem('a.webp',80,Buffer.from('comic')).code,'invalid_image')
  const file=readFileSync(wind+'/cover.webp')
  assert.equal(imageProblem('a.webp',file.length,file.subarray(0,80)),undefined)
  assert.equal(imageProblem('a.webp',90,file.subarray(0,80)).code,'invalid_image')
  assert.equal(imageProblem('a.png',file.length,file.subarray(0,80)).code,'invalid_image')
})

test('local batch inspection isolates multiple subfolders and never includes dialogue in repair prompts',async()=>{
  const content=basic([{src:'a.webp',text:'PRIVATE-DIALOGUE',translations:{ja:'PRIVATE-TRANSLATION'}},'b.png'])
  const file=(path,data)=>Object.assign(new File([data],path.split('/').pop()),{webkitRelativePath:'library/'+path})
  const target=folderTarget([file('first/comic.json',JSON.stringify(content)),file('other/comic.json','{}'),
    file('first/a.webp',readFileSync(wind+'/cover.webp')),file('first/b.png',''),file('other/b.png','not used')])
  assert.deepEqual(roots(target),['first','other'])
  const controller=new AbortController()
  const options={signal:controller.signal,decode:false,progress:()=>{}}
  const report=await checkTarget(target,'first',options)
  assert.deepEqual(codes(report),['empty_image','translation_gap'])
  const request=repairRequest(report)
  assert.doesNotMatch(request,/PRIVATE-|library\/|not used/)
  assert.match(request,/b\.png/)
  controller.abort()
  await assert.rejects(checkTarget(target,'first',options),{name:'AbortError'})
})

test('the prompt examples parse with the reader and point to real files in the example story',()=>{
  const text=readFileSync('public/kit/AI_PROMPT.txt','utf8')
  const sample=JSON.parse(text.match(/^\{\r?\n[\s\S]*?^\}/m)[0])
  const report=check(sample,{scope:'local',files:new Set(['cover.webp','ch01/001.webp','ch01/002.webp','ch02/001.webp','translations/en/ch01/001.webp'])})
  assert.equal(report.ok,true)
  assert.equal(report.summary.checkedFiles,5)
  for(const entry of report.languages) assert.equal(entry.missing,1)
  const translation=readFileSync('public/kit/TRANSLATE_PROMPT.txt','utf8')
  const p=JSON.parse(translation.match(/^\{\r?\n[\s\S]*?^\}/m)[0])
  assert.equal(check(basic([p])).ok,true)
  for(const prompt of [text,translation]) {
    assert.match(prompt,/support/)
    assert.match(prompt,/afdian/)
    assert.match(prompt,/kofi/)
    assert.match(prompt,/--release/)
    assert.match(prompt,/私有创作库/)
    assert.match(prompt,/--require-lang en,ja/)
    assert.match(prompt,/check-comic\.mjs/)
    assert.match(prompt,/lang=en&images=1/)
    assert.match(prompt,/view=check/)
  }
})

test('release inspection refuses unknown fields without copying their names or content into repair instructions',()=>{
  const files=new Set(['comic.json','a.webp'])
  for (const nesting of [0,1,2,3]) {
    const data=basic([{src:'a.webp',translations:{en:{text:'Approved'}}}])
    const chapter=data.chapters[0], page=chapter.pages[0]
    const item=[data,chapter,page,page.translations.en][nesting]
    item.privateNote='private-content'
    assert.equal(check(data,{scope:'local',files}).ok,true)
    const report=check(data,{scope:'local',files,release:true})
    assert.equal(report.ok,false)
    assert.deepEqual(codes(report),['extra_fields'])
    assert.doesNotMatch(repairRequest(report),/privateNote|private-content/)
    assert.match(repairRequest(report),/--release/)
  }
  assert.deepEqual(codes(check(basic(['a.webp']),{release:true})),['release_directory_required'])
})

test('standalone release check catches unlisted files and hidden directories while leaving originals untouched',t=>{
  const root=directory(t)
  const run=(...args)=>spawnSync(process.execPath,[resolve('public/kit/check-comic.mjs'),root,'--json','--release',...args],{encoding:'utf8'})
  writeFileSync(join(root,'comic.json'),JSON.stringify(basic(['a.webp'])))
  writeFileSync(join(root,'a.webp'),readFileSync(wind+'/cover.webp'))
  assert.equal(run().status,0)
  assert.equal(run('--infer').status,2)
  mkdirSync(join(root,'.git'))
  writeFileSync(join(root,'.git','HEAD'),'private-history')
  writeFileSync(join(root,'draft-notes.txt'),'private notes')
  writeFileSync(join(root,'.private'),'unpublished')
  assert.equal(inspectDirectory(root).report.ok,true)
  const failed=run()
  assert.equal(failed.status,1)
  const report=JSON.parse(failed.stdout)
  assert.equal(report.release,true)
  assert.deepEqual(codes(report),['extra_files'])
  assert.match(report.issues[0].message,/3 项/)
  assert.doesNotMatch(failed.stdout,/\.git|draft-notes|private|unpublished/)
  assert.equal(readFileSync(join(root,'draft-notes.txt'),'utf8'),'private notes')
})

test('portable CLI works outside the source repository with JSON exit codes 0, 1 and 2',t=>{
  const root=directory(t)
  const cli=join(root,'check-comic.mjs')
  writeFileSync(cli,readFileSync('public/kit/check-comic.mjs'))
  const execute=(args)=>spawnSync(process.execPath,[cli,...args],{cwd:root,encoding:'utf8'})
  const pass=execute([resolve(wind),'--json','--require-lang','en,ja','--require-images','en'])
  assert.equal(pass.status,0,pass.stderr)
  assert.equal(pass.stderr,'')
  assert.deepEqual(JSON.parse(pass.stdout),inspectDirectory(wind,{required:[...requiredLanguages('en,ja','any'),...requiredLanguages('en','images')]}).report)
  const failed=execute([resolve(wind),'--json','--require-images','ja'])
  assert.equal(failed.status,1)
  assert.equal(JSON.parse(failed.stdout).issues[0].missing,6)
  const bad=execute(['--json','--unknown'])
  assert.equal(bad.status,2)
  assert.equal(JSON.parse(bad.stdout).error.code,'input_error')
  assert.equal(execute(['--help']).status,0)
  writeFileSync(join(root,'p.webp'),readFileSync(wind+'/cover.webp'))
  assert.equal(JSON.parse(execute(['--infer']).stdout).chapters[0].pages[0],'p.webp')
  writeFileSync(join(root,'comic.json'),Buffer.from([0xff,0xff]))
  assert.equal(JSON.parse(execute(['--json']).stdout).issues[0].code,'invalid_encoding')
})

test('the offline starter kit includes matching prompts, a self-contained checker and the complete translated sample',t=>{
  const root=directory(t)
  const z=unzipSync(readFileSync('public/kit/manga-template.zip'))
  for (const [file,bytes] of Object.entries(z)) {
    const dest=resolve(root,file)
    assert.ok(dest.startsWith(root))
    mkdirSync(dirname(dest),{recursive:true})
    writeFileSync(dest,bytes)
  }
  for(const name of ['AI_PROMPT.txt','TRANSLATE_PROMPT.txt','check-comic.mjs','comic.schema.json']) {
    assert.deepEqual(Buffer.from(z['tools/'+name]),readFileSync('public/kit/'+name))
  }
  const digest=createHash('sha256').update(z['tools/check-comic.mjs']).digest('hex')
  assert.equal(new TextDecoder().decode(z['tools/check-comic.mjs.sha256']).split(' ')[0],digest)
  const checked=spawnSync(process.execPath,['tools/check-comic.mjs','.','--require-lang','en,ja','--strict','--json'],{encoding:'utf8',cwd:root})
  assert.equal(checked.status,0,checked.stderr)
  assert.equal(JSON.parse(checked.stdout).summary.checkedFiles,13)
})
