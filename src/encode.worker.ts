import encode from '@jsquash/webp/encode.js'

// Only browsers without a native WebP encoder load this site-hosted fallback.
self.onmessage=async ({data}:{data:{pixels:ImageData;quality:number}})=>{
  try {
    const bytes=await encode(data.pixels,{quality:data.quality,method:4,use_sharp_yuv:1})
    self.postMessage(bytes,{transfer:[bytes]})
  } catch {
    self.postMessage(null)
  }
}
