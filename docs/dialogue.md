# 漫画的逐格、旁读与换画

**矩形画格可以继续使用。** 复杂轮廓可选填 `panels[].outline` 和 `holes`。人物发言、搜索、点句听读会复用现有对白。原位旁注、口述、前文呼应与分支等见[阅读工具及格式说明](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/reading.md)。

[试读《明早的船》](https://themajunjian.github.io/starpage-post/?sample=ferry&ch=1&page=1) · [看发布清单](../public/samples/ferry/comic.json) · [下载完整教学包](https://themajunjian.github.io/starpage-post/kit/dialogue-template.zip) · [发布前检查](https://themajunjian.github.io/starpage-post/?view=check&release=1)

这些是 [comic.json v1](format.md) 中**可选的页面字段**。原有漫画无须修改。按作者确定的阅读顺序处理已定稿内容。不用新画、拆图或增加图层就能继续发布。需要给创作工具的素材说明时另见[开画前指南](art-prep.md)。

## 跟着千问配音走完两幕

[从第一格播放](https://themajunjian.github.io/starpage-post/?sample=ferry&ch=1&page=1&focus=linked&cue=boat)后点「播放配音」。第一幕三格五句，第二幕单景四句。录音按每页 `audio` 中的原句编号绑定，复用已有 `dialogue.lines` 或带字页的 `transcript`。没有配音的作品仍可静音阅读或用设备听读。参阅[九句情绪对照、私人试配与接入](dubbing.md)。

## 在手机上切换阅读方式

[从《明早的船》的整页试读](https://themajunjian.github.io/starpage-post/?sample=ferry&ch=1&page=1&focus=page&cue=dusk&line=why)。书名下方列出本页可用的方式。点「逐格」放大第一格，点「旁读」看第二句气泡，点「逐句跟读」按画格顺序读对白。切回「整页」后可以直接再选其他方式。工具栏收起时，点画面中央或右上角的「工具栏」恢复。

只有原页图片时，可以在顶部切换翻页和条漫。提供画格后才有「逐格」，提供对白后才有「旁读」。整页的对白都关联到画格且顺序一致时，才会出现「逐句跟读」。不用为显示更多按钮改稿。

## 已排好字的漫画

只有带字成稿和剧本时，试读[原图逐句](https://themajunjian.github.io/starpage-post/?sample=printed&ch=1&page=2&focus=transcript&cue=mine&lang=en&images=0)。在原页上使用 [transcript](printed.md)，不绘制气泡，不需要 cleanSrc。缺少 panels 也能点句听读。若要按格阅读，再提供明确的画格。

在本地标注工具打开作品目录或单张合成图，点「原字定位」。无文字稿时可粘贴本页数组。选择一句，调整所属画格并拖一个或多个原字框。轮廓从 JSON 导入，重标外框时会按比例缩放。画内文字位置由「画内字」校正。可先试读，再下载标注。已有文字稿的模板只包含 `textPositions` 中的 id、panelId 和 regions，保留原词、署名及顺序。`null` 表示解除画格关联或移除该句的定位框。无稿时才可用 `transcript` 新增整份文字稿。一个标注计划允许不同页用不同方式。

```json
{"chapter":1,"page":1,"src":"ch01/001.webp","textPositions":[{"id":"surprise","panelId":"letter","regions":[{"rect":[0.631,0.644,0.142,0.09]}]}]}
```

## 整页聚焦

[从《明早的船》第一格开始](https://themajunjian.github.io/starpage-post/?sample=ferry&ch=1&page=1&focus=spotlight&cue=dusk) · [试读第二格的英文译文](https://themajunjian.github.io/starpage-post/?sample=ferry&ch=1&page=1&focus=spotlight&cue=hesitate&lang=en&images=0)

在「整页」底部点「聚焦」。页面保留原来的构图，只有当前格清晰。想看单格大图时点顶部的「逐格」。点「退出聚焦」恢复整页。

- **读下一格**　点当前格或「下一格」，也可以左右滑动或按方向键。点其他格可直接跳转。读完最后一格再翻页。上一页有画格时，倒读回到该页末格。
- **调节遮罩**　在「设置 → 整页聚焦」选「柔雾」或「遮住」。柔雾保留周围的色彩，遮住会挡住周围画面。浏览器会记住所选的遮罩效果。
- **看译文**　按原页上的画格定位。只显示明确关联到本格的逐句译文，以及中心在本格内的画内文字。独立译图和整页译文请退出聚焦后查看。
- **分享进度**　分享当前阅读位置时，`focus=spotlight` 表示整页聚焦，`cue` 是原画格编号。保留已定位到该格的 `line` 和 `phase`，切回逐句跟读可继续原句。

功能直接读取页面的 `panels`，画格顺序与「逐格」相同。没有画格时正常看整页。雾层在读者的设备上生成，原图和省流版均可用。已有画格的作品无须提供新图片、蒙版或动画。没有 panels 的页面要先补充原作画格位置和顺序才能聚焦。遮罩只影响显示，原页仍会完整下载，不能用它隐藏未获准公开的内容。

## 首句前、末句后看原画

在有逐句对白的页面，打开「设置 → 阅读节奏 → 先看原画」，选「旁读」或「逐句跟读」。点画面显示首句，再点逐句读。读到末句，点一次收起气泡，留在最后的画面，再点才进入下一格或下一页。可以往回读，画面不会自行播放。默认是「快速跟读」。

用《明早的船》第一话对照这两种排法。第一格的两句对白可以这样读。

**码头原画 →「末班船离岸了。」→「你怎么没上船？」→ 码头原画 → 下一格原画**。下一格的「我改签了。」等你再点一下才出现。

| 现有排版 | 作者的 AI 保留哪些数据 | 试读 |
| --- | --- | --- |
| 一页多格 | 在同一个页面保留 `panels` 和 `dialogue.lines`，用原有 `panelId` 对应画格。无字整页与画格对齐时可用 `dialogue.sheet` | [逐句跟读](https://themajunjian.github.io/starpage-post/?sample=ferry&ch=1&page=1&focus=linked&pace=art) |
| 一格一页 | 每页用自己的 `src` 和 `dialogue.lines`。若 `src` 本身无字就可以直接用，无须另设画格或重复放图 | [分三页旁读](https://themajunjian.github.io/starpage-post/?sample=ferry-pages&ch=1&page=1&focus=dialogue&pace=art) · [看三页清单](https://themajunjian.github.io/starpage-post/samples/ferry-pages/comic.json) |

两版都保留三张画和五句对白。画格完整且顺序一致时，逐句跟读和旁读按格停留。逐句跟读遇到没有对白的画格只停一次。没有画格或只关联了部分对白时，旁读按整页停留。单句同样有开场和收尾。开场用现有底图，后续格若在首句换画，就先展示那张图。收尾保留末句时的画面和可见图层。

停留由阅读器处理。不要在 `comic.json` 里写播放参数、插入空对白、重复翻译或添加图片。已压成同一张图片的文字无法单独隐藏。只有带字图时仍可整页或逐格阅读。

阅读进度和「分享漫画」里的当前阅读链接记住节奏与位置。链接中的 `pace=art` 开启先看原画，`phase=before` 表示首句前，`phase=after` 表示末句后。`cue` 仍是原句编号，切到整页或逐格后用 `line` 记住原句。分享时直接复制阅读器生成的链接即可。旧链接保留原来的节奏。

## 先交给作者的 AI

只需把 [AI 入口](https://themajunjian.github.io/starpage-post/ai.txt) 发到创作对话。明确说「只学习」时，AI 只读公开示例。想让它练习，可复制下面这句。

> 请读 https://themajunjian.github.io/starpage-post/kit/GUIDED_PROMPT.txt ，在临时目录演练《明早的船》。核验工具后检查中英版，比较第一话图片用量，再预演一次气泡定位。对照预期告诉我实际结果，不碰我的文件、不发布。

离线教学包先读 `START_HERE.txt` 和 `tools/GUIDED_PROMPT.txt`。有执行能力的 AI 按教程核验工具摘要，在解压目录运行三条命令。对照 `practice/expected.json`，不需要安装 npm 依赖。

```sh
node tools/check-comic.mjs release --release --strict --require-text en --json
node tools/mark-comic.mjs release --chapter 1
node tools/mark-comic.mjs release --changes practice/annotations.json
```

检查结果应有 2 话、2 页、9 张图片、9 份音频、3 格、9 句、2 次换画、2 层。最后一步只预演第一话第 1 页 `why` 的定位，`written` 为 `false`。以上是完整样例的结果。教学样例不占书城推荐位。

受托对照排版时，可另外检查同一教学包内的独立目录。请保留两个目录各自的 `comic.json`，不用覆盖或移动文件。

```sh
node tools/check-comic.mjs practice/one-per-page --release --strict --require-text en --json
```

这一版只含第一话，预期 3 页、3 张图片、5 句、0 个画格框，错误和警告均为 0。以上命令检查文件。获准试读时，再用浏览器核对开场、气泡和收尾。

## 标注整话并核对变化

- **给 AI**。用 [标注工具](https://themajunjian.github.io/starpage-post/kit/mark-comic.mjs) 读取含 `comic.json` 的工作目录，下面的 `book` 换成实际路径。首条只生成模板，第二条核对差异。第三条仅在作者同意另存本机副本时使用，输出目录必须已存在，禁止覆盖已有文件。工具原样保留未修改的内容，另存时会重新排版 JSON。
- **给作者**。打开[本地标注工具](https://themajunjian.github.io/starpage-post/?view=coordinates)，选择「打开作品目录」。有 AI 准备的 `annotations.json` 时选择「导入标注」。导入会替换当前标注，请先保存之前的工作。翻页可跨话，星号标出已改的页。锁定已有台词、说话人和编号，可修改气泡位置、尾巴和对应画格。撤销作用于当前页。点击「还原本页标注」可恢复原清单的内容。
- **交接**。离开前选择「下载标注」。把文件和「复制复核要求」一起给能访问原目录的 AI。标注只带路径、图片摘要、画格改动、定位和新增的旁读资料，可能含台词，请勿直接公开。原目录、清单和图片均保留在本机。下次打开相同原目录再导入即可接着核对。

```sh
node tools/mark-comic.mjs book --template --chapter 1
node tools/mark-comic.mjs book --changes annotations.json
node tools/mark-comic.mjs book --changes annotations.json --output review.json
```

[标注格式](https://themajunjian.github.io/starpage-post/kit/annotations.schema.json)与 `comic.schema.json` 放在一起。标注现在使用版本 2，作品 `comic.json` 仍是版本 1。`manifestSha256` 以原清单 UTF-8 文本为准，去掉开头的 BOM，统一为 LF 换行。`imageSha256` 按原相对路径保存图片原字节的 SHA-256，覆盖对应页及其无字图、动作图、背景和图层。每页以从 1 开始的 `chapter`、`page` 和原路径 `src` 定位，最多一次出现一项。

| 字段 | 使用方式 |
| --- | --- |
| `panels` | 传入完整画格列表，空数组移除画格，省略保持原样 |
| `positions` | 已有对白按 `id` 调整 `at`、`tail` 或 `panelId`。省略时保留，显式 `null` 移除相应坐标或画格关联。不可修改原台词 |
| `dialogue` | 仅给尚无旁读的页面添加作者确认的对白与相关素材，不可与 `positions` 同时填写 |

「预览与核对」显示改动话页、画格或对白编号、当前话或全书的图片用量和需复核的位置。试读整页、逐格或旁读，可切换译文和画质。省流预览按浏览器双画质导出的参数，只在本机临时压缩当前页的图像。切换条漫会使用原图。试读不写书架、进度和阅读偏好。下载清单副本得到的是全书 `review.json`，可能包含未公开资料，必须另做发布目录和检查。

《明早的船》第一话按实际文件计，读一遍整页约 461 KB，固定原画约 167 KB，关键句换整图约 501 KB，分层约 207 KB。按模式分别去重，不含单独封面、译图、预载和重试。分层少传多少取决于图像内容。判断制作成本还要记录生成次数、修图时间和说话人辨识效果。

如需为新旁读图预留摘要，在 `--template` 后重复使用 `--include 文件相对路径`。生成的模板不含原台词。导入时只复核实际有改动的页。新版能发现同文件名换图，旧版标注也能读，缺少摘要的相关页会进入待核对列表。命令行会返回 `review_artwork`，在 `artwork.pending` 给出话、页、`changed` 和 `unverified`，不写入副本。

在标注工具中打开相同目录，导入原标注，按提示核对对应画格、气泡和说话人。可以先试读，按页确认或还原标注，再下载新版。AI 能看图且有权限时，也可核对后用新模板整理相应页。不要只替换摘要。标注校验关注定位相关图片，如需核对译图、封面或全书正文，请另用[增量与验收工具](https://themajunjian.github.io/starpage-post/kit/RELEASE_PROMPT.txt)。

### 校正已有画内文字的位置

打开已含 [`sceneText`](scene-text.md) 的作品目录，切到对应页，点「画内字」和编号。核对原文与译文，拖框或点两个对角即可校正，点「试读效果」看局部。用「预览与核对」进入真实阅读器。下载的标注在 `scenePositions` 里只写需移动的 `id` 和 `rect`，不能新增、删除、重排或改写文字。已有译文、画格和台词保持原样。修改记录的 `sceneIds` 列出实际调整的区域。

## 用鼠标或手机标注一页

打开[画格与气泡标注](https://themajunjian.github.io/starpage-post/?view=coordinates)。默认显示《明早的船》的第一张漫画页，可以先试点、修改顺序和预览。选择本机图片后会清除示例数据。图片和文字在浏览器中处理。

1. 选择成稿图片，在「画格」里依次点每格的两个对角，或用鼠标拖框。键盘可以用方向键移动十字，按回车或空格落点。标错可撤销、重标或调整顺序。长图用「铺满宽度」放大后上下滚动。
2. 如需旁读，在「气泡」里选择参与旁读的无字图。当前页本身无字时可以沿用。填入原作台词和说话人，点图放置气泡。选「尾巴指向」再点说话人的位置。用「试读效果」确认画面。长句放不下时，正式阅读器会保留旁读栏中的全文。
3. 在离开前复制本页或下载 `page.json`。这是单页对象，交给 AI 合入 `chapters[].pages[]`，校对实际路径。新标注只包含工具中的画格和对白，合入已有清单时请逐项比对，保留原有编号、译文、换画、图层、授权和其他字段。不要直接覆盖已有的页面。
4. 单张图片模式每一页分别保存。需要一起保存时打开含清单的作品目录。工具不记录草稿，不改图，也不会自动发布。不要把 `page.json` 当作整部作品的 `comic.json`，也无需把中间文件放入公开目录。

## 用一张图开始

下列示例只需要一个可公开的无字画面。把同名图片和清单放在一起。进入这一页时先显示原画，点台词、点画面或按方向键推进。点当前台词可隐藏或恢复气泡，换话后从新画面开始。

```json
{
  "version": 1,
  "title": "明早的船",
  "language": "zh-Hans",
  "chapters": [{
    "title": "黄昏码头",
    "pages": [{
      "src": "pier.webp",
      "dialogue": {
        "lines": [
          { "id": "boat", "text": "末班船离岸了。" },
          { "id": "why", "speaker": "阿宁", "text": "你怎么没上船？",
            "at": [0.315, 0.13], "tail": [0.27, 0.52] }
        ]
      },
      "translations": {
        "en": { "lines": { "boat": "The last ferry had left.", "why": "Why are you still here?" } }
      }
    }]
  }]
}
```

单图版的整页、条漫和旧阅读器会显示这张无字图。若已有排好字的成稿，建议把它放在页面的 `src`，把无字版放进 `dialogue.cleanSrc`。这样关掉旁读也能读到完整故事。只有带字合成稿时，优先用下方的 `panels` 和原有的逐页译文。不要在同一组带字气泡上再叠一份对白。

## 给已排好字的整页标出画格

[试读第一格](https://themajunjian.github.io/starpage-post/?sample=ferry&ch=1&page=1&focus=panels&cue=dusk)。在页面对象里加入下面的 `panels`。以下上下两格为格式示意，实际坐标以作者的成稿为准。

```json
{
  "src": "page.webp",
  "panels": [
    { "id": "upper", "rect": [0, 0, 1, 0.5] },
    { "id": "lower", "rect": [0, 0.5, 1, 0.5] }
  ]
}
```

- 每页 1 到 128 个区域，按数组顺序阅读。读者可以在整页、逐格和已有的旁读之间切换。翻页方向不会倒排数组。
- `rect` 依次表示左、上、宽、高。原点为页面 `src` 左上角，横向数值除以整页宽度，纵向数值除以整页高度。宽高应为正，画格不能越界。跨格构图可以合并为一个区域。
- 逐格读取原版整张图片并聚焦其中一部分，不额外切图，也不节省原图下载量。独立译图的布局可能不同，切到整页看译图。画格与旁读相互独立，不假设无字图和已排字的整页构图一致。

## 把已有台词与画格关联起来

[从《明早的船》的第二句跟读](https://themajunjian.github.io/starpage-post/?sample=ferry&ch=1&page=1&focus=linked&cue=why)。点「逐格」看原页的第一格，再点「整页」看看全貌。直接点「逐句跟读」可以从第二句接着读到下一话。进入没有关联的页时会使用该页已有的阅读方式。

在「气泡」里选择「对应画格」，或在 `dialogue.lines[]` 中写入可选的 `panelId`，值必须是同页 `panels[].id`。一格可以有多句或没有对白。全页每句都关联、且与画格顺序一致时，顶部提供「逐句跟读」。无对白画格保留独立一步。只标了一部分、或原作需要回到前格时，读者仍可在已关联的画格与句子间切换，两个原始顺序均保留。不要为了开启跟读调整作者的台词。

| 第一话的原页画格 | 关联的台词编号 | 跟读画面 |
| --- | --- | --- |
| `dusk` | `boat`、`why` | 共用 `pier.webp` |
| `hesitate` | `changed`、`when` | 第三句起用 `hesitate.webp` |
| `invite` | `together` | 第五句用 `invite.webp` |

无字图是独立场景时按完整画面显示，如本例。无字图和所有换画图均与原页画格位置相同时，可用 `dialogue.sheet: true` 让跟读按画格裁切。原页本就是无字底图时自动按格裁切。`at` 和 `tail` 始终以当前完整底图为准。只导出对白、未授权发布画格时，导出器会一并移除关联和对齐标记。

阅读链接里 `focus=linked&cue=why` 指跟读第二句。`focus=panels&cue=dusk&line=why` 指第一格并记住第二句。无对白画格的跟读位置用 `~` 加画格编号，链接里可能显示为 `%7E`。这些参数由阅读器生成，不用写进作品清单。

## 逐句对白和关键画面

| 页面字段 | 用法 |
| --- | --- |
| `dialogue.cleanSrc` | 可选的无字开场图。省略时使用页面 `src` |
| `dialogue.lines` | 1 到 256 句，数组就是顺序。每句有唯一的 `id` 和 1 到 600 字符的 `text` |
| `speaker` | 角色名或原作中的称呼，最多 48 字符。省略时显示旁白框 |
| `at` | 气泡中心 `[x,y]`。两数都在 0 到 1 之间，相对当前旁读画面。省略时靠上居中 |
| `tail` | 气泡尾巴的指向点 `[x,y]`，通常指向说话人，省略时无尾巴。实际长度随屏幕调整。太长的台词请在旁读栏阅读 |
| 句子上的 `src` | 从这一句开始使用的替换原画，直到下一次换画或离开本页。想恢复开场图，就在相应句子再写一次开场图路径 |
| `translations.en.lines` | 按原句编号提供的译文，每句 1 到 600 字符。使用时要与本页编号一一对应，可与该语言的整页 `text` 或译图 `src` 并存。切换语言可保留当前句，只有整页译文或译图时请切回整页 |

所有 `id` 以英文字母或数字开头，后面可用英文字母、数字、短横线和下划线，最多 48 位。画格、对白、图层各自独立编号。修订时尽量保留已有编号，便于定位、分享和继续阅读。路径遵守漫画的普通图片规则，使用清单所在目录内的相对路径。

试试[第三句](https://themajunjian.github.io/starpage-post/?sample=ferry&ch=1&page=1&focus=dialogue&cue=changed)与[第五句英文版](https://themajunjian.github.io/starpage-post/?sample=ferry&ch=1&page=1&focus=dialogue&cue=together&lang=en)。读者可在「固定原画」和「随对白换画」之间选择。只切换作者已有的画面，不会自动生成过渡动画。

## 可选的透明图层和视差

在 `dialogue` 中添加 `layers`。只想加道具时，保留原画并叠加一个透明部件即可。下面是一个包含底图和两层素材的片段，使用教学包里的实际编号。它和 `lines` 放在同一级。

```json
{
  "background": "harbor.webp",
  "layers": [
    { "id": "pair", "src": "people.webp", "rect": [-0.035, -0.033, 1.07, 1.07], "shift": 0.0294 },
    { "id": "tickets", "src": "tickets.webp", "rect": [0.409, 0.58, 0.207, 0.467],
      "shift": 0.06, "from": "together" }
  ]
}
```

1. 读者主动启用后才加载图层。可选的 `background` 在分层模式替代整幅画，避免重复画出人物或道具。省略时继续使用当前原画。按数组顺序从后到前绘制 1 到 12 层，每层需要 `id` 和 `src`。
2. 图层的 `rect` 也用左、上、宽、高。省略时铺满画面。允许留出边缘余量，左、上至少为 −1 且小于 1，宽、高大于 0 且不超过 3，矩形要与画面相交。裁切过的素材要保留原始位置和比例。
3. 可选的 `from`、`to` 引用本页对白编号，包含两端。默认从无字开场持续到本页结束。收起气泡时保持当前画面，回看会重新计算哪些图层可见。
4. `shift` 是最大横移距离占画面宽度的比例，范围 0 到 0.12，默认静止。读者可拖动画面、调滑条或居中。给句子写 `"follow": "pair"` 后气泡会跟随当前可见的人物层。旁白通常保持固定。请在手机和桌面检查两端是否露白、挡脸或断开。
5. 层图失败时先回退到对应的整幅原画。换画失败时回到底图。无字图失败时显示已排字的原版和画外对白。省流模式不会擅自改用大图。

## 发布与检测

- 教学包中只有 `release/` 是公开成稿示例。工具和资料在外面。请使用自己的已定稿素材、署名和授权。不要把示例原样当成自己的作品上架。
- 对已确认的本地成稿，按需在「阅读设置 → 导出发布包」选择画格、旁读、图层和翻译。旁读包含逐句原文、角色名、无字图与关键画面。独立图层另行选择。只导出普通版时，先确认所选页保留了读懂故事所需的内容。若勾选的语言只有逐句译文，导出普通版会将译文按顺序逐行合并，不附加原文、角色名或编号。
- [网页检查器](https://themajunjian.github.io/starpage-post/?view=check&release=1)和下载版检查器都会核对编号、范围、引用和缺图。教学包解压后，在包的根目录运行 `node tools/check-comic.mjs release --release --strict --require-text en --json`。报告的 `guided` 给出画格、旁读页、对白、换画及图层数。检查器无法代替作者判断位置、透明边缘和实际观感。
- 阅读版压缩和双画质索引会覆盖所有已引用图片。新增或替换图片时按[省流说明](compression.md)重新生成并核对。只保留已授权的阅读副本，图层文件本身也会变成可下载的公开图片。
- 旁读、逐格和独立图层不授予明信片权限。仅在整页原图或译图被作者明确授权时，才可从对应图片制作明信片。电影预告保持原有分享规则。
- 首次上架参考 `tools/LISTING_PROMPT.txt`，发布已登记的成稿时按 `tools/UPDATE_PROMPT.txt` 核对适用公告。作者仅要求创作或试读时不触发这些流程。
