import { Zip, ZipPassThrough } from 'fflate'

// fflate emits synchronous chunks for stored files. Apply disk backpressure after each
// megabyte and keep the target uncommitted until the central directory has been written.
export function zipWriter(signal:AbortSignal,sink?:WritableStreamDefaultWriter<Uint8Array<ArrayBuffer>>){
  const parts:Blob[]=[]
  let complete=false,size=0,count=0
  const output:Uint8Array<ArrayBuffer>[]=[]
  const tooLarge=()=>Error('文件过多或总量超过 ZIP 格式限制，无法生成完整压缩包。')
  const zip=new Zip((error,bytes,final)=>{
    if(error)throw error
    size+=bytes.byteLength
    if(size>4_294_967_000)throw tooLarge()
    if(bytes.length){
      if(sink)output.push(Uint8Array.from(bytes))
      else parts.push(new Blob([bytes]))
    }
    if(final)complete=true
  })
  async function flush(){
    if(sink)for(const block of output){
      signal.throwIfAborted()
      await sink.write(block)
    }
    output.length=0
  }
  return {
    async add(path:string,file:Blob){
      signal.throwIfAborted()
      if(++count>=65535||size+file.size>4_200_000_000)throw tooLarge()
      if(!file.size)throw Error('不能打包空文件。')
      const entry=new ZipPassThrough(path)
      zip.add(entry)
      const chunkSize=1024*1024
      for(let offset=0;offset<file.size;offset+=chunkSize){
        const chunk=await file.slice(offset,offset+chunkSize).arrayBuffer()
        signal.throwIfAborted()
        entry.push(new Uint8Array(chunk),offset+chunkSize>=file.size)
        if(sink)await flush()
      }
    },
    async finish(){
      signal.throwIfAborted()
      zip.end()
      if(!complete)throw Error('未能生成完整压缩包，请重试。')
      await flush()
      signal.throwIfAborted()
      if(sink)await sink.close()
      return new Blob(parts,{type:'application/zip'})
    },
    stop(){zip.terminate();if(sink)void sink.abort().catch(()=>{})},
  }
}
