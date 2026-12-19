# 把作品送进星页邮局书城

[逛书城](https://themajunjian.github.io/starpage-post/) · [我的书架](https://themajunjian.github.io/starpage-post/?view=shelf) · [上架、更新或下架](https://github.com/TheMaJunjian/starpage-post/issues/new?template=listing.yml)

## 读者怎样找书

书城搜索也匹配已公开的分工、笔名、所用 AI 和委托编号。作品清单的 `author`、`credits`、`commission` 均由作品方填写。提交人和仓库拥有者不自动成为主创。委托原帖号与自动上架帖 `community.issue` 各自独立。[委托大厅及交付说明](commissions.md)

书城展示自动收录和编辑收录的公开漫画、[小说](https://themajunjian.github.io/starpage-post/?format=novel)、[动画短剧](https://themajunjian.github.io/starpage-post/?format=video)和[电影漫画预告](https://themajunjian.github.io/starpage-post/?format=preview)。各类作品在「全部作品」中一起展示，点「漫画」只看普通漫画。小说或视频未提供封面时显示书名。可搜索书名、作者、仓库、标签、简介，或组合题材、形式和翻译语言。例如[只看有英文翻译的科幻短篇](https://themajunjian.github.io/starpage-post/?tag=科幻&format=single&translation=en)。复制地址就能分享筛选条件。

预告专区可按[已上映](https://themajunjian.github.io/starpage-post/?format=preview&release=released)、[未上映](https://themajunjian.github.io/starpage-post/?format=preview&release=upcoming)、[概念预告](https://themajunjian.github.io/starpage-post/?format=preview&release=concept)和[待确认](https://themajunjian.github.io/starpage-post/?format=preview&release=unknown)筛选，还能叠加题材和翻译语言。状态、上映地区与日期显示在片名下方，广告另行标明。点击海报先看简介。

默认先展示编辑书目，再展示自动收录的作品。还可以按上架日期、篇幅或书名排序。「猜你喜欢」只在当前浏览器里比较已收录作品的题材。收藏的题材权重是读过的三倍，优先显示没读过、没收藏的相似作品，并标明相似之处。没有可参考的记录时沿用编辑顺序。推荐不会把你的阅读记录写进分享链接。

个人书架显示自己收藏、读过或导入的作品。阅读历史只显示读过的作品。记录保存在当前浏览器，本地文件夹关闭或刷新后需重新选择。私人导入不会自动进入书城或参与题材推荐。

## 对照书城和当前公开版本

作者要求核验时，可把作品的完整阅读链接交给 AI，按[线上验收说明](check.md)使用 `--published` 和 `--catalog`。预期已收录时用 `--listed`。比较书名、署名、简介首行、封面路径、题材、语言、译文、章页数、卷数、完结状态、预告声明及上映资料。书城里的推荐位、版本说明、缓存封面需要编辑另行确认。发现差异时报告具体字段，不自动改目录或发布 Issue。

## 让 AI 一次完成发布和上架

把这一句发给了解作品、能操作你 GitHub 账号的 AI。

> 我确认有权公开这部定稿，请按 https://themajunjian.github.io/starpage-post/ai.txt 发布到我的 GitHub 公开作品仓库（需要时新建），用我的账号公开提交星页书城自动上架，核实后给我阅读链接。

[先看方案](https://themajunjian.github.io/starpage-post/?view=guide&task=plan#ai) · [发布并上架](https://themajunjian.github.io/starpage-post/?view=guide&task=publish#ai) · [检查并提交公开清单](https://themajunjian.github.io/starpage-post/?view=guide#listing) · [创作者 AI 流程](../public/kit/LISTING_PROMPT.txt)

1. 作者确认定稿和公开范围。AI 按[三种准备方式](ai.md#选择适合这部作品的方式)选定范围。已有公开文件能直接用就原样接入，只加清单。私有或分散原稿另行整理发布副本。需增强阅读时只用获准的现有资料。检查文件、题材和署名。授权新建时才建公开作品仓库。保留私有工作区和创作历史。
2. AI 发布到作者指定的公开位置并核验读者链接。**这时已能直接分享。** 作品仓库无需开启 Issues 或 GitHub Pages。
3. AI 查正式书目和已关闭、未关闭的申请。首次收录时，按本次授权在星页邮局提交一个公开链接。任何人也可以提交别人的公开清单。不用证明自己是作者，提交人无权替换署名、改稿、申请他人的授权或打开私有内容。
4. GitHub Actions 核验通过后自动登记并发布。机器人回查正式站的书目，确认本帖编号和作品位置相符后，在原帖说明检查范围并关闭。保留原帖以便核对。仅有提交号还不能算上架。首页轮播推荐由编辑另选。

链接提交和作品发布是两件独立的事。已经公开的清单无需复制一份，直接提交即可。只有一个 TXT 或 Markdown 文件的小说可分享试读，进入书城时仍需 `novel.json`。无法代发公开帖的 AI 可以准备预填表单。需要补齐资料时，AI 应一次说清哪些信息需要确认，不改写成稿。

## 一个仓库可以放多少部作品

一部作品一份清单。作者可以一书一库，也可以用一个公开仓库做作品集。**新建作品集时，建议每部作品用一个稳定的子目录。** 同一部漫画的多卷、多话和番外共用它的清单。只有希望读者把它当作独立作品时，才另列一本。不同作者、授权范围或维护团队需要分开管理时，可以分库。

```text
my-books/
  books/
    wind/comic.json
    wind/chapters/01/001.webp
    beacon/video.json
    beacon/episodes/01.mp4
    river/novel.json
    river/chapters/01.md
    fog/comic.json
    fog/poster.webp
```

这里有一部漫画、一本小说和一部漫画预告。`wind/comic.json` 引用 `chapters/01/001.webp`，`river/novel.json` 引用 `chapters/01.md`，预告的 `comic.json` 带有 `trailer`。所有路径相对各自清单，作品集不需要总清单。

- **读者** 可以打开仓库或 `books` 父目录。那里没有顶层清单时，阅读器会寻找子目录中的作品。有多部时会列出目录供选择。已有根目录作品可以保留，分享其他书时用对应的子目录或清单链接。每本的读者链接、收藏和进度独立。保持原仓库、分支与路径稳定。
- **上架** 时在[发布指南](https://themajunjian.github.io/starpage-post/?view=guide#listing)填仓库或父目录，点「检查能否上架」，选中具体清单并检查。也可以直接填某一本的 GitHub 清单链接。每本分别提交、核验、更新或撤回。不会连带收录兄弟目录。若明确委托多本，AI 可以一次完成逐本操作，分别回报结果。
- **发布** 时只检查和提交本次指定的作品目录。主分支和 `starpage-lite` 分支的同一本书保持对应路径，保留其他书的文件。子目录没有私密性，整个公开仓库都可访问。作品独立收录，邮局维护提醒仍按仓库登记，星页邮差按作品选择。

## 一个链接怎样进入书城

**公开且符合格式的作品清单是自动上架的入口。** 漫画与漫画预告使用 `comic.json`，小说使用 `novel.json`，独立动画与短剧使用 `video.json`。每部作品选择一种形式即可。漫画某格的动画仍在原清单里，无需另行上架。文件目录可以保留原有命名，清单按原作顺序引用里面的文件。如果只有图片、文本或普通仓库地址，先让作者或其 AI 整理清单。

打开[检查并提交公开清单](https://themajunjian.github.io/starpage-post/?view=guide#listing)，粘贴清单的 GitHub 文件地址，点「检查能否上架」。这一步只读公开目录和清单，不发帖。通过后可以打开预填的 GitHub 表单，核对并提交。目录检查没有下载全部正文，最终以上架流程的核验结果为准。

在 [新作自动上架](https://github.com/TheMaJunjian/starpage-post/issues/new?template=auto-list.yml) 填写 GitHub 文件链接。也可由 AI 在 `TheMaJunjian/starpage-post` 创建一个公开 Issue，标题以 `[星页自动上架]` 开头并附上书名，正文只有一条链接。以下地址仅示范格式，提交时替换为真实位置。

```text
https://github.com/OWNER/REPO/blob/main/comic.json
https://github.com/OWNER/REPO/blob/main/books/river/novel.json
https://github.com/OWNER/REPO/blob/main/books/beacon/video.json
```

- 每帖一部作品。用单段分支名或 `HEAD`，后者会解析为实际默认分支。目录逐段编码，勿附加查询参数、密钥、私人路径或其他说明。作品可以位于组织仓库。无需给邮局写入作品仓库的权限。
- 清单包含书名、署名、简介首行、1 至 10 个题材和章节。漫画与漫画预告用 [comic.json](format.md)，书城需有可读取的封面。预告沿用[预告的声明和简介](trailer.md)。小说用 [novel.json](novel.md)，视频用 [video.json](video.md)。两者封面可选。书目摘要最多 220 字，个人批注和录音不会进入书城。
- 只读公开版本。在同一提交逐条核对全部引用文件的大小和类型，包含译文、画格素材、配音、仓库视频、字幕以及声明的省流版。外站视频只核对直链格式，不请求站外文件。普通文件不超过 32 个且总大小不超过 32 MiB 时读取全部。大作品检查全目录，另读取封面、首尾正文等代表文件。实际读取的文件会对照 Git 对象和格式。自动检查不判断作品质量，也不能证明版权归属或保证每页都能解码。
- 书名、署名、篇幅、简介、题材、封面链接与译文信息只从作品取得。正文和封面留在原仓库。自动上架不自动保存封面副本、订阅、开启读者反馈提醒或授予任何额外许可。提交链接无需先把仓库交给别人管理。
- 无法访问、清单格式不符、缺文件、版本刚变更或服务限流时不新增书目。更正地址请由原提交者修改原帖正文。只修复了仓库时，可关闭并重开原帖复查。重复提交不会覆盖已有书目。已登记但网页尚未发布时由维护者重试部署。
- 已收录内容直接从原地址读取。**仓库关闭、转私有、删除或网络超时都保留书目。** 打开失败时可重试或查看原仓库。恢复原地址后无须重新申请。书城不会替读者逐个探测所有仓库，也不会因一次失败隐藏条目或删除收藏、进度和私人笔记。

## 纠错、更新、举报和明确撤回

[人工处理入口](https://github.com/TheMaJunjian/starpage-post/issues/new?template=listing.yml) 用于异常情况、书目更新、来源纠错、举报、明确撤回、授权和提醒选项。涉及作者权益的变更需核对申请人权限。私有资料、私人联络信息和凭据请勿写入公开 Issue。仅有故障报告不视为撤回。

更新公开作品后，读者打开原链接就能看到新内容。书城的摘要、封面展示副本、筛选和篇幅快照仍需另行更新。明确撤回后移除相应书目和授权展示副本。公开仓库的历史提交、原帖与第三方缓存可能仍保留以前的公开信息。

## 维护者怎样维护自动收录

- 自动登记表为 [catalog/automatic.json](../catalog/automatic.json)，人工书目为 [catalog/works.json](../catalog/works.json)。两者构建成同一份 `catalog.json`。自动条目的 `community.issue` 是来源帖编号。发布只保存作品摘要、公开仓库定位和必要的核验记录，不拉取作者代码执行。提交人身份不决定署名。
- [自动上架工作流](../.github/workflows/auto-list.yml) 串行处理投稿。只读检查和登记分开。写入前复核当前清单、来源版本、申请状态和分支，使用旧文件 SHA 防止并发覆盖。写权限只交给登记步骤，固定写本项目的登记表。随后直接复用 [Pages 工作流](../.github/workflows/pages.yml) 构建最新主分支，独立的回执步骤只在来源帖回应。
- 规则变更时，工作流用官方样例只读演练。GitHub Actions 的临时凭据只用于向 GitHub API 查询仓库、分支和文件目录及本项目的获准操作。作品清单、图片、音频、章节与正式书目均匿名读取，不向网页或作者仓库提供凭据。也可以在项目根目录运行 `node scripts/listing-rehearsal.mjs`。本地 `node --test tests/auto-listing.test.mjs` 不访问网络。若主分支的保护规则不允许工作流写入，请保留原帖并走人工通道，不向站点注入个人令牌。
- 收到明确撤回并核对申请权后，移除对应的 `entries` 或人工书目，按下文清理单独授权的登记。将例如 `{"repo":"OWNER/REPO","path":"books/wind","novel":true}` 加入登记表的 `withdrawn`。视频使用 `"video":true`，漫画与预告省略这两个标志，根目录填空字符串。同仓库其他目录仍能提交，更换分支不会绕过撤回。重新收录需先核实恢复意愿。临时故障不要写入撤回表。
- `blocked` 支持按指定的 `issue:编号`、`repo:仓库编号`、`owner:账号编号` 或仓库全名限制自动登记。仅在明确的处置范围内使用，不因连接失败设置。希望将某个自动条目设为推荐时，核实后将该条目的 work 移入人工目录，保留原上架日期，在同一次变更中移除对应自动登记。

## 让星页邮差提醒我（可选）

漫画与漫画预告的作者可以按作品申请。首次上架时，选择「星页邮差」里的开通选项，确认愿意公开本人的 GitHub 用户名，在表单里填写用户名，不加 @。未选择时保留原设置，新作品默认不开通。一个仓库里可以为不同的作品登记不同作者，小说跳过此项。

来信由读者在星页仓库提交，提交后立即公开。逐条审核通过后，机器人在原帖 @ 作者。无需开启作品仓库的 Issues。已指定的邮箱、表单或关闭设置优先。已有作品可用同一表单申请「更改本作的星页邮差提醒」或停用。[登记清单](https://themajunjian.github.io/starpage-post/postman.json) · [核验、审核与退出](postman.md)

## 以后怎样知道需要更新

新内容定稿后，告诉读取了约定的 AI「发布这一话」即可。只委托创作或修改本地文件时，不查公告或 Issue。关闭 Issues 不影响收录。尚未保存的作品可在下次发布时到[上架作品更新](https://themajunjian.github.io/starpage-post/?view=updates)选择仓库，试读、检查，或复制专用提示词交给自己的 AI。勾选本地记录后交给 AI 一次，以后发布时无需再次复制。详见[更新与提醒流程](updates.md)。

若希望在公开作品仓库接收邮局的维护提醒 Issue，请在上架表单里单独选择。提醒按仓库登记，适用于该仓库内全部上架作品。随时可在同一表单申请关闭。仅变更提醒偏好时保留原封面授权，不需要修改作品。上架和维护提醒都不会开通[星页公开收件箱](postman.md)。[读者反馈渠道](format.md#读者反馈)由作者另行决定。

## 哪些文件放在哪里

- 作品仓库保管正文、译文、图片及清单（`comic.json`、`novel.json` 或 `video.json`）。星页邮局不要求作者提供仓库写入权限。
- 站点公开[书目](https://themajunjian.github.io/starpage-post/catalog.json)，包括地址、署名、简介、标签、篇幅、翻译语言和封面位置。获得授权后可在本站 `public/covers/` 保存封面展示副本，列表和手机使用小图。未授权保存时，读者直接加载作者的公开封面。
- 仅有分享链接、在书架收藏或通过检查均不会自动上架。书城只列出已收录的公开作品。任何人都能查看公开仓库和公开分支的文件。

## 维护者与 Codex 的人工处理步骤

在星页邮局仓库安装 Node.js 24 依赖后，先生成条目草稿。作品在根目录时省略最后的目录，分支也可改为不可变的提交号。

```sh
npm ci
npm run catalog:entry -- OWNER/REPO main path/to/book
```

脚本以匿名方式取公开清单并输出书目 JSON，不会自动加入目录或推送。核对申请人、署名、AI 披露、宣传性质和封面授权。检查全部文件和翻译，试读首尾页。若作者允许保存封面，在本机用已核对的公开成稿运行以下命令，使用新的文件名。

```sh
npm run compress -- --cover ../public-copy public/covers/my-book.webp
```

小说也使用 `npm run catalog:entry`，可直接传入公开 `novel.json` 的 GitHub 链接。条目标记 `novel: true`，`count` 为章数，`pages` 为 0。维护者只保留清单摘要，不复制各章或译文。封面可选，站内保存封面仍需作者许可。

预告条目由脚本从 `comic.json` 的 `trailer` 提取。核对 `preview: true`、`ad` 以及 `film` 中的发布身份和可选的上映状态、日期、地区。不要复制影片外链、私密说明或剧情答案。片方改档或确认上映时，作者先更新作品仓库，再申请更新书城。维护者重新运行上面的命令，保留首次上架日期，核实后更新书目。书城读取审核过的摘要，读者打开影片简介时读取作者的清单。

独立视频可向 `npm run catalog:entry` 提供 `video.json` 文件链接。条目标记 `video: true`，`count` 为集数，`pages` 为 0。观看链接含 `format=video`。

在 `catalog/works.json` 的 `works` 数组加入核对过的书目。允许缓存时设置 `"coverPreview": "covers/my-book.webp"`，工具会同时写出 `my-book-small.webp`。可选的 `"lite": {"ref":"starpage-lite","path":"path/to/book"}` 指向同一作者仓库中的 `lite.json` 所在目录。根目录用空字符串。省流版需按[教程](compression.md)检查，作者替换同名原图时也要更新。`featured` 标记轮播作品，数组中第一部被推荐的漫画就是首页首推。可用 `edition` 说明特殊的卷、话或番外结构。

按[更新流程](updates.md)核对提醒偏好。在 `catalog/updates.json` 中只为明确选择接收的仓库登记 `issueOptIn`。最后一部作品下架时一并移除该仓库的订阅。

[星页邮差登记](postman.md#维护者如何登记)按作品单独核实。先查本人意愿，再用 `npm run postman -- --prepare 公开作品地址 --login 个人用户名` 核对编号。只把已确认的记录加入 `catalog/postman.json`，本作停用或下架时一并移除。

```sh
npm run updates
npm test
npm run build
```

核对 `dist/catalog.json` 和本地预览。核对自动检查结果、人工处理的条目和单独授权的展示图。检查构建流程和网站上的书城、作品详情、首尾页及原仓库链接。更新时保留其他作者的条目。下架时移除对应条目和已获准撤下的展示文件，保持其他条目可正常访问。

[读者离线包](offline.md)由读者手动生成，每次只收集当前作品清单引用的公开文件。作者无需准备压缩包或新增清单字段。
