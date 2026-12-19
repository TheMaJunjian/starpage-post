# 发布一份 WebP，或同时提供两种画质

含[逐句旁读](dialogue.md)的公开成稿使用最新版工具。压缩会处理无字底图、换画、独立背景和图层，重写路径并保留相对坐标。新增素材后重建省流索引。仅给原有整页标画格不改变图片列表。请在两种画质下核对透明边缘和切换位置。

[交给作者自己的 AI 执行](https://themajunjian.github.io/starpage-post/kit/LITE_PROMPT.txt) · [打开发布指南](https://themajunjian.github.io/starpage-post/?view=guide#catalog)

**大多数新作只需在作者自己的公开仓库放一份 WebP 和一份 `comic.json`。** 星页邮局在创建发布包时压缩图片。作者或作者委托的 AI 把成稿提交到作品仓库，读者打开链接时直接下载小图。原稿留在作者手上，星页邮局不接收仓库令牌，也不会代写作者仓库。已公开原图的作者可以保留主分支，只在需要两种画质时增加独立的省流分支。

## 在网页制作

1. 打开「打开仓库 → 本地文件夹」，选择作品目录，进入「阅读设置 → 导出发布包」，只勾选已确认的页、封面、署名和翻译。
2. 默认选「阅读版 WebP」。图片等比缩小至最大宽度 1280 像素，质量 84，小图不放大。封面、正文和译图的清单路径自动更新。WebP 和静态 PNG 只复制画面，动画会变成单帧。如需保留动画可选择「保留原文件」，先核实内嵌信息可以公开。
3. 核对后下载作品包。解压到新目录，进行[发布目录检查](https://themajunjian.github.io/starpage-post/?view=check&release=1)。把**解压后的内容**交给有写权限的作者或创作会话，发布到作者自己的公开仓库。ZIP 下载完成时作品还未上线。
4. 选择「双画质 WebP」会额外生成省流包。下载作品包后再点击「下载省流包」。两个 ZIP 分别解压，先发布省流包到下文说明的独立分支，再发布包含 `"lite": true` 的常规包。请勿把省流图片混入常规发布目录。

[直接试读《风的来信》省流版](https://themajunjian.github.io/starpage-post/?sample=wind&quality=lite) · [下载压缩工具](https://themajunjian.github.io/starpage-post/kit/compress-comic.mjs) · [校验值](https://themajunjian.github.io/starpage-post/kit/compress-comic.mjs.sha256) · [上架说明](catalog.md)

## 阅读时怎样选择

书城推荐位有「省流阅读」开关。阅读时也可以在「阅读设置 → 图片质量」选择原画质或省流版，进度、翻页方向和翻译选择保持不变。带「译图」的作品可以独立切换语言和图片质量。

有省流版的漫画和预告首次打开默认省流，短篇与长篇相同。优先遵守本次链接指定的 `&quality=original` 或 `&quality=lite`，其次采用读者在本机手动选择的画质。未声明省流版的作品照常读原图，不主动探测分支。本地作品仍直接使用所选文件。省流模式不会先下载大图。从作者仓库翻页阅读时只请求当前页，条漫只加载视口附近的页面。若压缩图不可用，可重试或主动选原画质。漫画分享按钮会在省流模式下保留 `quality=lite` 参数。

## 作者在本机压一次

仅使用已确认可以公开的成稿。先用[发布目录检查](https://themajunjian.github.io/starpage-post/?view=check&release=1)确认这份清单、画面和各语言译图可以公开。工具从 `comic.json` 出发，只处理封面、正文和译图引用的静态图片。文本继续由原清单提供。工具不会上传文件，也不需要 AI 或密钥。

将下载的 `compress-comic.mjs` 放在作品目录外的工具文件夹，使用 Node.js 24。在这个文件夹中运行下列命令。`public-copy` 是已经检查的公开成稿，`web-output` 和 `lite-output` 是尚不存在的新目录。

```sh
npm install --no-save sharp@0.35.6
node compress-comic.mjs ./public-copy ./web-output
node check-comic.mjs ./web-output --release --json
```

[下载检查器](https://themajunjian.github.io/starpage-post/kit/check-comic.mjs)。常规最终目录为 `web-output`。若作品已经以原画质发布，请直接以现有公开成稿为常规最终目录，保留原有路径，跳过上面重新制作的步骤。使用星页邮局源码时先运行 `npm ci`，再把命令中的 `node compress-comic.mjs` 换成 `npm run compress --`。解压生成的作品包后，工具只需要清单与其中列出的图片。不要把压缩结果或工具混进原发布目录。

## 可选的省流分支

只发布常规版时到这里就可以了。要制作第二份更小的版本，用常规最终目录代替下方的 `RELEASE`。已通过网页导出两个 ZIP 时，直接对两个解压目录运行第二条检查命令，避免重复压缩。

```sh
node compress-comic.mjs --lite RELEASE ./lite-output
node compress-comic.mjs --check RELEASE ./lite-output
```

连载更新时，作者只要继续维护常规作品。把上一份可信的省流目录作为 `--reuse` 参数交给 AI。工具按源图内容复用相同的图片，只压缩新增、修改或损坏的部分，并输出一份可独立发布的新目录。普通阅读清单有改动时也会重新生成索引。没有原图摘要的旧版需先完整处理一次。

```sh
node compress-comic.mjs --lite RELEASE ./lite-next --reuse ./lite-output
node compress-comic.mjs --check RELEASE ./lite-next
```

- 省流版每张图按方向信息转正，等比缩小到最大宽度 840 像素，小图不放大。使用 WebP 质量 74，启用高质量色度采样，重新编码时不复制原文件元数据。动态图片和过长的条漫会停止处理。请先检查源图，必要时拆页。
- 输出只有 `lite.json` 和 `images/`。文件名取自压缩图的内容摘要，重复图只写一份。只要输出目录已存在，工具就会停止，避免覆盖旧版。不要直接推送未完成的输出。
- `--check` 会核对清单、图片数、文件大小和压缩图摘要，并逐张解码。检查结果中的 `verified` 包括封面和译图。人工对照字号小、细节多的页面，再看报告的实际节省比例。已经很小的图可能没有收益。
- 只制作书城封面预览时，用 `node compress-comic.mjs --cover ./public-copy ./book.webp`。输出 `book.webp` 和 `book-small.webp`。需要作者同意后，维护者才把这两张图放进星页邮局仓库。这个步骤不会生成正文副本。

## 保留原仓库和主分支

建议作者把省流版放在原公开仓库的独立分支 `starpage-lite`。分支和原仓库一样公开。只发布新生成并检查过的 `lite.json` 和 `images/`。清单如果在主分支的 `books/my-title/comic.json`，就在省流分支的 `books/my-title/lite.json` 放对应索引。已有作品的主分支可以保持原样。未登记的作品可以用下文的省流链接。作者若希望常规链接也自动识别双画质，可在确认省流分支已经公开可读后，在常规清单顶层标明 `"lite": true`。该标记只表明已提供省流版，原图路径不变。准备撤掉省流版时应先移除此标记并通知书城更新。

第一次为单部根目录作品发布时，先确认目标仓库由作者授权、远端还没有这个分支，并核对待提交文件。使用以下命令时，把 `OWNER/REPO` 换成真实地址。不要强制推送。

```sh
git -C lite-output init -b starpage-lite
git -C lite-output add -- lite.json images
git -C lite-output diff --cached --stat
git -C lite-output commit -m "Publish the checked WebP edition"
git -C lite-output push https://github.com/OWNER/REPO.git HEAD:refs/heads/starpage-lite
```

已有分支或多部作品时，先单独检出省流分支到其他目录，再把已检查的新索引和图片放进对应子目录。保留其他作品和历史。主清单的书名、图片路径或顺序改变后，旧索引会被拒绝。只替换同名图片时，读者无法在不下载原图的情况下判断画面是否已更新，请一并重做省流版。更新时用新的空目录，核对后再发布。

通过 `https://themajunjian.github.io/starpage-post/?repo=OWNER/REPO&ref=main&quality=lite` 试读。若有作品子目录，再加 `&path=books/my-title`。尚未收录的作者可以分享这个链接，也可以请读者从阅读设置中选择省流版。上架时附同一仓库的省流索引链接，方便编辑核对并在推荐位展示开关。若使用其他分支或目录，需要在书目里登记具体位置。

## 给作者的 AI

优先交给创作会话[完整压缩与发布提示词](https://themajunjian.github.io/starpage-post/kit/LITE_PROMPT.txt)。已有公开原图、只补充省流版时可附加下面这句话。

> 先核对我授权公开的成稿目录和读者链接，按星页邮局的省流版教程在作品目录外制作 WebP 副本。检查全部图片和译图，告诉我原始及压缩字节数，给我首尾页和小字样页试读。只在我已授权的公开仓库与分支发布，只提交通过检查的索引和图片，不要改动原稿或强制推送。核对远端并交付普通阅读链接和省流阅读链接。

### 原图文字稿与省流版

图片文件内容、作品名和图片路径列表及顺序未变时，单独修改 `transcript`、`regions`、`reading`、`routes`、页名、文字翻译或 `panels` 不需要生成第二套省流图。保留既有 lite 配置，检查省流索引、原页比例和文字框是否仍匹配。若同名换图，需按原流程复核图片摘要和受影响文件，不要仅凭路径认定一致。

## 配音与图片分别处理

`--web` 会为已批准的清单引用的作者配音另编文件名，原样复制到主版本的 `audio/`，不剥离音频元数据。浏览器导出需单独勾选。个人试配包不属于作者文件。`--lite` 只处理图片。单改配音映射或文件不必重压省流图。[原文配音与权限](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/dubbing.md)。

[读者离线包](offline.md)由读者手动生成，每次只收集当前作品清单引用的公开文件。作者无需准备压缩包或新增清单字段。
