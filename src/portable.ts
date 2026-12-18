import { blocksOf, type Novel } from './novel.ts'
import type { Comic, Page } from './model.ts'
import { printedText } from './transcript.ts'
import { transcript } from './guided.ts'

const header='<?xml version="1.0" encoding="UTF-8"?>'
const xml=(s:string)=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|\p{Surrogate}/gu,'')
  .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;')
const bytes=(s:string)=>new TextEncoder().encode(s)
const html=(lang:string,title:string,body:string)=>header+
  '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="'+xml(lang)+'" lang="'+xml(lang)+'"><head><title>'+
  xml(title)+'</title></head><body>'+body+'</body></html>'

// Materialize only the chapters returned by the release selection. Never
// interpret user Markdown as executable HTML, CSS or remote resources.
export async function portableNovel(novel:Novel,files:File[],format:'epub'|'txt'){
  const {zipSync}=await import('fflate')
  const lang=novel.language||'und'
  const title=xml(novel.title)
  const parts=[novel.title,novel.author,novel.description].filter(Boolean)
  const manifest=['<item id="nav" properties="nav" href="nav.xhtml" media-type="application/xhtml+xml"/>']
  const spine:string[]=[],nav:string[]=[]
  const entries:Record<string,Uint8Array>={}
  let size=0
  const index=new Map(files.map(f=>[f.name,f]))
  for(const [i,chapter] of novel.chapters.entries()){
    const file=index.get(chapter.src)
    if(!file)throw Error('缺少正文 '+chapter.src)
    size+=file.size
    if(size>80*1024*1024)throw Error('正文较大，请分卷导出电子书。')
    const rows=blocksOf(await file.text(),chapter.src,chapter.title)
    const id='c'+(i+1),href=id+'.xhtml'
    const markdown=/\.m(?:d|arkdown)$/i.test(chapter.src)
    const prose=rows.map(({text,kind})=>{
      if(kind==='break')return '<hr/>'
      const esc=xml(text)
      const body=markdown?esc.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>'):esc
      if(kind==='quote')return '<blockquote><p>'+body+'</p></blockquote>'
      return kind==='heading'?'<h2>'+body+'</h2>':'<p>'+body+'</p>'
    })
    parts.push(chapter.title,rows.map(r=>r.kind==='break'?'* * *':markdown?r.text.replace(/\*\*([^*]+)\*\*/g,'$1'):r.text).join('\n\n'))
    if(format==='txt')continue
    const heading=xml(chapter.title)
    entries['EPUB/'+href]=bytes(html(lang,chapter.title,'<h1>'+heading+'</h1>'+prose.join('')))
    nav.push('<li><a href="'+href+'">'+heading+'</a></li>')
    manifest.push('<item id="'+id+'" href="'+href+'" media-type="application/xhtml+xml"/>')
    spine.push('<itemref idref="'+id+'"/>')
  }
  if(format==='txt')return new Blob(['\uFEFF',parts.join('\n\n')+'\n'],{type:'text/plain;charset=utf-8'})
  const cover=index.get(novel.cover)
  if(cover){
    const ext=novel.cover.split('.').pop()!.toLowerCase().replace(/^jpg$/,'jpeg')
    if(!['png','gif','jpeg','webp'].includes(ext))throw Error('请使用 PNG、JPEG、WebP 或 GIF 封面，或移除封面后导出 EPUB。')
    manifest.push('<item id="cover" properties="cover-image" href="cover.'+ext+'" media-type="image/'+ext+'"/>')
    entries['EPUB/cover.'+ext]=new Uint8Array(await cover.arrayBuffer())
  }
  const opf=header+'<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="'+xml(lang)+'">'+
    '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:'+crypto.randomUUID()+'</dc:identifier>'+
    '<dc:title>'+title+'</dc:title><dc:language>'+xml(lang)+'</dc:language>'+
    (novel.author?'<dc:creator>'+xml(novel.author)+'</dc:creator>':'')+
    (novel.description?'<dc:description>'+xml(novel.description)+'</dc:description>':'')+
    '<meta property="dcterms:modified">'+new Date().toISOString().slice(0,19)+'Z</meta></metadata>'+
    '<manifest>'+manifest.join('')+'</manifest><spine>'+spine.join('')+'</spine></package>'
  const zip=zipSync({
    mimetype:[bytes('application/epub+zip'),{level:0}],
    'META-INF/container.xml':bytes(header+'<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
    'EPUB/book.opf':bytes(opf),
    'EPUB/nav.xhtml':bytes(html(lang,novel.title,'<nav epub:type="toc"><h1>'+title+'</h1><ol>'+nav.join('')+'</ol></nav>')),
    ...entries,
  },{level:5})
  return new Blob([Uint8Array.from(zip)],{type:'application/epub+zip'})
}

type PortablePage={name:string;chapter?:string;frames:string;description?:string}
export function portableFrames(p:Page,w:number,h:number){
  return (p.panels??[]).map(panel=>{
    const [x,y,width,height]=panel.rect
    const points=panel.outline??[[x,y],[x+width,y],[x+width,y+height],[x,y+height]]
    return '<frame points="'+points.map(([px,py])=>Math.round(px*(w-1))+','+Math.round(py*(h-1))).join(' ')+'"/>'
  }).join('')
}
export function comicMetadata(comic:Comic,cover:string,pages:PortablePage[]){
  const author=xml(comic.author),title=xml(comic.title)
  const info=header+'<ComicInfo><Title>'+title+'</Title>'+
    (comic.description?'<Summary>'+xml(comic.description)+'</Summary>':'')+
    '<Writer>'+author+'</Writer><PageCount>'+(pages.length+Number(cover!==pages[0].name))+'</PageCount>'+
    (comic.language?'<LanguageISO>'+xml(comic.language.split('-')[0])+'</LanguageISO>':'')+
    (comic.direction==='rtl'?'<Manga>YesAndRightToLeft</Manga>':'')+'</ComicInfo>'
  const acbf=header+'<ACBF xmlns="http://www.acbf.info/xml/acbf/1.1"><meta-data><book-info>'+
    (author?'<author><nickname>'+author+'</nickname></author>':'')+
    '<book-title>'+title+'</book-title><genre>other</genre>'+
    '<coverpage><image href="'+xml(cover)+'"/></coverpage></book-info></meta-data><body>'+
    pages.map(p=>'<page>'+(p.chapter?'<title>'+xml(p.chapter)+'</title>':'')+'<image href="'+xml(p.name)+'"/>'+p.frames+'</page>').join('')+
    '</body></ACBF>'
  return {info,acbf}
}
export function comicWords(p:Page,language:string) {
  const t=p.translations?.[language]
  const text=language?t?.text:p.text
  const printed=printedText(p,language)
  const lines=p.dialogue&&(!language||t?.lines)?transcript(p.dialogue,t?.lines):''
  const referenced=new Set(p.transcript?.map(r=>r.sceneId))
  const signs=p.sceneText?.filter(s=>!referenced.has(s.id)).map(s=>language&&t?.sceneText&&Object.hasOwn(t.sceneText,s.id)?t.sceneText[s.id]:language?undefined:s.text).filter(Boolean).join('\n')
  return [...new Set([language?t?.alt:p.alt,printed||text,lines,signs].filter(Boolean))].join('\n')
}
