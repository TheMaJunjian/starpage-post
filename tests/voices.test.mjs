import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parseManifest} from '../src/model.ts'
import {readNotes} from '../src/notebook.ts'
import {castOf,defaultVoices,planVoices,roleId,voiceId} from '../src/voiceRoles.ts'

const book=id=>({comic:parseManifest(JSON.parse(readFileSync('public/samples/'+id+'/comic.json','utf8')))})
const device=(name,lang='zh-CN',localService=true)=>({name,lang,voiceURI:'urn:test:'+name,localService})
const a=device('Anna'),b=device('Ben'),c=device('Clare')
const pair=['阿宁','林舟']

test('cast uses authored attribution across both script formats and never guesses from plain text',()=>{
  assert.deepEqual(castOf(book('ferry').comic),pair)
  assert.deepEqual(castOf(book('printed').comic),['小满'])
  assert.deepEqual(castOf(book('wind').comic),[])
  const rows=['甲','乙','甲','乙','乙',undefined]
  const names=castOf({chapters:[{pages:[{transcript:[{speaker:'暂时沉默',text:'……'},...rows.map(speaker=>({speaker,text:'你好'}))]}]}]})
  assert.deepEqual(names,['甲','乙'])
  const {delivery}=planVoices(names,'zh-Hans',[c,b,a])
  assert.deepEqual(rows.map(s=>delivery(s).voice),[a,b,a,b,b,c])
  assert.equal(delivery('乙').announce,false)
  assert.equal(planVoices(names,'zh-Hans',[a,b]).delivery('甲').announce,false)
})
test('voice selection deduplicates and respects language, remote consent, availability and stable ordering',()=>{
  const remote=device('Cloud','zh-CN',false)
  const tw=device('Taiwan','zh_TW'),hk=device('HK','zh-HK'),en=device('US','en-US')
  const inventory=[en,remote,b,tw,{...b},hk,a]
  const plan=planVoices(pair,'zh-Hans',inventory)
  assert.deepEqual(plan.pool,[a,b,tw])
  assert.equal(plan.hasRemote,true)
  assert.equal(planVoices(pair,'zh-Hant',inventory).pool[0],tw)
  assert.deepEqual(planVoices(pair,'yue',inventory).pool,[hk])
  assert.deepEqual(planVoices(pair,'en',inventory).pool,[en])
  assert.equal(planVoices(pair,'ja',inventory).delivery('阿宁').voice,undefined)
  const picks={[roleId('阿宁')]:voiceId(remote)}
  assert.equal(planVoices(pair,'zh-Hans',inventory,{...defaultVoices,picks}).delivery('阿宁').voice,a)
  assert.equal(planVoices(pair,'zh-Hans',inventory,{...defaultVoices,picks,online:true}).delivery('阿宁').voice,remote)
})
test('manual assignments reserve voices before automatic choices and gracefully expire',()=>{
  const custom={...defaultVoices,picks:{[roleId('林舟')]:voiceId(a),n:voiceId(b)}}
  const {delivery}=planVoices(pair,'zh-CN',[c,b,a],custom)
  assert.equal(delivery().voice,b)
  assert.equal(delivery('阿宁').voice,c)
  assert.equal(delivery('林舟').voice,a)
  assert.equal(planVoices(pair,'zh-CN',[b,c],custom).delivery('林舟').voice,b)
  const last=planVoices(pair,'zh-CN',[a,b],{...defaultVoices,picks:{n:voiceId(b)}})
  assert.equal(last.delivery('阿宁').voice,a)
  assert.equal(last.delivery('林舟').voice,b)
  const same={...defaultVoices,picks:{[roleId('阿宁')]:voiceId(a),[roleId('林舟')]:voiceId(a)}}
  assert.ok(planVoices(pair,'zh-CN',[a,b,c],same).delivery('阿宁').announce)
})
test('Windows Desktop aliases stay selectable without giving two characters the same automatic voice',()=>{
  const one=device('Microsoft Huihui - Chinese (Simplified, PRC)')
  const desktop=device('Microsoft Huihui Desktop - Chinese (Simplified)')
  const male=device('Microsoft Kangkang - Chinese (Simplified, PRC)')
  const voices=[one,desktop,male]
  const plan=planVoices(pair,'zh-Hans',voices)
  assert.equal(plan.pool.length,3)
  assert.equal(plan.toneCount,2)
  assert.equal(plan.delivery('林舟').voice,male)
  assert.equal(planVoices(pair,'zh',[one,desktop]).delivery('阿宁').announce,true)
  const manual=planVoices(pair,'zh',voices,{...defaultVoices,picks:{[roleId('阿宁')]:voiceId(desktop)}})
  assert.equal(manual.delivery('阿宁').voice,desktop)
  assert.equal(manual.delivery('林舟').voice,male)
})
test('sparse or absent voices use names and gentle pitch cues, unless the reader opts out',()=>{
  for(const pool of [[],[a]]){
    const play=planVoices(pair,'zh',pool).delivery
    assert.notEqual(play('阿宁').pitch,play('林舟').pitch)
    assert.equal(play().pitch,1)
    assert.equal(play('林舟').announce,true)
    assert.equal(planVoices(pair,'zh',pool,{...defaultVoices,names:'never'}).delivery('阿宁').announce,false)
    assert.deepEqual(planVoices(pair,'zh',pool,{...defaultVoices,enabled:false}).delivery('阿宁'),{pitch:1,announce:true})
  }
  assert.equal(planVoices(pair,'zh',[a,b],{...defaultVoices,names:'always'}).delivery('林舟').announce,true)
})
test('voice preferences round-trip without names, text or voice lists and reject malformed storage',()=>{
  const b=book('ferry')
  const prefs={...defaultVoices,names:'never',picks:{[roleId('林舟')]:voiceId(a)}}
  const notes=readNotes(b,{voices:{'zh-hans':prefs,xx:null,badField:'oops',en:{picks:{n:[],s20:7,name:'a',s9:-1},online:1,enabled:'true'}}})
  assert.deepEqual(notes.voices,{'zh-hans':prefs,en:{...defaultVoices,picks:{s20:7}}})
  assert.doesNotMatch(JSON.stringify(notes),/林舟|阿宁|Anna|urn:test/)
  assert.equal(readNotes({novel:{}},notes).voices,undefined)
})
