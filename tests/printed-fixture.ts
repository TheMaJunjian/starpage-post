// Invented locators and lines, no creator files. Tests use one reusable image.
const letter={id:'last',kind:'letter',text:'请在雨停后回来',rect:[.62,.62,.23,.12]}
const panels=[
  {id:'a',rect:[0,0,1,.3],outline:[[0,0],[1,0],[1,.3],[.48,.3],[.48,.22],[.16,.22],[.16,.3],[0,.3]]},
  {id:'b',rect:[0,.22,1,.28],outline:[[0,.3],[.16,.3],[.16,.22],[.48,.22],[.48,.3],[1,.3],[1,.5],[0,.5]]},
  {id:'c',rect:[0,.5,.5,.5]},{id:'d',rect:[.5,.5,.5,.5]}
]
const opening=[
  {id:'first',speaker:'甲',text:'在等谁？',panelId:'a',regions:[{rect:[.04,.04,.2,.1]}]},
  {id:'second',speaker:'乙',text:'等雨停。',panelId:'b',regions:[
    {rect:[.16,.22,.32,.16],outline:[[.16,.28],[.24,.22],[.46,.22],[.48,.36],[.16,.38]]},
    {rect:[.53,.34,.25,.12]}]},
  {id:'again',speaker:'乙',text:'等雨停。',panelId:'b'},
  {id:'silent',kind:'action',text:'她合上了伞。',panelId:'c'}
]
export const sample={
  title:'等雨停',language:'zh-Hans',author:'测试',
  chapters:[{title:'第 13 卷 寄给海的七封信',pages:[
    {src:'one.webp',title:'坏天气',episode:256,panels,
      transcript:[...opening,{id:'end',speaker:'甲',text:'明天见。',panelId:'d'}],
      text:'在等谁？\n乙　等雨停。\n明天见。',
      translations:{en:{lines:{first:'Waiting for whom?',second:'For the rain to stop.',end:'See you.'}}}},
    {src:'two.webp',panels,sceneText:[letter],
      transcript:[...opening.slice(0,3),{id:'third',speaker:'甲',text:'雨停了。',panelId:'c'},
        {id:'post',kind:'scene',sceneId:'last',panelId:'d'}],
      translations:{en:{sceneText:{last:'Please return after the rain.'}}}},
    {src:'three.webp',panels:panels.slice(0,2),text:'第一行\n第二行',sceneText:[{...letter,rect:[.6,.32,.22,.1]}]},
    {src:'four.webp',transcript:[{id:'m',speaker:'甲',text:'……'},{id:'silence',kind:'pause',ms:450},{id:'n',kind:'narration',text:'次日。'}]},
  ]},{title:'番外 巴菲特篇',pages:['s1.webp','s2.webp','s3.webp','s4.webp']}],
  reading:[
    {kind:'echo',at:{ch:1,page:1,line:'end'},to:{ch:1,page:1,line:'first'},title:'第一把伞'},
    {kind:'character',at:{ch:1,page:1,line:'second'},title:'乙的名字',text:'角色资料'},
    {kind:'description',at:{ch:1,page:3,panel:'b'},text:'第二格的动作'}
  ],
  routes:[{id:'rain',title:'伞的去处',description:'完结后再看',
    revealAt:{ch:1,page:1,line:'end'},stops:[{at:{ch:1,page:1,line:'first'},title:'起点'},{at:{ch:1,page:1,line:'end'}}]}]
}

export function longComic(){
  let n=0,k=0
  const spots:{ch:number;page:number}[]=[]
  const chapters=Array.from({length:23},(_,c)=>({
    title:c===22?'番外 巴菲特篇':'第 '+(c+1)+' 卷 海风',
    pages:Array.from({length:c===22?5:c<20?20:15},(_,p)=>{
      const page=n++,count=page<400?3:2
      spots.push({ch:c+1,page:p+1})
      const panels=Array.from({length:count},(_,i)=>({id:'p'+i,rect:[0,i/count,1,1/count]}))
      const transcript=Array.from({length:page<33?5:4},(_,i)=>{
        const seq=k++,panel=Math.min(count-1,Math.floor(i/2)),y=(panel+.08+(i%2)*.45)/count
        const regions=[{rect:[.08,y,.21,.06]}]
        if(seq<1219)regions.push({rect:[.37,y,.14,.06]})
        return {id:'line'+seq,speaker:i%2?'乙':'甲',text:'风声 '+(seq+1),panelId:'p'+panel,regions}
      })
      return {src:'p'+(page+1)+'.webp',...page<430&&{episode:page+1},panels,transcript}
    })
  }))
  let start=0
  const routes=Array.from({length:36},(_,i)=>{
    const end=start+(i<11?7:6)
    const stops=spots.slice(start,end).map(at=>({at}))
    start=end
    return {id:'route'+i,title:'风向 '+i,stops}
  })
  const reading=spots.slice(0,422).map(at=>({kind:'description',at:{...at,panel:'p1'},text:'窗帘摆动。'}))
  return {title:'海风长篇测试',chapters,routes,reading}
}
