import { acceptsSource } from './autoListing.ts'
import { inspectVideo } from './videoChecks.ts'
import { mediaProblem } from './mediaChecks.ts'
import { metadata, novelMetadata, videoMetadata } from './catalog.ts'
import { inspectComic, imageProblem, type Input } from './checks.ts'
import { inspectNovel, chapterProblem } from './novelChecks.ts'
import { TEXT } from './novel.ts'
import { MAX_MANIFEST, type RepoSource } from './model.ts'
import { listRepository, manifestPaths, rawUrl, repoSource, requestText } from './sources.ts'

export type BrowseKind='comic'|'novel'|'video'|'all'
export type Collection={
  paths:RepoSource[]
  base:string
  tree:Awaited<ReturnType<typeof listRepository>>
}
function discover(source:RepoSource,tree:Collection['tree'],kind:BrowseKind) {
  const paths:RepoSource[]=[]
  for(const file of manifestPaths([...tree.keys()])){
    if(kind!=='all'&&file.split('/').at(-1)!==kind+'.json') continue
    try {
      const item=repoSource(source.repo,source.ref,[source.path,file].filter(Boolean).join('/'))
      if(acceptsSource(item)) paths.push(item)
    } catch { /* An unrelated, unsupported directory cannot block a valid sibling. */ }
  }
  return {paths,base:source.path,tree}
}
function directory(source:RepoSource,collection:Collection) {
  const prefix=source.path.slice(collection.base.length).replace(/^\//,'')
  if(!prefix) return collection.tree
  const files:Collection['tree']=new Map()
  for(const [path,item] of collection.tree) {
    if(path.startsWith(prefix+'/')) files.set(path.slice(prefix.length+1),item)
  }
  return files
}

// Validate a listing with the reader's parsers. Fetch only a tree and a
// manifest; the admission worker independently verifies the public media.
export async function previewListing(source:RepoSource,signal:AbortSignal,browse?:BrowseKind,collection?:Collection) {
  if (!acceptsSource(source)) throw Error('请用作品所在的公开分支和目录。单篇 TXT 或 Markdown 可直接读，上架前请作者准备 novel.json。')
  const index=collection?directory(source,collection):await listRepository(source,signal)
  const novel=!!source.novel,video=!!source.video
  const name=video?'video.json':novel?'novel.json':'comic.json'
  if(browse){
    const found=discover(source,index,browse)
    if(found.paths.length>1 || (found.paths.length===1&&!index.has(name))) return {choices:found}
  }
  const manifest=index.get(name)
  if (!manifest) {
    if(!video&&index.has('video.json'))throw Error('这里有视频清单。请粘贴 video.json 的 GitHub 文件链接。')
    if (!novel&&index.has('novel.json')) throw Error('这里有小说清单。请直接粘贴 novel.json 的 GitHub 文件链接。')
    throw Error('这个目录没有 '+name+'。可以先试读，或让作者的 AI 根据已有成稿整理清单。')
  }
  if ((manifest.size??0)>MAX_MANIFEST) throw Error('清单超过 4 MiB，暂时无法读取。')
  const text=await requestText(rawUrl(source,name),signal)
  const input:Input={scope:'repository',files:new Set(index.keys()),text:text??undefined,
    inspect:(path,media)=>{
      const size=index.get(path)?.size
      if (size!==undefined) return media?mediaProblem(path,size):TEXT.test(path)?chapterProblem(size):imageProblem(path,size)
    }}
  const result=video?inspectVideo(input):novel?inspectNovel(input):inspectComic(input)
  const {report}=result
  const failed=report.issues.find(item=>item.severity==='error')
  if (!report.ok) throw Error([failed?.path,failed?.message].filter(Boolean).join(' · ')||'请先修正清单。')
  const work='video' in result&&result.video?videoMetadata(source,result.video):
    'novel' in result&&result.novel?novelMetadata(source,result.novel):
    'comic' in result&&result.comic?metadata(source,result.comic):undefined
  if (!work) throw Error('清单无法读取，请先检查清单格式。')
  const missing=[!work.author&&'署名',!work.intro.trim()&&'简介首行',!work.tags.length&&'题材'].filter(Boolean)
  if (missing.length) throw Error('清单可以试读，上架还需要'+missing.join('、')+'。')
  if (work.tags.length>10||work.tags.some(t=>t.length>30)) throw Error('书城最多展示 10 个题材，每项最多 30 字。')
  return {preview:{...(report.media?.externalUnverified&&{external:true}),trailer:!!work.preview,title:work.title,author:work.author,credits:work.credits,commission:work.commission,kind:video?'动画短剧':novel?'小说':work.preview?'漫画预告':'漫画',
    length:video?work.count+' 集':novel?work.count+' 章':work.pages+' 页',name}}
}
