import { encode } from 'uqr'
import type { Box } from './crop.ts'

export type Credit={title:string;author:string;chapter:number;page:number;location?:string;url:string}
const ink='#14294a', red='#ae4527', cream='#fffaf0'
const font='"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif'

// Snapshot exactly the image currently visible, including the lite edition.
// Bound memory for tall strip pages and freeze any animated frames.
export function snapshot(canvas:HTMLCanvasElement,image:HTMLImageElement) {
  const width=image.naturalWidth,height=image.naturalHeight
  if (!image.complete || !width || !height) throw new Error('请等待本页加载完毕后再试。')
  const scale=Math.min(1,2560/width,6400/height,Math.sqrt(8_000_000/(width*height)))
  canvas.width=Math.max(1,Math.round(width*scale))
  canvas.height=Math.max(1,Math.round(height*scale))
  const ctx=canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器暂时无法制作图片。')
  ctx.drawImage(image,0,0,canvas.width,canvas.height)
  try { ctx.getImageData(0,0,1,1) }
  catch { throw new Error('图片来源未允许跨域导出，仍可分享阅读链接。') }
}

// Keep the full byline, even if the title or the author wraps.
function lines(ctx:CanvasRenderingContext2D,text:string,width:number) {
  const result:string[]=[]
  let line=''
  for (const c of text.replace(/[\r\n\t]+/g,' ')) {
    if (line && ctx.measureText(line+c).width>width) {result.push(line);line=''}
    line+=c
  }
  return [...result,line]
}
export function qr(url:string) {
  try { return encode(url,{border:4,ecc:'M'}) }
  catch { throw new Error('阅读链接过长，暂时无法生成清晰的二维码。请直接分享链接。') }
}
export function drawCard(canvas:HTMLCanvasElement,page:HTMLCanvasElement,boxes:Box[],credit:Credit,code:ReturnType<typeof qr>) {
  const ctx=canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器暂时无法制作明信片。')
  const width=1080,edge=44,inner=width-edge*2
  const ratios=boxes.map(b=>b.h*page.height/(b.w*page.width))
  const full=ratios.reduce((sum,n)=>sum+n,0)
  const imageWidth=Math.max(1,Math.min(inner,Math.round(2050/full)))
  const heights=ratios.map(ratio=>Math.max(1,Math.round(ratio*imageWidth)))
  const artEnd=heights.reduce((sum,h)=>sum+h,0)+16*(boxes.length-1)+edge
  const dot=Math.max(2,Math.ceil(206/code.size))
  const stamp=code.size*dot
  const textWidth=inner-stamp-48
  const titleFont='700 52px '+font,authorFont='500 32px '+font
  ctx.font=titleFont
  const title=lines(ctx,credit.title,textWidth)
  ctx.font=authorFont
  const byline=lines(ctx,'作者  '+credit.author,textWidth)
  const textHeight=title.length*68+byline.length*45+113
  const footerHeight=Math.max(stamp+48,textHeight)
  canvas.width=width
  canvas.height=artEnd+76+footerHeight+edge
  ctx.fillStyle=cream
  ctx.fillRect(0,0,width,canvas.height)
  ctx.imageSmoothingEnabled=true
  ctx.imageSmoothingQuality='high'
  let y=edge
  for (const [i,b] of boxes.entries()) {
    ctx.drawImage(page,b.x*page.width,b.y*page.height,b.w*page.width,b.h*page.height,
      Math.round((width-imageWidth)/2),y,imageWidth,heights[i])
    y+=heights[i]+16
  }

  // Airmail edging and a perforated fold between the art and the address.
  ctx.strokeStyle='#b3a993'
  ctx.lineWidth=2
  ctx.setLineDash([8,10])
  ctx.beginPath()
  ctx.moveTo(edge,artEnd+39)
  ctx.lineTo(width-edge,artEnd+39)
  ctx.stroke()
  ctx.setLineDash([])
  for (let i=0;i<24;i++) {
    ctx.fillStyle=i%2?ink:red
    const x=i*45
    ctx.beginPath()
    ctx.moveTo(x,canvas.height)
    ctx.lineTo(x+13,canvas.height-12)
    ctx.lineTo(x+42,canvas.height-12)
    ctx.lineTo(x+29,canvas.height)
    ctx.fill()
  }
  y=artEnd+76+Math.round((footerHeight-textHeight)/2)
  ctx.textBaseline='middle'
  ctx.fillStyle=red
  ctx.font='600 28px '+font
  ctx.fillText('✦  星页邮局   /   STARPAGE POST',edge,y+17,textWidth)
  y+=56
  ctx.fillStyle=ink
  ctx.font=titleFont
  for (const line of title) {ctx.fillText(line,edge,y+31);y+=68}
  ctx.font=authorFont
  for (const line of byline) {ctx.fillText(line,edge,y+22);y+=45}
  ctx.fillStyle='#4c5f77'
  ctx.font='500 30px '+font
  ctx.fillText(credit.location||'第 '+credit.chapter+' 话   ·   第 '+credit.page+' 页',edge,y+32,textWidth)

  const sx=width-edge-stamp,sy=artEnd+76+Math.round((footerHeight-stamp-48)/2)
  ctx.fillStyle='#fff'
  ctx.fillRect(sx,sy,stamp,stamp)
  ctx.fillStyle=ink
  code.data.forEach((row,j)=>row.forEach((on,i)=>{
    if (on) ctx.fillRect(sx+i*dot,sy+j*dot,dot,dot)
  }))
  ctx.textAlign='center'
  ctx.font='500 26px '+font
  ctx.fillText('扫码读这一页',sx+stamp/2,sy+stamp+29)
}
