import { PUBLIC_URL } from './sources.ts'
import { publishRequest } from './autoListing.ts'

export type PublishMode='auto'|'map'|'copy'|'enhance'
export type Medium='comic'|'novel'|'preview'|'video'
type Choice={label:string;cost:string;detail:string;publish:string;plan:string}
const url=PUBLIC_URL+'ai.txt'
const authorized='我确认有权公开这部定稿，请按 '+url+' '
const submit='，用我的账号公开提交星页书城自动上架，核实后给我阅读链接。'

export const publishModes:Record<PublishMode,Choice>={
  auto:{
    label:'让 AI 判断',cost:'改动最少',
    detail:'已公开且文件可直接用时只整理清单。原稿在私库或需要转换时，另做发布副本。增强阅读由你另选。',
    publish:publishRequest,
    plan:'比较原样接入、整理发布副本和增强阅读，推荐改动最少的可行方案',
  },
  map:{
    label:'原样接入',cost:'只整理清单',
    detail:'适合文件已公开、目录可直接用的作品。保留文件名、顺序、图片和正文，仅新增或更新作品清单。',
    publish:authorized+'原样接入我的公开作品仓库，只新增或更新清单，不移动、转换或修改原文件'+submit,
    plan:'检查原样接入是否可行，说明只加清单能否沿用已有文件和相对路径',
  },
  copy:{
    label:'整理发布副本',cost:'单独整理文件',
    detail:'适合私人创作库或文件分散的作品。只在独立副本里整理获准公开的文件，保留原稿和原有编排。',
    publish:authorized+'整理独立发布副本，保留原稿和原编排，只将核准文件发布到我的 GitHub 公开作品仓库（需要时新建）'+submit,
    plan:'规划一份独立发布副本，说明文件对应关系、需要的转换和应留在本地的资料',
  },
  enhance:{
    label:'增强阅读',cost:'复用素材与标注',
    detail:'先复用已有资料，按需整理阅读标注。需要新素材或改稿的效果先说明收益和成本，等你单独决定。',
    publish:authorized+'增强阅读，只用已核准公开的素材和可核实的标注，不改稿，发布到我的 GitHub 公开作品仓库（需要时新建）'+submit,
    plan:'评估增强阅读，分开列出能直接复用、需要标注、需要新素材或修改作品的功能及成本',
  },
}
export const enhanceHints:Record<Medium,string>={
  comic:'例如用坐标逐格阅读，用剧本做对白稿，或关联现成录音、短片。',
  video:'例如复用已有分集、原视频和多语言字幕，不另做漫画或小说。',
  novel:'例如复用已有分章、段落译文、导读线索和逐句配音。',
  preview:'例如用已核准的无剧透预告画格、台词、画内译文和配音。',
}
export const planRequest=(mode:PublishMode,format:Medium)=>{
  const focus=mode==='enhance'?enhanceHints[format]:''
  return '请读 '+url+' ，只根据本次对话和我已授权查看的资料，'+publishModes[mode].plan+
    '。'+focus+'只给建议，不改文件、不查公告或 Issue、不发布。'
}
