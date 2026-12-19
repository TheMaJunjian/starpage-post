import { MAX_VIDEO, MAX_VTT, VTT, externalVideo, mediaFiles, subtitleLanguages, type Media } from './video.ts'
import type { Finding, Input, Problem, Report } from './checks.ts'

function timestamp(text:string){
  const m=/^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/.exec(text)
  if(!m)return NaN
  return Number(m[1]??0)*3600+Number(m[2])*60+Number(m[3])+Number(m[4])/1000
}

// Keep captions plain and portable. No CSS, remote references or markup is inserted into the document.
export function parseVtt(text:string) {
  const blocks=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd().split(/\n(?:[ \t]*\n)+/)
  if(!/^WEBVTT(?:[ \t][^\n]*)?$/.test(blocks[0])||blocks[0].includes('-->')||text.includes('\0'))
    throw Error('请用 WEBVTT 开头，空一行再写时间与字幕。')
  const cues:{start:number;end:number;text:string}[]=[]
  for(const block of blocks.slice(1)){
    if(/^NOTE(?:[ \t\n]|$)/.test(block))continue
    const lines=block.split('\n')
    if(!lines[0].includes('-->'))lines.shift()
    const match=/^(\S+)[ \t]+-->[ \t]+(\S+)(?:[ \t]+.*)?$/.exec(lines.shift()?.trim()??'')
    const start=timestamp(match?.[1]??''),end=timestamp(match?.[2]??'')
    if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||start<(cues.at(-1)?.start??0)||
        !lines.join('').trim()||lines.some(s=>s.includes('-->')))
      throw Error('第 '+(cues.length+1)+' 条字幕的时间或文字有误。请按起始时间排列，使用 00:00:01.000 --> 00:00:03.000，条目间空一行。')
    if(cues.length>=20000)throw Error('字幕超过 20,000 条，请按集拆分。')
    cues.push({start,end,text:lines.join('\n')})
  }
  if(!cues.length)throw Error('字幕缺少可显示的条目。')
  return cues
}
export function decodeVtt(bytes:Uint8Array){
  if(bytes.length>MAX_VTT)throw Error('每份字幕最多 2 MiB。')
  try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
  catch{throw Error('字幕请保存为 UTF-8。')}
}

export function mediaProblem(path:string,size:number,head?:Uint8Array):Problem|undefined {
  const caption=VTT.test(path)
  if(!size)return {code:'empty_media',message:'视频或字幕文件为空。'}
  if(size>(caption?MAX_VTT:MAX_VIDEO))return {code:'media_too_large',message:caption?'每份字幕最多 2 MiB。':'仓库内单个视频不能超过 100 MiB。可改用公开 HTTPS 文件直链。'}
  if(!head)return
  const magic=new TextDecoder('latin1').decode(head.subarray(0,128))
  if(magic.startsWith('version https://git-lfs.github.com/'))return {code:'lfs_pointer',message:'这里是 Git LFS 指针，缺少实际视频或字幕文件。'}
  if(caption){
    try{parseVtt(decodeVtt(head))}
    catch(error){return {code:'invalid_vtt',message:error instanceof Error?error.message:'字幕无法读取。'}}
    return
  }
  const binary=new DataView(head.buffer,head.byteOffset,head.byteLength)
  const valid=head.length>=32&&(/\.webm$/i.test(path)?
    binary.getUint32(0)===0x1a45dfa3&&magic.includes('webm'):
    magic.slice(4,8)==='ftyp'&&binary.getUint32(0)>=12&&binary.getUint32(0)<size&&!/^(?:avif|heic|mif1|M4A )/.test(magic.slice(8)))
  if(!valid)return {code:'invalid_video',message:'文件头与视频格式不符，请使用真实的 MP4 或 WebM 文件并在浏览器试播。'}
}

type Reference={item:Media;field:string;chapter:number;page?:number}
export function checkMedia(input:Input,report:Report,add:(issue:Finding)=>void,paths:Set<string>,refs:Reference[]){
  if(!refs.length)return
  const media=refs.map(r=>r.item),files=mediaFiles(media)
  const external=new Set(media.filter(m=>externalVideo(m.src)).map(m=>m.src))
  const languageCounts=subtitleLanguages(media).map(code=>({code,covered:media.filter(m=>m.subtitles?.[code]).length}))
  const subtitles=files.filter(path=>VTT.test(path)).length
  report.media={items:refs.length,videoFiles:files.length-subtitles,subtitleFiles:subtitles,externalUnverified:external.size,languages:languageCounts}
  const norm=(path:string)=>path.normalize('NFC').toLowerCase()
  const actual=new Map<string,string>()
  if(input.files)for(const path of input.files)actual.set(norm(path),path)
  const seen=new Set<string>()
  for(const {item,field,chapter,page} of refs){
    const check=(path:string,key:string)=>{
      if(seen.has(path))return
      seen.add(path)
      const place={path,chapter,page,field:field+'.'+key,severity:'error' as const}
      if(paths.has(path))add({...place,code:'mixed_media',message:'音频与视频不能共用同一个文件。'})
      paths.add(path)
      if(!input.files)return
      if(!input.files.has(path)){
        const suggestion=actual.get(norm(path))
        if(suggestion)add({...place,suggestion,code:'path_case',message:'路径大小写或字符形式与文件不一致。'})
        else add({...place,code:VTT.test(path)?'missing_subtitle':'missing_video',message:VTT.test(path)?'缺少字幕文件。':'缺少视频文件。'})
        return
      }
      report.summary.checkedFiles++
      const issue=input.inspect?.(path,true)
      if(issue)add({...place,...issue})
    }
    if(!externalVideo(item.src))check(item.src,'src')
    for(const [lang,path] of Object.entries(item.subtitles??{}))check(path,'subtitles.'+lang)
  }
}
