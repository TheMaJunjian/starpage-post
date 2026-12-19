# 发布已经完成的漫画预告

漫画预告可在 `comic.json` 顶层补充[创作分工和委托原帖](commissions.md)。保留原有的影片身份、授权范围、广告与 AI 披露，委托关系不能替代这些声明。

**可以直接交给你的 AI。** 把 [ai.txt](https://themajunjian.github.io/starpage-post/ai.txt) 发到创作对话，或将样例包交给它先读根目录的 `START_HERE.txt`。专用说明在 `tools/TRAILER_PROMPT.txt`。只学习时无需提供作品。演练、整理本地成稿与公开发布分别按本次要求执行。样例的公开文件在 `release/`，不要把整包上传。

预告怎么画、画多少页、用怎样的叙事顺序，都由创作者决定。星页邮局从作者确认的成稿开始，提供影片简介页、漫画阅读和分享链接。

[浏览预告专区](https://themajunjian.github.io/starpage-post/?format=preview) · [看虚构样片《雾里多了一站》](https://themajunjian.github.io/starpage-post/?sample=fog) · [发布漫画预告](https://themajunjian.github.io/starpage-post/?view=studio) · [下载样例包](https://themajunjian.github.io/starpage-post/kit/trailer-template.zip) · [预告发布提示词](https://themajunjian.github.io/starpage-post/kit/TRAILER_PROMPT.txt)

给已有成稿的 Codex 会话可以这样说。

> 请按 https://themajunjian.github.io/starpage-post/kit/TRAILER_PROMPT.txt 整理我确认的预告成稿。保留画面、对白和页序。缺少资料时列出来请我确认，先给我发布目录和检查结果。

## 先试一次

解压后，打开星页邮局，选「打开仓库 → 本地文件夹」，选择 `release`。核对简介、三页漫画和英文对照。也可以直接[从这个项目的公开子目录读取](https://themajunjian.github.io/starpage-post/?repo=TheMaJunjian/starpage-post&ref=main&path=public/samples/fog)。

```text
release/
  comic.json
  poster.webp
  pages/01.webp
  pages/02.webp
  pages/03.webp
tools/
  TRAILER_PROMPT.txt
  PUBLISH_OPTIONS.txt
  LISTING_PROMPT.txt
  UPDATE_PROMPT.txt
  AGENTS.example.md
  comic.schema.json
  check-comic.mjs
  check-comic.mjs.sha256
  AI_PROMPT.txt
  TRANSLATE_PROMPT.txt
README.md
```

`tools` 留在工作区。另建空目录放入获准发布的成稿，无需把模板、原始素材或工具一起公开。没有 AI 的创作者也可以直接按[样片清单](https://themajunjian.github.io/starpage-post/samples/fog/comic.json)排好成稿。

## 选择要交给 AI 的内容

**已有成稿**　打开[预告发布表单](https://themajunjian.github.io/starpage-post/?view=studio)，填入片名、可公开的简介和已确认的声明。展开「填写署名、题材和简介页资料」可补充其他信息。已有清单的作品可直接沿用。复制「预告发布提示词」交给负责整理文件的 AI。它应按成稿实际页数整理，无需套用样片的三页结构。

**还在创作**　展开「还没有成稿？把资料交给自己的 AI」，可单独复制片名和公开简介。到自己的创作会话中决定如何改编。这里不附带写作或绘图要求，也不提供发布授权。浏览器不会替你把资料交给其他服务。

**体验样片**　「填入样片资料」可用于本地演练。使用自己的资料前请清空示例。样片的[绘制记录](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/trailer-art-prompts.json)单独存档，无需遵循其中的剧情、页数或画风。

## 分享给读者

在简介页或阅读器点「分享漫画预告」，可以复制简介链接，或连同片名、题材和推荐语一起复制。推荐语保留作者、AI 与广告声明，省略末页对白。示例另有[带独立封面信息的静态入口](https://themajunjian.github.io/starpage-post/fog.html)。外部仓库的查询参数链接使用站点默认的社交预览，聊天软件可能显示通用封面，推荐随附文字。

## 清单格式

沿用 [comic.json v1](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/format.md)。普通漫画无需改动。预告除了 `title`、`chapters`，还需要公开署名 `author`、非空开场 `description`、至少一个题材 `tags` 和下列顶层 `trailer` 对象。

```json
{
  "kind": "fictional",
  "ai": "generated",
  "ad": false,
  "hook": "一张开往水底的船票，该不该检？",
  "tone": "慢慢起雾的悬疑，带一点乡愁。",
  "audience": "喜欢在日常细节里找线索，愿意跟着人物慢慢走。",
  "contentNote": "涉及深水、离别与亲人离世。"
}
```

| 字段 | 填写方式 |
| --- | --- |
| `kind` | 必填。`fictional` 虚构电影、`original` 自制电影、`authorized` 授权宣传、`independent` 独立介绍。按实际关系选择，声明由发布者提供。 |
| `ai` | 必填，说明这支预告的制作方式。`generated` 为 AI 生成，`assisted` 为 AI 辅助，`none` 为人工创作。 |
| `ad` | 必填。广告用布尔值 `true`，其余用 `false`。前者在预告页和阅读器中标明「广告」。 |
| `releaseStatus` | 真实影片已上映填 `released`，确认尚未上映填 `upcoming`。未核实就省略，显示「上映状态待确认」。 |
| `releaseDate` | 选填，格式为 `YYYY-MM-DD` 的有效日期。已上映时填实际日期，未上映时填片方公布的预计日期。 |
| `releaseRegion` | 选填，40 字内的上映地区。影片在不同地区有不同档期时，明确本次介绍的地区。 |
| `hook` | 必填，作者核准的预告看点，最多 80 字。 |
| `tone`、`audience` | 必填，各 160 字内。分别交代观影氛围和适合的口味。 |
| `contentNote` | 选填，160 字内。用中性词提醒可能引起不适的内容，避免说出关键人物与结果。 |
| `runtimeMinutes` | 选填，已确认的正片时长，单位为分钟，填写正整数。预告的页数由阅读器计算。 |
| `link` | 选填，真实影片可指向一条已核对的站外影片页或视频。虚构示例应省略。 |

### 影片状态与宣传声明

有 `trailer` 的作品归入「预告」。虚构电影用 `kind` 的 `fictional` 值，自动归为「概念预告 · 暂无正片」，省略上映状态、日期、地区和站外链接。真实影片只有在已确认状态时才能填写日期和地区。尚未定档的真实影片可填 `upcoming` 并省略日期。

假设作者已确认一部自制电影尚未上映，暂时没有定档，可在该片的 `trailer` 中这样填写。示例只展示相关字段，其余必填信息按上表补齐。

```json
{
  "kind": "original",
  "ad": false,
  "releaseStatus": "upcoming",
  "releaseRegion": "中国大陆"
}
```

`ad` 只说明是否为广告。已上映电影的付费宣传仍需填写 `true`。站外链接、预告上线时间、作品上架时间都不能用来推断正片是否上映。已上映也不代表正在院线上映或可以在线观看。

若预计日期早于读者设备的当天，或「已上映」日期还在未来，网站会显示「上映状态待确认」，检查工具会提示 `verify_release_date`。实际上映后先核实该地区的情况，再把 `releaseStatus` 改为 `released`，修正日期或省略未核实的日期。若作品已上架，另请[更新书城条目](https://github.com/TheMaJunjian/starpage-post/issues/new?template=listing.yml)。

### 链接与译文

短文字使用单行纯文本。`trailer` 内不接受额外字段。`link` 仅支持下面的 HTTPS 格式，替换尖括号中的内容，去掉短链与跟踪参数。网页不会自动请求影片链接。请确认跳转目标和站外剧透风险。

- `https://movie.douban.com/subject/<数字ID>/`
- `https://www.imdb.com/title/tt<7至12位数字>/`
- `https://www.bilibili.com/video/BV<10位字母数字>/`
- `https://www.youtube.com/watch?v=<11位视频ID>`

原文放在每一页的 `text`，图片说明用 `alt`。译文可写 `"translations": {"en": "This night ferry makes just two stops."}`。有排字译图时，用 `"translations": {"en": {"text": "This night ferry makes just two stops.", "src": "translations/en/01.webp"}}`，把译图也放进发布目录。原文语言填在顶层 `language`。所有图片相对于清单。作者打赏沿用可选的 [support 字段](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/support.md)。

## 接收预告反馈

预告和普通漫画共用可选的 [`feedback` 设置](format.md#读者反馈)。读者可以按页提出画面或翻译问题。不要在公开 Issue 中透露谜底、未发布素材或内部审片信息。

## 检查和发布

1. 核对可用的剧情、改编及宣传权限、画面、肖像、署名、AI 标识与广告披露。独立介绍应避免暗示官方合作。未确认的事实留空或先核实，保留必要的生成内容标识。
2. 人工检查封面、漫画、台词、译图、译文、文件名、图片说明和元数据。让一位不知道结局的人试读，确认他能说出主角的处境，又看不出答案。完整剧本、角色秘密、谜底和未发布成稿都应留在私有工作区。
3. 在[发布目录检查](https://themajunjian.github.io/starpage-post/?view=check&release=1&trailer=1)选中 `release` 文件夹。也可以在样例包根目录运行以下命令。第二条要求每页都有英文译文，按实际目标调整。

```sh
node tools/check-comic.mjs release --release --require-trailer --strict
node tools/check-comic.mjs release --release --require-trailer --strict --require-text en --json
```

4. 工具检查字段、引用图片、翻译覆盖和多余文件。剧情是否泄露、外链是否正确、权利状态和广告披露是否准确都需人工确认。若从本地阅读器导出，请核对要公开的预告资料，勾选需要的封面、译文和原文，检查解压出的最终目录。
5. 获准后只将核准的 `release/` 内文件上传到独立公开仓库。公开库中的文件及提交历史人人可访问。无需公开创作库，也无需给漫画仓库启用 Pages。
6. 在[发布页](https://themajunjian.github.io/starpage-post/?view=studio)粘贴仓库或子目录地址，生成并验证读者链接。根目录为 `https://themajunjian.github.io/starpage-post/?repo=OWNER/REPO`，子目录可追加 `&ref=main&path=release`。分享时省略 `ch`、`page`，让读者先看简介。链接可直接发给读者，作品不会自动登上其他人的书架。

[完整发布提示词](https://themajunjian.github.io/starpage-post/kit/TRAILER_PROMPT.txt) · [机器可读规则](https://themajunjian.github.io/starpage-post/kit/comic.schema.json)

## 首次上架与后续维护

[先看方案](https://themajunjian.github.io/starpage-post/?view=guide&task=plan#ai) · [发布并上架](https://themajunjian.github.io/starpage-post/?view=guide&task=publish#ai) · [检查并提交公开清单](https://themajunjian.github.io/starpage-post/?view=guide#listing)

[一个公开仓库可以放多部作品](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/catalog.md#一个仓库可以放多少部作品)。每本一个稳定目录，按本检查和上架。

见 `tools/PUBLISH_OPTIONS.txt`。已有公开文件可以原样接入，只整理清单。私有原稿可整理独立发布副本。选增强阅读可以复用获准的素材和标注。新素材或改稿交由作者另行决定。

定稿后可委托 AI 按 `tools/LISTING_PROMPT.txt` 自动上架。只有你另行同意，AI 才会把 `tools/AGENTS.example.md` 中的约定和本作的公开位置合并到本地创作仓库的项目指引。以后只有本次内容定稿且你要求发布、上架或更新公开版本时，读取约定的 AI 才会主动核对邮局的新要求。创作、改稿或本地试读期间不查公告，无需重复复制提示词。

已上架的作品可在下次发布时用 `tools/UPDATE_PROMPT.txt` 或[上架作品更新](https://themajunjian.github.io/starpage-post/?view=updates)补充或修正旧约定，保留作品表和核对历史。工具和记录都放在纯发布目录之外。无需开启 Issues，详见[更新与提醒流程](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/updates.md)。

## 画面里的线索

[点《雾里多了一站》第三页的船票](https://themajunjian.github.io/starpage-post/?sample=fog&ch=1&page=3&lang=en&images=0)，可以单独看「白鹭湾」的翻译。预告沿用[画内文字格式](scene-text.md)，可给作者的 AI [专用教程](https://themajunjian.github.io/starpage-post/kit/SCENE_TEXT_PROMPT.txt)。逐项确认原文、译文和编号没有泄露谜底。用 `--require-trailer --require-scene en` 检查预告资料与已标注位置的英文翻译。
