# 星页邮局 · 发布前检查

三类检查工具都能校验可选的 [credits 与 commission](commissions.md)，线上验收会比较书目快照与当前清单。检查只验证格式和字段差异，不请求委托帖，不核实身份、许可或采纳结果。未提供这些字段不会阻止上架。

## 视频与漫画片段

[视频教程](video.md) · [下载独立视频检查器](https://themajunjian.github.io/starpage-post/kit/check-video.mjs) · [校验摘要](https://themajunjian.github.io/starpage-post/kit/check-video.mjs.sha256)

```sh
node check-video.mjs release --release --reading-plan --json
node check-video.mjs release --require-lang zh-Hans,en --strict
node check-comic.mjs release --release --reading-plan --json
```

一部作品只需一种清单。`video.json` 检查集数和实际文件，`comic.json` 检查可选 `clips` 与同页画格、原句和时间区间。指定字幕语言时逐集核对，默认无需字幕。报告 `media` 和 `readingPlan.media` 含分集或片段数、仓库视频文件数、字幕文件和语言覆盖。`externalUnverified` 只统计外站直链，不发起请求。离线检查文件头与 WebVTT 时间轴。不会解码整部影片，仍需人工试播。只粘贴 JSON 时根据首个章节识别，清单有误导致类型不清时，改选本地文件夹或命令行工具。

含[逐格与旁读](dialogue.md)的漫画或预告会得到 `guided` 摘要。检查器会核对坐标范围、画格和对白编号、逐句译文是否齐全、图层的出现范围与资源路径。已覆盖本页全部句子的译文可满足 `--require-text`。图片中谁在说话、字框是否遮脸和素材公开授权仍需人工核对。

[打开网页检查工具](https://themajunjian.github.io/starpage-post/?view=check) · [下载独立脚本](https://themajunjian.github.io/starpage-post/kit/check-comic.mjs) · [SHA-256](https://themajunjian.github.io/starpage-post/kit/check-comic.mjs.sha256) · [完整发布提示词](../public/kit/AI_PROMPT.txt) · [清单格式](format.md)

## 选查可复用的资料

`--reading-plan` 自动输出 JSON，增加 `readingPlan`。按书种列出现有文字、画格、台词、译文或实际段数。漫画的 `capabilities.counts.roleVoices` 统计可供[分角色朗读](reading.md#分角色朗读)的原文页数，`totals.voicedSpeakers` 统计有非停顿台词的不同署名数。它们不代表设备有多少音色。只盘点，不生成剧情或改文件。参见[导读说明](reading.md)。

```sh
node check-comic.mjs 作品目录 --reading-plan
node check-novel.mjs 小说目录 --reading-plan
```

普通检查也会核对可选的导读位置、跳转方向、不规则画格与挖空区域。整本小说段号要用本机目录或读取到相关正文的验收流程核对。外部作品的实际对应关系、分支是否符合原意、是否剧透和允许公开的范围都需要作者确认。没有这些资料时不用添加。

### 漫画盘点的口径

- `readingPlan.availableKinds` 是格式能力。`guide` 按类型列出作品已有的导读数量。`capabilities.available` 和 `direct` 分别表示阅读器支持的类别、此清单已有资料的类别。`counts` 按页统计，作者路线与导读按条。`existingSources` 给出原有输入，`reuse` 从原图、页文、画格、文字稿、动态对白和画内字逐项列出可复用的能力与核准项。`needsArtwork` 列出有无字、换画、视差等素材前提。`imageText: "unverified"` 表示无法从清单确认图片是否带字。
- `summary` 按页，`totals` 按实际数量。`dialogueLines` 统计原动态对白与文字稿的 speech。可区分的 narration 单列。`signedLines` 是有署名的条数，`linkedLines` 是已指明画格的发言。`panels`、`sceneRegions`、`textRegions`、`actions`、`pauses`、`authorRoutes`、`routeStops` 分别是格、画内字、原字框、动作、停顿、路线和站点数。一个发言可有多框。
- `silentPanels` 仅统计在给出的完整按格对应发言与旁白中没有这些内容的格。`unassignedPanels` 是不能据此判断的格。两者都不代表已识别画面。`coverage` 的署名、关联和各语种页数、可翻译文字条目与画内字分别给出分子、分母和百分比。页覆盖仅表示该语言有资料。分母为零时百分比为 null。
- `pages[].optionalInputs` 只标可补的项目。`reviewFlags` 按章页指出可能覆盖原字、需核实底图、顺序逆转、画格关联不完整、并存页文或画内字和动作未排入等位置。供人工核准，不作为普通作品的新上架门槛。
- 盘点不抄录剧情。明确选择 `--reading-preview` 才会在 `readingPreview.steps` 输出指定一页的实际口述文字、说话人、顺序、停顿和画格。它与「听读与口述」共用顺序，允许检查重复，不合成声音。请保留在本机。

```sh
node check-comic.mjs 作品目录 --reading-preview 1:2
node check-comic.mjs 作品目录 --reading-preview 1:2:en --json
```

参见[带字成稿实操](printed.md)。含文字稿的页不能同时设置动态气泡。已有漫画可以继续只提供图片。导出时文字稿、原作话号和标题、画格、画内字、翻译、作者路线、导读分开选择。省略画格会去掉所属格的引用。公开引用了画内字的文字稿也需授权对应画内字。只选逐句译文时合为整页译文。作者路线仅可随完整页序导出。

## 增量对比和线上验收

[给 AI 的完整操作说明](https://themajunjian.github.io/starpage-post/kit/RELEASE_PROMPT.txt) · [独立工具](https://themajunjian.github.io/starpage-post/kit/release-review.mjs) · [SHA-256](https://themajunjian.github.io/starpage-post/kit/release-review.mjs.sha256)

作者可以在[发布指南](https://themajunjian.github.io/starpage-post/?view=guide#ai)选择「增量对比」或「线上验收」，再把那句话交给自己的 AI。四个教学包都在 `tools/` 下提供工具。它与其他检查器共用发布目录检查。Node.js 20 及以上可直接运行。开发仓库可用 `npm run --silent review:release --` 代替 `node tools/release-review.mjs`。

### 发布前只列出本次变化

上一次的完整发布副本已验收且作者同意在本机留存快照时，可用第一条生成基准。第二条仅比较。第三条在新目录另存变化文件。这里的 `old-release` 和 `release` 均为只含清单及公开文件的完整目录。不要直接选择含工具、工作记录或 `.git` 的仓库根目录。

```sh
node tools/release-review.mjs old-release --strict --snapshot previous.json
node tools/release-review.mjs release --strict --previous previous.json
node tools/release-review.mjs release --strict --previous previous.json --delta changed
```

| 报告字段 | 怎么用 |
| --- | --- |
| `local.diff.added`、`modified` | 需要补上的新文件或内容变化的同名文件，按 SHA-256 和字节数比较 |
| `local.diff.chapters` | 本版相应章或话，从 1 开始。整书元数据变化可能只影响清单 |
| `local.diff.removed` | 旧版还有、这版已不再引用的路径。即使从清单移除，旧文件仍可能公开可读。工具不删除，另请作者决定 |
| `transferBytes`、`unchangedBytes` | 变化文件字节数、保留文件字节数。实际网络流量还与传输方式有关 |
| `written.deltaFiles` | 在新目录写入的文件数量。没有新增或修改文件时不会新建空目录 |

保持旧路径稳定。增量目录必须合入对应的完整旧版后重新检查。目标公开分支可能已被他人更新，合入前核实基准和公开权限。省流副本按[压缩说明](compression.md)另行核对。快照只含类型、相对路径、大小和各项摘要，仍请留在本机。书名、署名或类型变化时重新确认身份，完整验收后再建基准。工具仅在明确指定 `--snapshot` 或 `--delta` 时写新文件，拒绝覆盖或写进发布目录。

### 公开后只读验收

仅在明确要求验收时使用 `--published`。可以省略本地目录，直接核查公开阅读链接或 GitHub 作品目录。提供本地目录会额外逐项比较清单和所查素材的原字节摘要。即使只有换行不同也会报告差异。下例使用公开教学作品。

```sh
node tools/release-review.mjs --published "https://themajunjian.github.io/starpage-post/?sample=ferry" --catalog
node tools/release-review.mjs release --published "https://themajunjian.github.io/starpage-post/?sample=ferry" --all
```

- 链接含指定位置时，另核对漫画话页、画格、台词和译文，或小说章、段落与所选语言，并检查对应素材。「先看原画」的链接会核对 `pace=art`、原句和 `phase` 是否对应开场或收尾，抽查该位置所用的画面。「整页聚焦」链接用 `focus=spotlight` 与同页的画格编号 `cue`。工具核对编号和原图，遮罩边界需要实际试读。失效位置在 `published.target` 中报错。小说按稳定编号优先定位，章节顺序有变化时会列出原章序 `relocatedFrom`。
- 默认抽查封面、首尾正文，重复引用只检查一次。结合上次快照会加查变化文件。变动超过 48 个素材或 64 MiB 时，未抽到的变动列入 `deferredChanges`，结果未通过。全量核验需显式加 `--all`，会下载所有引用文件。按需用 `--novel`、`--require-trailer` 区分作品。
- 已提供省流版时加 `--lite`，核对索引、对应图片的大小与摘要。自定义分支再加 `--catalog` 或 `--listed`，使用收录的分支与目录。旧索引无原图摘要时会标明 `hasOriginalHashes: false`，无法仅凭大小判断原图是否替换。
- `--catalog` 按仓库、分支、目录及形式对照书城。返回 `matched`、`changed`、`unlisted` 或 `unverified`。未收录可独立阅读，如教学样例《明早的船》。预期已上架时用 `--listed`，此时未收录也会报错。同一作品的其他分支单列为 `otherRefs`。
- 读 `published.files` 和可选的 `published.lite.files` 查实际检查数、通过数及未验数。抽查成功可返回 `ok: true`，只有所选范围内的所有引用文件都已核验通过时才有 `complete: true`。未指定的省流版、书城、译文内容和授权不在结论内。工具读取网页入口、文件头或文字和字节摘要，`browserTested` 固定为 `false`。另用浏览器打开读者链接，核对实际渲染、按钮、语言及更新位置。
- 仅在本地执行时不联网。线上模式只从邮局正式站及公开 GitHub 读取文件，不携带令牌，不上传本地目录、快照或未发布路径，不写仓库。无法联网时把相关项留作未验证。所有报告只留在本机。

## 读者反馈

漫画与预告的可选顶层字段 [`feedback`](format.md#读者反馈) 格式不对时，检查器报告 `invalid_feedback`，不回显联系方式。请向作者核实，勿自行删掉配置改为公开 Issue。显式配置通过时，JSON 报告用 `feedbackChannel` 给出 `email`、`form` 或 `off`，省略字段时沿用仓库渠道。检查只核对清单，不访问表单、不发邮件、不提交 Issue。发布核验时可从阅读设置预览实际收件方、页码和阅读链接，确认后关闭。

## 招牌、菜单等画内文字

[画内文字](scene-text.md)按选区统计，和整页译文、译图、逐句翻译分别检查。网页中展开「翻译要求与检查选项」，输入语言并选择「每处画内文字都有译文」。CLI 可将 `--require-scene en,ja` 与整页语言要求合用。只检查已标注的区域。若希望知道有没有漏标或框错，仍需对照成稿逐页点读。

- `sceneText.pages` 和 `sceneText.regions` 给出标注页数和总处数，`sceneText.languages[]` 给出 `code`、`translated` 和 `missing`。未开始的语言只有指定后才会统计。未提供画内文字的旧作品无需更新。
- 坐标越界、原文为空、缺少对应编号、同页编号重复会报 `invalid_manifest`。同一 JSON 键重复会报 `duplicate_key`。每处原文和译文上限为 2000 字符。
- 已开始的画内翻译缺少部分编号会得到 `scene_translation_gap` 提醒，严格模式也会拦下。指定语言后缺译为 `missing_scene_text`，报告标出漏译数、首处的话页和字段路径。指定了语言但全书未提供选区会报 `missing_scene_regions`。不可用猜测或删除选区来通过检查。
- 仅有画内翻译不满足 `--require-lang`、`--require-text` 或 `--require-images`。反过来，有整页译文也不代表菜单已经译完。小说使用原有的按章翻译规则。

## 网文小说

同一[网页工具](https://themajunjian.github.io/starpage-post/?view=check)识别 `novel.json` 和 `comic.json`。选择本地小说目录可核对文件名、UTF-8、空章、正文大小、译文覆盖与封面，再直接试读。粘贴清单只检查声明。远程模式对照文件树与大小，不下载各章内容。

下载[小说检查器](https://themajunjian.github.io/starpage-post/kit/check-novel.mjs)与 [SHA-256](https://themajunjian.github.io/starpage-post/kit/check-novel.mjs.sha256)。它与漫画检查器使用同一份实现，文件名为 `check-novel.mjs` 时默认使用小说格式。也可对通用脚本传入 `--novel`。

```sh
node check-novel.mjs release --release --json
node check-novel.mjs release --release --require-text en --strict
```

`--release` 检查独立发布文件夹，草稿、无关文件或清单里的多余字段都会报错。缺译的章节默认给出提醒，指定必需语言后视作错误。小说中 `summary.chapters` 和 `languages[].covered` 按章计，`summary.pages` 为 0。详见[小说规则](novel.md)。

## 漫画预告

有 `trailer` 的清单会检查影片类型、署名、开场简介、AI 与广告声明、氛围、适合的口味和可选影片链接。还会检查 `releaseStatus`、`releaseDate` 和 `releaseRegion` 的格式与组合。虚构电影不能填上映资料。若计划日期已过或已上映日期仍在未来，会提示 `verify_release_date`。请向片方核实后更新。报告会标出发布者声明。`invalid_trailer` 会指出出错字段。若缺少整个 `trailer`，阅读器将按普通漫画处理。选中「要求漫画预告资料」或使用 `--require-trailer`，此时缺失预告会产生 `missing_trailer` 错误。请对照[预告格式](trailer.md)，再试读分享链接，确认简介、所有画面、文件名和译文没有泄露关键剧情。程序无法验证授权或自动判定剧透。

## 作者在网页里检查

从「发布指南」进入「发布前检查」，按要检查的内容选择入口。

| 入口 | 能检查什么 | 还需要确认什么 |
| --- | --- | --- |
| 本地文件夹 | 格式、引用路径、大小写、空文件、图片文件头和 Git LFS 指针，默认还会在本机逐张解码 | 发到 GitHub 后的公开可读性 |
| 公开仓库 | 从 GitHub 读取清单与文件树，核对路径、大小写和空文件。可以在多个作品目录中选择 | 实际图片能否打开。在线检查不下载整部漫画的图片 |
| 粘贴清单 | 直接检查 JSON、章节、页面、重复引用与翻译声明 | 引用文件是否存在、内容是否完整 |

本地文件和粘贴的清单在浏览器内处理。报告保留在当前页面。选错目录时可重新选择，修改文件后也请重新选择以获取最新内容。没有清单时，可以先在本地生成参考清单，再人工核对顺序和元数据。

检查原图、译文和译图的对应关系时，先看「翻译覆盖情况」。每个语言分别统计至少有一种翻译的页数、译文页数、译图页数。两者都有的页面只计一次覆盖。统计依据是清单声明，若引用文件有误，请先修复其中的错误。工具无法判断翻译是否贴切、台词是否漏行、画面是否错页或内容是否适合公开。

默认允许分批翻译，已声明的语言有缺页时会提醒。想要求一整卷都有翻译，可以展开「翻译要求与检查选项」，填写 `en,ja`。每页可任选译文或译图，也可明确要求逐页文字或图片。没有声明过的目标语言也会列出。对无字页、已知的重复页或部分翻译要结合创作意图判断，不必用无意义的占位文字凑数。

有错误时可下载 JSON 报告，或复制 AI 修复提示词。提示词只摘录前 50 项问题，包含文件名、字段与出错页码，请确认这些信息可以分享。修复后用同一组要求重新检查。对网络失败、权限不足或 GitHub 文件树不完整的情况，改用本地副本核对。

## 确认发布目录只有成稿

从私有作品中挑选公开页时，先另建空目录 `public-copy`，只放新的 `comic.json` 及它引用的封面、原图和译图。若用「导出发布包」生成了 ZIP，请先解压。打开[发布目录检查](https://themajunjian.github.io/starpage-post/?view=check&release=1)，选择直接含有清单的那一层目录。每次检查一部作品，不会自动进入子目录。

把脚本放在 `public-copy` 旁边，在两者所在的目录运行以下命令。

```sh
node check-comic.mjs ./public-copy --release --json
```

- 除了常规检查，`--release` 会拒绝清单没引用的文件和阅读器不使用的 JSON 字段。报告标明 `release: true`，额外文件只统计数量。需要每页都有英文译文时可加 `--require-text en`。
- 网页只能核对浏览器交给它的文件。命令行还会把隐藏项、符号链接和跳过的工具目录计为多余项，不遍历这些目录。请检查独立的成稿目录，避免直接选择含 `.git` 的仓库、含 `tools/` 的样例包或创作目录。
- 发现无关文件时，重新准备干净的发布副本。不要删除原稿，也不要把无关文件补入清单。报告和工具留在发布目录外。
- 检查器无法鉴别画面和文字中有哪些个人信息，也不会清理图片元数据、核实作者授权或检查远端仓库的提交历史。上传前还要逐项核对。

## AI 和命令行

独立检查器使用 Node.js 20 或更高版本。项目源码和独立压缩工具使用 Node.js 24。下载 [check-comic.mjs](https://themajunjian.github.io/starpage-post/kit/check-comic.mjs) 并审阅，或者直接使用[样例压缩包](https://themajunjian.github.io/starpage-post/kit/manga-template.zip)内的 `tools/check-comic.mjs`。脚本只用 Node.js 内置模块，不联网、不安装依赖、不改文件。它检查本地目录、文件头和明显的文件损坏，不负责像素解码。想逐张解码请用网页的本地检查。

下面的命令在解压后的样例根目录运行。单独下载脚本时，把 `tools/check-comic.mjs` 换成实际脚本路径。点号表示当前作品目录，也可以传入其他目录。

```sh
node tools/check-comic.mjs .
node tools/check-comic.mjs . --json
node tools/check-comic.mjs . --json --require-lang en,ja --require-images en
node tools/check-comic.mjs . --require-text ja --strict
node tools/check-comic.mjs . --infer
```

| 参数 | 作用 |
| --- | --- |
| `--json` | 标准输出只写 JSON，适合让 AI 或脚本解析 |
| `--require-lang en,ja` | 每一页都必须有英语和日语翻译，每种语言有文字或译图即可 |
| `--require-text en` | 每一页都必须有英文译文 |
| `--require-images en` | 每一页都必须有英文译图 |
| `--require-scene en,ja` | 至少一处已标注的画内文字，并且每一处都提供英语和日语译文 |
| `--strict` | 提醒也会导致检查不通过。语言选项可以组合使用 |
| `--release` | 检查独立发布目录，额外文件或清单字段会导致检查不通过 |
| `--infer` | 根据现有图片推断目录，只输出一份清单草案。单独使用，结果需核对，不能直接覆盖已有清单 |
| `--help` | 显示用法 |

启用漫画明信片时，网页和命令行会提示开放范围。JSON 报告的 `postcards.original` 统计原图页数，`postcards.translations` 统计译图张数。没有生效的图片时省略 `postcards`。检查器只核对清单，实际授权和是否剧透仍由作者确认。

退出码 `0` 表示通过，`1` 表示清单、图片或覆盖要求有问题，`2` 表示参数错误或无法读取作品。默认的提醒不会阻断发布。读取 `--json` 报告时，先检查 `ok`，再看 `summary`、`languages` 和 `issues`。若调用本身失败，请读取 `error`。`chapter` 与 `page` 从 **1** 开始，`field` 内的 JSON 数组下标从 **0** 开始。

下面是一个译图缺失时的 `issues` 条目。

```json
{
  "severity": "error",
  "code": "missing_image",
  "chapter": 1,
  "page": 2,
  "language": "en",
  "field": "chapters[0].pages[1].translations.en.src",
  "path": "translations/en/ch01/002.webp",
  "message": "清单引用的译图不存在。请补上图片，或移除该译图路径并保留已有译文。"
}
```

| 常见代码 | 处理建议 |
| --- | --- |
| `missing_manifest` / `invalid_encoding` | 核对当前作品目录、文件名与 UTF-8 编码 |
| `invalid_json` / `duplicate_key` | 检查标点或重复键。不要让后一条语言记录覆盖前一条 |
| `invalid_manifest` / `manifest_too_large` | 按 `field` 修正字段、格式、页数或分卷 |
| `path_case` | 用 `suggestion` 给出的实际路径，核实大小写及 Unicode 字符 |
| `missing_image` / `empty_image` / `unreadable_image` | 核对文件名、导出结果和本机权限 |
| `invalid_image` / `lfs_pointer` / `decode_failure` | 重新导出可直接打开的图片，或转换为浏览器支持的格式 |
| `duplicate_page` / `same_art` | 核对重复页、译图和原图是否引用了相同文件 |
| `invalid_postcard` | 检查 [明信片授权](format.md#漫画明信片)。仅在有公开署名的普通漫画的单页原图或译图对象内使用布尔值，不能给整本、整话或纯文字译文授权 |
| `extra_files` / `extra_fields` | 另建发布副本，仅包含获准公开的清单字段和引用图片 |
| `invalid_support` | 请作者核对 `support.afdian` 和 `support.kofi`，只填受支持的公开主页。不要自动替换收款人。地址不合规时，阅读器隐藏整组入口，检查器报告错误 |
| `translation_gap` / `missing_text` / `missing_art` | 按语言和 `positions` 核对缺页。`missing` 给出缺页总数，每项最多列前 100 个位置 |
| `missing_original_language` / `unknown_translation_field` | 核对顶层 `language` 和每页的 `translations` |

有合法赞助主页时，JSON 报告的 `supportProviders` 会列出平台名。检查器不访问赞助平台，不核实身份、账户状态或资金到账情况。发布前请在预览中手工核对每个目标主页。

报告最多列出 2000 项问题，`omitted` 记录其余数量。修复后请重新检查。不要为了通过检查而删页、删掉已有语言或编造内容。发布前还需复核待公开文件、图片内嵌元数据和仓库可见性。检查工具本身不会提交或发布作品。

## 配音检查

可选的 `audio` 随主清单检查。漫画和预告核对本页非停顿原句 id，小说本地检查对照原文段句。核对文件名、授权与单段 12 MiB 上限。本地检查和线上完整核对会读文件头，网页仓库检查只依据公开目录和可用大小。文件头符合格式仍须人工试听。报告的 `summary.audioFiles` 按文件去重，`readingPlan.dubbing` 分别列 `files`、`clips` 和分布。有配音映射的页用 `--reading-preview` 查看原文口述步骤的 `authorAudio`。详见[配音示例](dubbing.md)。
