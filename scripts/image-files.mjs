import {openSync,closeSync,readSync,readdirSync,fstatSync} from 'node:fs'
import {join} from 'node:path'
import {binaryFailure,imageProblem} from '../src/checks.ts'

export function inventory(root, prefix = '', excluded = {count:0}) {
  const files = []
  for (const entry of readdirSync(join(root,prefix), {withFileTypes:true})) {
    if (entry.name.startsWith('.') || ['node_modules','__MACOSX'].includes(entry.name) ||
      entry.isSymbolicLink() || (!entry.isFile() && !entry.isDirectory())) {
      excluded.count++
      continue
    }
    const path = prefix ? prefix + '/' + entry.name : entry.name
    if (entry.isFile()) files.push(path)
    if (entry.isDirectory()) files.push(...inventory(root,path,excluded))
  }
  return files
}

export function examine(path, absolute) {
  let file
  try {
    file = openSync(absolute,'r')
    const header = Buffer.alloc(80)
    const size = fstatSync(file).size
    const read = readSync(file,header,0,header.length,0)
    return imageProblem(path,size,header.subarray(0,read))
  } catch { return binaryFailure }
  finally { if (file !== undefined) closeSync(file) }
}
