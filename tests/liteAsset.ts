import { readFileSync } from 'node:fs'
import { imagePaths, parseManifest } from '../src/model.ts'

export function liteAsset(id:string,path:string){
  const index=JSON.parse(readFileSync('public/lite/'+id+'/lite.json','utf8'))
  const comic=parseManifest(JSON.parse(readFileSync('public/samples/'+id+'/comic.json','utf8')))
  const n=imagePaths(comic).indexOf(path)
  if(n<0)throw Error('Unknown sample asset '+path)
  return './lite/'+id+'/images/'+index.images[n][0]+'.webp'
}
