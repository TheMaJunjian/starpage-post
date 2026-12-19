import { encodePath, PROJECT, PROJECT_URL, PUBLIC_URL } from './sources.ts'
import type { RepoSource } from './model.ts'

// The guide, the machine-readable handoff and the Issue parser share the same contract.
export const publishRequest='我确认有权公开这部定稿，请按 '+PUBLIC_URL+'ai.txt 发布到我的 GitHub 公开作品仓库（需要时新建），用我的账号公开提交星页书城自动上架，核实后给我阅读链接。'
export const autoTitle='[星页自动上架]'
export const listingForm=PROJECT_URL+'/issues/new?template=auto-list.yml'
export const manualForm=PROJECT_URL+'/issues/new?template=listing.yml'
export const formBody=(manifest:string)=>'### 公开清单\n\n'+manifest

export const manifestLink=(source:RepoSource)=>'https://github.com/'+source.repo+'/blob/'+
  encodePath([source.ref,source.path,source.video?'video.json':source.novel?'novel.json':'comic.json'].filter(Boolean).join('/'))

export function acceptsSource(source:RepoSource) {
  return !source.file&&source.repo.toLowerCase()!==PROJECT.toLowerCase()&&
    /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,99}$/.test(source.ref)&&!/^([a-f\d]{40})$/i.test(source.ref)&&
    (!source.path||source.path.split('/').every(part=>!part.startsWith('.')&&
      !/[?#%<>\p{Cc}\u200b-\u200f]/u.test(part)))&&manifestLink(source).length<=3500
}

export function submissionLink(source?:RepoSource) {
  if (!source || !acceptsSource(source)) return listingForm
  const url=new URL(listingForm)
  url.searchParams.set('manifest',manifestLink(source))
  return url.href
}
