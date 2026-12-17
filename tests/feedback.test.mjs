import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inspectComic } from '../src/checks.ts'
import { repairRequest } from '../src/checkInputs.ts'
import { parseManifest, serialize } from '../src/model.ts'
import { prepareVolume } from '../src/publish.ts'
import { readFeedback } from '../src/feedbackChannel.ts'
import { destination, draftLink, feedbackDraft, reportPosition, visiblePanel } from '../src/feedback.ts'
import { loadLocal, PROJECT, PUBLIC_URL, repoSource } from '../src/sources.ts'

const work={version:1,title:'海边',chapters:[{pages:['p.webp']}]}
const book={comic:parseManifest(JSON.parse(readFileSync('public/samples/ferry/comic.json'))),source:repoSource('author/story','v1','第一卷')}
const check=feedback=>inspectComic({scope:'local',release:true,files:new Set(['comic.json','p.webp']),text:JSON.stringify({...work,feedback})}).report
const email={email:'author+comic@example.org'}
const form={form:'https://forms.example.org/share/feedback'}
const page=book.comic.chapters[0].pages[0]
const pos={chapter:0,page:0,focus:'linked',cue:'together',pace:'art',phase:'before'}
const options={book,pos,edition:{language:'en',images:false},lite:true,topic:'画面问题',detail:'右下角',message:'这里有个问题'}
const author={kind:'github',repo:'author/story'}
const reader={kind:'github',repo:PROJECT}

test('author channels are optional, explicit, validated and portable through publishing',async()=>{
  assert.deepEqual(readFeedback(undefined),{})
  assert.equal('feedback' in parseManifest(work),false)
  assert.equal(check(undefined).ok,true)
  for (const feedback of [false,email,form]) {
    const json=JSON.stringify({...work,feedback})
    const comic=parseManifest(JSON.parse(json))
    assert.deepEqual(comic.feedback,feedback)
    assert.deepEqual(JSON.parse(serialize(comic)).feedback,feedback)
    const report=check(feedback)
    assert.ok(report.ok,JSON.stringify(report))
    assert.equal(report.feedbackChannel,feedback===false?'off':feedback===email?'email':'form')
    assert.doesNotMatch(JSON.stringify(report),/example\.org/)
    const local=await loadLocal([new File([json],'comic.json'),new File(['raw'],'p.webp')])
    const publish=opts=>JSON.parse(prepareVolume(local,[true],'成稿','',opts).data)
    assert.equal(publish().feedback,false)
    assert.deepEqual(publish({feedback}).feedback,feedback)
    assert.equal('feedback' in publish({feedback:'issues'}),false)
    assert.throws(()=>publish({feedback:{email:'a\nbcc:b@example.org'}}),/feedback/)
  }
})

test('invalid overrides block release and close the author entry without breaking reading or disclosing contacts',()=>{
  for (const feedback of [0,true,null,[],{},'',{email:''},{email:'secret@localhost'},{email:'secret@example.org\n'},
    {email:'a@example.org?bcc=secret@example.com'},{email:'x+secret@example.org,other@example.org'},
    {email:'a@example.org\r\nBcc:secret@example.org'},{...form,...email},{...form,repo:'other/secret'},
    ...['javascript:secret','https://secret@trusted.org/','https://127.0.0.1/','https://localhost/','//evil.example.org',
      'http://secret.org/','https://a.org?key=secret','https://a.org/#secret','https://a.org\\evil.org',
      'https://a.org/\u202esecret','https://a.org:8443/','https://a.localhost/form'].map(form=>({form}))]){
    const result=check(feedback)
    assert.equal(result.ok,false,JSON.stringify(feedback))
    assert.equal(result.issues[0].code,'invalid_feedback')
    assert.doesNotMatch(JSON.stringify(result)+repairRequest(result),/secret|example\.org/)
    assert.match(repairRequest(result),/核对读者反馈渠道/)
    const comic=parseManifest({...work,feedback})
    assert.equal(comic.feedback,false)
    assert.equal(destination({...book,comic},'画面问题'),undefined)
    assert.deepEqual(destination({...book,comic},'阅读器故障'),reader)
  }
})

test('drafts route by source and topic, local proofs expose no file paths or external actions',()=>{
  assert.deepEqual(destination(book,'剧情疑问'),author)
  assert.deepEqual(destination({...book,source:{kind:'sample',id:'ferry'}},'其他建议'),reader)
  assert.deepEqual(destination(book,'阅读器故障'),reader)
  for (const feedback of [form,email,false,undefined]) {
    const comic={...book.comic,feedback}
    const local={comic,source:{kind:'local',id:'file:///secret-root/',title:'secret-root'}}
    assert.deepEqual(destination(local,'阅读器故障'),{kind:'copy'})
    assert.doesNotMatch(JSON.stringify(feedbackDraft({...options,book:local})),/file:|secret-root|https:|\.webp|example.org/)
    assert.doesNotMatch(JSON.stringify(feedbackDraft({...options,proof:true})),/https:|\.webp/)
    assert.deepEqual(destination({...book,comic},'阅读器故障'),reader)
    if (feedback!==false) assert.deepEqual(destination({...book,comic},'画面问题',true),{kind:'copy'})
  }
  const inferred={inferred:true,source:{kind:'local',id:'secret-path'},comic:{...book.comic,title:'secret-directory',
    chapters:[{...book.comic.chapters[0],title:'secret-name'}]}}
  assert.doesNotMatch(feedbackDraft({...options,book:inferred}).copy,/secret/)
  assert.equal(draftLink({kind:'copy'},feedbackDraft(options)),undefined)
})

test('linked, spotlight, ordinary page and changed panel keep the correct context and a canonical replay link',()=>{
  assert.equal(visiblePanel(page,pos),'invite')
  assert.deepEqual(reportPosition(page,pos,'invite'),pos)
  const draft=feedbackDraft(options)
  assert.match(draft.copy,/第 1 话 · 第 1 页 · 第 3 格/)
  assert.match(draft.copy,/invite[\s\S]*第 5 句 · together[\s\S]*右下角/)
  assert.match(draft.copy,/逐句跟读 · en（文字翻译） · 省流版/)
  assert.ok(draft.url.startsWith(PUBLIC_URL))
  assert.deepEqual(Object.fromEntries(new URL(draft.url).searchParams),{
    repo:'author/story',ref:'v1',path:'第一卷',ch:'1',page:'1',focus:'linked',cue:'together',pace:'art',phase:'before',
    lang:'en',images:'0',quality:'lite',
  })
  const spot=reportPosition(page,pos,'hesitate')
  assert.deepEqual(spot,{chapter:0,page:0,focus:'spotlight',cue:'hesitate'})
  assert.equal(visiblePanel(page,spot),'hesitate')
  const change=feedbackDraft({...options,pos:spot})
  assert.match(change.subject,/第 2 格/)
  assert.doesNotMatch(change.copy,/together|invite|phase=/)
  const whole={...spot,focus:'page',line:'previous'}
  assert.equal(visiblePanel(page,whole),'')
  for (const position of [whole,pos,spot]) assert.deepEqual(reportPosition(page,position,''),{chapter:0,page:0,focus:'page'})
  const silent={...page,dialogue:{lines:page.dialogue.lines.filter(line=>line.panelId!=='dusk')}}
  assert.equal(visiblePanel(silent,{...pos,cue:'~dusk'}),'dusk')
})

test('chapter captions follow the published volume, side story or chapter numbering',()=>{
  for (const [title,part] of [['第 1 卷 书房','第 1 卷'],['番外 雨天','番外'],['第十七回','第十七回'],['Chapter 5: Dusk','Chapter 5']]) {
    const comic={...book.comic,chapters:[{title,pages:[page]}]}
    const draft=feedbackDraft({...options,book:{...book,comic}})
    assert.ok(draft.subject.includes(part+' · 第 1 页'),draft.subject)
    assert.doesNotMatch(draft.subject,/第 1 话/)
  }
})

test('GitHub and email drafts escape headers and instructions, external forms receive no content, long text stays intact',()=>{
  const malicious={...book,comic:{...book.comic,title:'@someone\r\n&bcc=bad\n\ud800'}}
  const message='你说 & 怎么办？\r\n@owner ![img](https://example.org/x)\n# Head\n~~~'
  const draft=feedbackDraft({...options,message,book:malicious})
  assert.doesNotMatch(draft.subject,/[\r\n@]/)
  assert.match(draft.body,/\n    @owner !\[img\]/)
  assert.match(draft.body,/\n    # Head/)
  const issue=new URL(draftLink(author,draft).href)
  assert.equal(issue.origin+issue.pathname,'https://github.com/author/story/issues/new')
  assert.deepEqual(Object.fromEntries(issue.searchParams),{title:draft.subject,body:draft.body})
  const mail={kind:'email',...email}
  const link=new URL(draftLink(mail,draft).href)
  assert.equal(link.pathname,email.email)
  assert.deepEqual(Object.fromEntries(link.searchParams),{subject:draft.subject,body:draft.copy.replaceAll('\n','\r\n')})
  assert.deepEqual(draftLink({kind:'form',...form},draft),{href:form.form,paste:true})
  const long=feedbackDraft({...options,message:'一'.repeat(600),detail:'二'.repeat(60),book:{...book,source:repoSource('owner/title','v1','作品'.repeat(140))}})
  for (const channel of [mail,author]) {
    const result=draftLink(channel,long)
    assert.equal(result.paste,true)
    assert.equal(new URL(result.href).searchParams.has('body'),false)
    assert.ok(long.copy.includes('一'.repeat(600)))
  }
})
