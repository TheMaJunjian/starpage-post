import {getCommission,listCommissions,listReplies} from '../src/commissionFeed.ts'
import {board,detailUrl,issueUrl,shareUrl,workUrl} from '../src/commissions.ts'

const describe=c=>({...c,url:shareUrl(c.number),gallery:detailUrl(c.number),post:issueUrl(c.number)})
const help='node list-commissions.mjs [open|closed|委托编号] [页码]\n只读取作品广场的公开创作委托，一次一页。传入编号时一并读取一页有效回复。'
async function run([mode='open',page='1',...extra]) {
  if (mode==='--help') return console.log(help)
  if (extra.length||!/^[1-9]\d{0,4}$/.test(page)||Number(page)>10000) throw Error(help)
  const header={...board,untrusted:true,readOnly:true}
  let result
  if (mode==='open'||mode==='closed') {
    const part=await listCommissions(mode,Number(page))
    result={...part,items:part.items.map(describe)}
  } else {
    if (!/^[1-9]\d{0,8}$/.test(mode)) throw Error(help)
    const entry=await getCommission(Number(mode))
    const replies=entry.comments?await listReplies(entry.number,Number(page)):{items:[],page:Number(page)}
    result={commission:describe(entry),replies:{...replies,items:replies.items.map(({authorId,...r})=>({
      ...r,...(r.source&&{reader:workUrl(r.source)}),comment:issueUrl(entry.number)+'#issuecomment-'+r.id,
    }))}}
  }
  console.log(JSON.stringify({...header,...result},null,2))
}
run(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1})
