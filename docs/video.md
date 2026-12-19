# 动画与短剧

独立视频可在 `video.json` 顶层用 [credits 与 commission](commissions.md) 说明制作人、构思者、委托人和使用的 AI。关联到漫画的短片沿用漫画清单，不用另立作品。

[试看两集《灯塔来信》](https://themajunjian.github.io/starpage-post/?sample=beacon) · [播放《纸船的回信》第二格](https://themajunjian.github.io/starpage-post/?sample=tide&ch=1&page=1&focus=panels&cue=dawn) · [发布视频](https://themajunjian.github.io/starpage-post/?view=guide&task=publish#video) · [给创作者 AI 的教程](https://themajunjian.github.io/starpage-post/kit/VIDEO_PROMPT.txt)

**一部作品有一种形式就够了。** 已经有独立动画或短剧，可以原样按集发布。已经有漫画，只想给一格配动画，沿用原画与原作品链接。普通漫画、小说和漫画预告无需改动，也无需另做视频。

## 一句话发布并上架

作者确认定稿并愿意公开发布时，把这句话发给有作品上下文和 GitHub 权限的 AI。

> 我确认有权公开这部定稿，请按 https://themajunjian.github.io/starpage-post/ai.txt 发布到我的 GitHub 公开作品仓库（需要时新建），用我的账号公开提交星页书城自动上架，核实后给我阅读链接。

委托包含公开建库或更新指定作品目录，以及提交新作的公开上架帖。只想本地试播时直接使用「打开仓库 → 本地文件夹」。教学包里的 `release/` 可以直接选取，工具与说明留在外面。仓库可放多部作品，各自使用独立目录，每部只需一份清单。

## 独立视频用 video.json

[完整示例](https://themajunjian.github.io/starpage-post/samples/beacon/video.json) · [教学包](https://themajunjian.github.io/starpage-post/kit/video-template.zip) · [Schema](https://themajunjian.github.io/starpage-post/kit/video.schema.json)

```json
{
  "version": 1,
  "title": "灯塔来信",
  "author": "星页邮局编辑部",
  "description": "一只纸船从星夜驶向黎明。",
  "tags": ["动画"],
  "language": "zh-Hans",
  "chapters": [
    {
      "id": "night",
      "title": "星夜起航",
      "src": "night.mp4",
      "subtitles": { "zh-Hans": "night.zh.vtt", "en": "night.en.vtt" }
    },
    { "id": "dawn", "title": "晨光回信", "src": "dawn.mp4" }
  ]
}
```

- 最小试播只要求 `title`、`chapters` 和每集的 `src`。清单为 UTF-8，最多 4 MiB。集数为 1 至 2,000，数组顺序就是播放顺序。没有集名会显示集号。建议提供稳定的 `id`，以便调整集序后仍可定位原集。编号以英文字母或数字开头，可用英文字母、数字、短横线和下划线，最多 48 位。
- [自动上架](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/catalog.md)另需真实署名、简介首行和 1 至 10 个题材。可选 `cover` 指向同一作品目录里的图片，`status` 为 `ongoing` 或 `completed`。支持已有的 `support` 赞助主页。没有封面时书架显示标题。
- 视频随公开作品仓库保存，使用大小写一致的相对路径。单文件最多 100 MiB。[GitHub 的仓库文件限制](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github)也适用于上传。检查器会提示 Git LFS 指针。若成片较大，可用作者控制的稳定公开 HTTPS 文件直链。不要放网页地址、签名参数、登录凭据、端口或锚点。外部字幕地址不受支持。
- 外站须允许来自阅读器的匿名跨域媒体请求，能返回正确的媒体类型，建议支持字节范围请求和快速起播。按秒续播、分享时间和非零起点的片段需要片源能跳转，无法定位时独立视频可从头播放，漫画片段会停止并提示。读者能在播放前看到域名。点播会向对应主机请求内容，对方会看到访问请求。邮局不托管第三方视频，不自动访问外站核验，不代理登录。
- MP4、WebM 是容器。设备和浏览器能否播放还取决于编码。官方横屏和竖屏样例都使用 MP4 H.264/AAC。WebM 可选，部分设备对其支持有限。一个版本即可，请用目标设备试播。
- 已有字幕按语言代码提供本地 [WebVTT](https://developer.mozilla.org/en-US/docs/Web/API/WebVTT_API/Web_Video_Text_Tracks_Format) 文件，UTF-8，每份最多 2 MiB、20,000 条。使用纯文字，按开始时间排列，条目间保留空行。播放器按时间显示文字，不套用自定义样式或位置。字幕缺失时仍可观看。

```text
WEBVTT

00:00:00.100 --> 00:00:03.800
夜里，海面收到一封信。

00:00:04.000 --> 00:00:09.950
谁把它折成了纸船？
```

## 漫画页里的 clips

[整页清单](https://themajunjian.github.io/starpage-post/samples/tide/comic.json) · [独立教学包](https://themajunjian.github.io/starpage-post/kit/clip-template.zip)

下面是 `comic.json` 中的一页，原图、原画格与原来的旁白保持不变。

```json
{
  "src": "sheet.webp",
  "panels": [
    { "id": "night", "rect": [0.0167, 0.0147, 0.9666, 0.4796] },
    { "id": "dawn", "rect": [0.0167, 0.5058, 0.9666, 0.4796] }
  ],
  "transcript": [
    { "id": "letter", "kind": "narration", "panelId": "night", "text": "夜里，我把信折成了一只船。" },
    { "id": "reply", "kind": "narration", "panelId": "dawn", "text": "天亮前，灯塔回了信。" }
  ],
  "clips": [
    { "title": "灯光越过海面", "panelId": "dawn", "lineId": "reply", "src": "reply.mp4" }
  ]
}
```

每页最多 64 个片段。没有片段就省略 `clips`。每段仅 `src` 必填，支持与独立视频相同的文件和字幕。可选 `panelId` 定位同页画格，`lineId` 引用同页 `transcript` 或 `dialogue.lines` 中已有文字的原句，沿用当前译文。原句已有画格时可只填原句编号。没有坐标也能用整页入口。不生成新图，不要求无字底稿。

整页可以选择本页片段，逐格和迷雾聚焦只显示当前格的片段。逐句时与原句绑定的动画只在相应位置提供。播放会暂停阅读器配音，结束或关闭回到原位，不推进画格或改变临时夹页。

`start`、`end` 是整段视频上的可选秒数，起点不小于 0，终点晚于起点且不得超过实际时长。字幕也按原视频时间填写。**公开的源文件可被完整下载。** 播放范围、隐藏按钮和阅读进度都不能保密。只愿公开几秒时，使用已独立确认的短片文件。漫画预告仍需遵守原有授权、广告披露和无剧透范围。

## 观看、检查与更新

- 在公开作品的放映室点「订阅更新」，打开书架时只核对清单，不拉取视频。使用稳定的分集 `id`，换字幕、修改集名和更换片源不会单独触发新集提醒。无需后台轮询。
- 单集直达和按秒分享示例为 [《灯塔来信》第二集第 3 秒](https://themajunjian.github.io/starpage-post/?sample=beacon&ch=2&id=dawn&t=3)。仓库地址使用 `?repo=OWNER/REPO&ref=main&path=BOOK&format=video`。观看进度与收藏保存在本机。打开链接、切换集数和读到相关画格都不会自动播放或预下载媒体。按下播放后才加载片源和所选字幕。可在播放器中选择字幕、调整速度和全屏，具体能力随浏览器而异。
- 运行[网页检查](https://themajunjian.github.io/starpage-post/?view=check)或下载 [check-video.mjs](https://themajunjian.github.io/starpage-post/kit/check-video.mjs) 与 [SHA-256](https://themajunjian.github.io/starpage-post/kit/check-video.mjs.sha256)。漫画片段仍用 `check-comic.mjs`。以下是两个教学包分别解压后在各自目录内的演练命令，双语要求只针对双语样例。

```sh
node tools/check-video.mjs release --release --strict --require-lang zh-Hans,en --reading-plan --json
node tools/check-comic.mjs release --release --strict --reading-plan --json
```

- 本地检查清单、文件名、大小、视频文件头与字幕时间顺序。网页仓库检查只读清单和目录。`media.externalUnverified` 表示没有联网核实的外部片源数量。即使执行 `release-review.mjs --all` 也只会读作品目录内的引用文件。实际播放、范围、内容和授权需要核实。字幕仅修改时间或文字时，增量包只需携带变化的文件。
- 新作提交 GitHub 分支上的 `video.json` 文件链接。已上架漫画增加动画时更新原清单即可。只变动字幕、动画或台词不需要重压未改变的图片。浏览器导出漫画需明确勾选片段及对应的画格和文字稿。已确认公开的整本漫画使用 `compress-comic.mjs --web` 时保留片段和字幕字节，`--lite` 只生成图片与索引。独立视频不使用漫画压图工具。

[读者离线包](offline.md)由读者手动生成，每次只收集当前作品清单引用的公开文件。作者无需准备压缩包或新增清单字段。
