import { isObject, relative } from './manifest.ts'
import type { Comic } from './model.ts'
import type { Novel } from './novel.ts'

export type AudioMap = Record<string,string>
export const AUDIO=/\.(wav|mp3|m4a|ogg|opus|webm)$/i
export const maxClip=12*1024*1024

// Page keys are script ids. Novel keys are 1-based paragraphs or paragraph.sentence.
export function readAudio(value:unknown,where:string,reading=false,lines?:readonly {id:string;kind?:string}[]):AudioMap|undefined {
  if(value===undefined)return
  try{
    if(!isObject(value)||!Object.keys(value).length)throw Error(where+' 的 audio 应为非空的编号到配音文件的映射。')
    const ids=lines&&new Set(lines.filter(x=>x.kind!=='pause').map(x=>x.id))
    const result:AudioMap=Object.create(null)
    for(const [id,path] of Object.entries(value)){
      if(ids?!ids.has(id):!/^([1-9]\d{0,4})(\.[1-9]\d{0,4})?$/.test(id)||Number(id.split('.')[0])>20000){
        throw Error(where+'.audio.'+id+(ids?' 必须引用本页的非停顿原句编号。':' 应填写段号或段号.句号，从 1 开始。'))
      }
      if(!ids&&id.includes('.')&&Object.hasOwn(value,id.split('.')[0]))throw Error(where+' 同一段请选择整段或逐句配音。')
      const file=relative(path,where+'.audio.'+id)
      if(!AUDIO.test(file)||/[?#%]/.test(file)||file.split('/').some(x=>x.startsWith('.')))throw Error(where+'.audio.'+id+' 请使用作品目录中的 WAV、MP3、M4A、Ogg、Opus 或 WebM 音频。')
      result[id]=file
    }
    return result
  }catch(error){if(!reading)throw error}
}

export function audioFiles(work:Comic|Novel){
  const files=new Set<string>()
  for(const ch of work.chapters)for(const item of 'pages' in ch?ch.pages:[ch]){
    for(const name of Object.values(item.audio??{}))files.add(name)
  }
  return [...files]
}

export function audioType(bytes:Uint8Array){
  const magic=(offset:number,s:string)=>[...s].every((c,i)=>bytes[offset+i]===c.charCodeAt(0))
  if(bytes.length<12)return
  if(magic(0,'RIFF')&&magic(8,'WAVE'))return 'audio/wav'
  if(magic(0,'ID3')||bytes[0]===255&&(bytes[1]&0xe0)===0xe0)return 'audio/mpeg'
  if(magic(0,'OggS'))return 'audio/ogg'
  if(magic(0,'\x1a\x45\xdf\xa3'))return 'audio/webm'
  if(magic(4,'ftyp'))return 'audio/mp4'
}

export function audioProblem(path:string,size:number,head?:Uint8Array){
  if(!size||size>maxClip)return {code:'audio_size',message:'每段配音应非空，最大 12 MiB。'}
  if(!head)return
  const expected:Record<string,string>={wav:'wav',mp3:'mpeg',ogg:'ogg',opus:'ogg',m4a:'mp4',webm:'webm'}
  if(audioType(head)!=='audio/'+expected[path.split('.').pop()!.toLowerCase()])return {code:'invalid_audio',message:'配音文件头与扩展名不符，请核对文件并试听。'}
}

// Split only at end punctuation. Offsets always index the visible UTF-16 text,
// excluding Markdown delimiters and the reader's margin notes.
export function sentences(text:string){
  const pieces:{start:number;end:number}[]=[]
  let from=0
  const append=(end:number)=>{
    const body=text.slice(from,end)
    if(body.trim())pieces.push({start:from+body.length-body.trimStart().length,end:from+body.trimEnd().length})
    from=end
  }
  for(const m of text.matchAll(/(?:[。？！!?]+|…{2,}|[.]+(?=[\s"”’」』)]|$))[”’"」』】）)]*/gu))append(m.index!+m[0].length)
  append(text.length)
  return pieces
}

export function parseCut(v:unknown){
  if(typeof v!=='string'||!/^\d{1,7}\.\d{1,7}\.\d{1,10}$/.test(v))return
  const [start,end,hash]=v.split('.').map(Number)
  if(start<end&&end<=8388608&&hash<=0xffffffff)return {start,end,hash}
}

export function proseText(text:string,markdown:boolean){
  return markdown?text.replace(/\*\*([^*\n]+)\*\*/g,'$1'):text
}
