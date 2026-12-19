import { beginCheck, type Input, type Report } from './checks.ts'
import { checkMedia } from './mediaChecks.ts'
import { message } from './model.ts'
import { parseVideo, type Series } from './video.ts'

export function inspectVideo(input:Input):{report:Report;video?:Series}{
  const checked=beginCheck(input,false,true)
  if(!('add' in checked))return {report:checked.report}
  const {report,add,bad,data}=checked
  let video:Series
  try{video=parseVideo(data)}catch(error){return bad({code:'invalid_video_manifest',message:message(error)})}
  const s=report.summary
  s.title=video.title
  s.chapters=video.chapters.length
  const paths=new Set<string>()
  if(video.cover){
    paths.add(video.cover)
    s.images=1
    const here={path:video.cover,field:'cover'}
    if(input.files){
      if(!input.files.has(video.cover)){
        const suggestion=[...input.files].find(f=>f.normalize('NFC').toLowerCase()===video.cover.normalize('NFC').toLowerCase())
        bad({code:suggestion?'path_case':'missing_image',message:'找不到封面，请检查文件名和大小写。'},{...here,suggestion})
      }else{
        s.checkedFiles++
        const issue=input.inspect?.(video.cover)
        if(issue)bad(issue,here)
      }
    }
  }
  checkMedia(input,report,add,paths,video.chapters.map((item,i)=>({item,chapter:i+1,field:'chapters['+i+']'})))
  if(input.requireTrailer)bad({code:'missing_trailer',message:'视频是独立作品。漫画预告要求只适用于 comic.json。'})
  for(const {code,kind} of input.required??[]){
    if(kind==='images'||kind==='scene')bad({code:'unsupported_requirement',message:'视频只支持按字幕语言检查覆盖率。'})
    else{
      const missing=video.chapters.findIndex(c=>!c.subtitles?.[code])
      if(missing>=0)bad({code:'missing_subtitle_language',message:'缺少指定语言的字幕。'},
        {chapter:missing+1,field:'chapters['+missing+'].subtitles',language:code})
    }
  }
  if(input.release&&input.files){
    let extra=input.excludedEntries??0
    for(const path of input.files)if(path!=='video.json'&&!paths.has(path))extra++
    if(extra)bad({code:'extra_files',message:'发布目录中有 '+extra+' 项未引用内容。请另建目录，只复制 video.json 和确认公开的封面、视频及字幕。'},{field:'发布目录'})
  }
  report.ok=s.errors===0&&(!input.strict||!s.warnings)
  return {report,video}
}

export function looksLikeVideo(text:string){
  try{
    const data=JSON.parse(text.replace(/^\uFEFF/,''))
    const chapter=data?.chapters?.[0]
    return !!chapter&&typeof chapter==='object'&&!('pages' in chapter)&&
      ('subtitles' in chapter||/\.(mp4|webm)(?:$|[?#])/i.test(chapter.src)||/^https?:\/\//i.test(chapter.src))
  }catch{return false}
}
