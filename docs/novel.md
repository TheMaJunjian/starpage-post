# 在星页邮局发布小说

制作小说包时可展开「创作分工与委托」，填写获准公开的分工、AI 工具和委托原帖编号。已用 `novel.json` 的作品也可以直接参考[清单示例](commissions.md)，两项都可省略。

**可以直接交给你的 AI。** 把 [ai.txt](https://themajunjian.github.io/starpage-post/ai.txt) 发到创作对话，或将样例包交给它先读根目录的 `START_HERE.txt`。专用说明在 `tools/NOVEL_PROMPT.txt`。只学习时无需提供作品。演练、整理本地成稿与公开发布分别按本次要求执行。样例的公开文件在 `release/`，不要把整包上传。

一章一个文件，作者在自己的公开仓库连载，读者打开链接就能看。星页邮局按需读取当前章，无需创建账号。正在创作的内容可保留在本地或另一个私有仓库。

[小说书城](https://themajunjian.github.io/starpage-post/?format=novel) · [发布指南](https://themajunjian.github.io/starpage-post/?view=guide#novel) · [中英示例包](https://themajunjian.github.io/starpage-post/kit/novel-template.zip) · [给 AI 的提示词](https://themajunjian.github.io/starpage-post/kit/NOVEL_PROMPT.txt) · [发布前检查](https://themajunjian.github.io/starpage-post/?view=check)

正文可直接搜索、听读、夹页、回看、加书签和编排选读路线。按需搜索全书才会逐章下载。作者可从网页发布向导另存 EPUB 或 TXT。作品顶层 `reading` 能把注释、人物资料、呼应和分支挂到原文段落，也能切到另一部漫画的同一幕。可省略，见[导读格式](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/reading.md)与 [AI 盘点教程](https://themajunjian.github.io/starpage-post/kit/READING_PROMPT.txt)。使用样例包时，请勿把样例的导读复制到自己的小说。

## 先读一部

- [《借星人》](https://themajunjian.github.io/starpage-post/?sample=stars) 采用 Markdown。正文中的引文和分隔符可以直接排版。
- [《风的来信》小说版](https://themajunjian.github.io/starpage-post/?sample=wind-text) 采用 TXT。选择工具栏上的译文按钮可以切换到 [English](https://themajunjian.github.io/starpage-post/?sample=wind-text&lang=en)，目录还可跳转到[漫画版](https://themajunjian.github.io/starpage-post/?sample=wind)。
- [从公开仓库读取同一部作品](https://themajunjian.github.io/starpage-post/?repo=TheMaJunjian/starpage-post&ref=main&path=public/samples/wind-text&format=novel)。查看[原始清单](https://github.com/TheMaJunjian/starpage-post/blob/main/public/samples/wind-text/novel.json)。

阅读时，轻点正文收起或显示工具栏。在「阅读设置」中可调字号、字体、行距、字距、段距、页边距和桌面行宽。重新排版时尽量保留当前段落。键盘左右键切章，C 打开目录，Esc 返回。分享时可选「当前位置」或「从头阅读」。公开作品的书架、收藏、阅读位置与设置保存在当前浏览器。清空浏览器站点数据会丢失这些记录。

### 纸张与背景

保留默认的星纸或夜读，也可选择月白、竹影、海岛或旧纸。页边流星默认关闭，只在小说正文两侧显示。系统开启减少动态效果时暂停。阅读器不会把动画覆盖在漫画上。

「选择本机背景图」接受 20 MB、5000 万像素以内的 JPG、PNG 或 WebP。浏览器把它转为一张最长边不超过 2048 像素的静态图，保存到本机的 IndexedDB。可调亮度、不透明度和模糊程度，正文区域会淡化。图片不会上传、写入作品清单或附在分享链接里。浏览器禁用存储或空间不足时可能仅本次可见。

「停用图片」会暂时隐藏图片，「恢复默认」也会重置排版、纸张和流星。要清除这台设备上的图片，请点「移除本机图片」。这些偏好在同一浏览器中的小说之间共用，同一浏览器配置的其他使用者也可能看到。作者无需改动作品仓库。

## 只有一个文件

打开「打开仓库」，粘贴 GitHub 的公开 TXT 或 Markdown 文件链接。也可切到「本地文件夹」，选择「打开单本 TXT / Markdown」。输入为 UTF-8，最大 8 MiB。单文件会一次性读取，按独立的「第一章 初见」「Chapter 1」或 Markdown 一、二级标题尝试分章，分章结果请先预览。独立文件的阅读地址也可以直接分享，例 [《借星人》第一章](https://themajunjian.github.io/starpage-post/?repo=TheMaJunjian/starpage-post&ref=main&path=public/samples/stars/chapters/01.md&format=novel)。

本地选择的文件仅供当前页面试读，刷新后需重新选择。地址中的临时标识无法分享给别人。长篇、翻译和连载建议使用下方清单。

## 让另一个 AI 接手

把下面这段话连同作品位置和允许公开的章节范围发给创作会话。

> 请按 https://themajunjian.github.io/starpage-post/kit/NOVEL_PROMPT.txt 将我指定的网文定稿整理为星页邮局小说，保留原文、已有译文与稳定章节编号。先在独立 release 目录运行检查并试读。仅在我授权的公开仓库、分支和范围内发布，最后交付可点击的阅读链接和检查结果。

## 手工准备连载

解压示例包，以 `release/` 为独立发布目录。只有这个目录里的小说文件需要放进作者的公开作品仓库。将脚本、提示词和草稿留在外面。也可以在发布指南里选取定稿，在本机生成发布包。

```text
release/
  novel.json
  cover.webp
  chapters/
    01.txt
    02.md
  en/
    01.txt
```

最小的 `novel.json` 只需要书名与正文路径列表。

```json
{"title":"山城来信","chapters":["chapters/01.txt","chapters/02.md"]}
```

连载示例中，第一章提供英文译文，第二章暂时只有中文。读者选择英文后，缺译章节会提示并显示原文，下一章有英文时自动恢复。

```json
{
  "version": 1,
  "title": "山城来信",
  "author": "笔名",
  "description": "每晚最后一班缆车上，总有一封没有收件人的信。",
  "cover": "cover.webp",
  "language": "zh-Hans",
  "status": "ongoing",
  "tags": ["悬疑", "都市"],
  "chapters": [
    {
      "id": "first-letter",
      "title": "末班车",
      "src": "chapters/01.txt",
      "translations": {
        "en": {"title":"The Last Car","src":"en/01.txt"}
      }
    },
    {"id":"station","title":"无人站","src":"chapters/02.md"}
  ]
}
```

| 字段 | 约定 |
| --- | --- |
| title、author、description | 书名必填，至多 120 字符。署名至多 120 字符，简介至多 4000 字符。书城取首行作为短简介。 |
| cover、tags | 封面可省略，支持 JPG、PNG、WebP、GIF、AVIF。最多 10 个标签，每个至多 30 字符。 |
| language、status | 用 zh-Hans、en、ja 等语言代码。ongoing 表示连载，completed 表示已完结。 |
| chapters | 按数组顺序阅读，1 至 10000 章。可以直接填路径，也可用对象。 |
| id、title、src | 章节 id 全书唯一，至多 128 字符。省略时使用 src。章名至多 160 字符。src 必填，使用独立的 UTF-8 文本文件。 |
| translations | 每章按语言代码配置，值可为译文文件路径或含 src、title 的对象。省略译名时用原章名。 |
| support | 可选。只填作者确认的爱发电或 Ko-fi 主页，读者直接支持作者。参考[赞助说明](https://themajunjian.github.io/starpage-post/?view=guide#support)。 |

文件路径以清单所在目录为起点，大小写必须吻合，只用正斜杠。请勿引用外部 URL、上级目录、Git LFS 指针或未授权作品。清单最大 4 MiB，每份正文和译文最大 2 MiB，最多 20000 个排版段落。格式见 [JSON Schema](https://themajunjian.github.io/starpage-post/kit/novel.schema.json)。

每行一段，空行可选。`.txt` 保留纯文字。`.md` 和 `.markdown` 另支持标题、引用、双星号加粗和整行分隔线。未支持的语法按文字显示。HTML、脚本、图片地址不会被解释成页面内容或远程请求。清单已写标题时，建议正文直接从第一段开始。

## 检查与分享

用浏览器的[发布前检查](https://themajunjian.github.io/starpage-post/?view=check)选择解压后的 release 文件夹。也可下载 [check-novel.mjs](https://themajunjian.github.io/starpage-post/kit/check-novel.mjs) 和 [SHA-256](https://themajunjian.github.io/starpage-post/kit/check-novel.mjs.sha256) 校验脚本，在示例包目录用 Node.js 20 或更高版本运行。

```sh
node tools/check-novel.mjs ./release --release --json
node tools/check-novel.mjs ./release --release --require-text en --strict
```

第一条检查清单、正文、封面、译文与多余文件。第二条还要求全书英文译文齐全，任何提醒都会让严格模式不通过。工具只读文件，不联网。粘贴清单时只能检查声明，公开仓库检查只对照文件树、路径与大小，不下载各章。发送报告给 AI 前请先核对其中的文件名。

确认没有未来章节、私密批注、隐藏文件、封面隐私信息或未授权内容。只将核准的文件推送到公开仓库。所有公开文件及其 Git 历史都可被访问，清单外的文件也一样。不要把私稿放进公开仓库的其他分支。星页邮局不索取令牌。

```text
https://themajunjian.github.io/starpage-post/?repo=OWNER/REPO&format=novel
https://themajunjian.github.io/starpage-post/?repo=OWNER/REPO&ref=main&path=books/my-story&format=novel
```

在[发布指南](https://themajunjian.github.io/starpage-post/?view=guide#novel)粘贴真实仓库地址，生成读者链接并试读。以后追加章节时沿用已有 id。读者追到最新章后，再次打开会从新章开始。链接中 ch 和 p 分别是从 1 开始的章节与段落，id 优先于 ch，lang 可指定已有译文。插入或调整章节后，稳定的 id 可继续指向同一章。正文重排后段落位置可能变化。

链接打开即读，无需先申请收录。希望在书城公开展示时，补齐署名、题材与一句简介，再按[上架说明](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/catalog.md)提交。

## 首次上架与后续维护

[先看方案](https://themajunjian.github.io/starpage-post/?view=guide&task=plan#ai) · [发布并上架](https://themajunjian.github.io/starpage-post/?view=guide&task=publish#ai) · [检查并提交公开清单](https://themajunjian.github.io/starpage-post/?view=guide#listing)

[一个公开仓库可以放多部作品](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/catalog.md#一个仓库可以放多少部作品)。每本一个稳定目录，按本检查和上架。

见 `tools/PUBLISH_OPTIONS.txt`。已有公开文件可以原样接入，只整理清单。私有原稿可整理独立发布副本。选增强阅读可以复用获准的素材和标注。新素材或改稿交由作者另行决定。

定稿后可委托 AI 按 `tools/LISTING_PROMPT.txt` 自动上架。只有你另行同意，AI 才会把 `tools/AGENTS.example.md` 中的约定和本作的公开位置合并到本地创作仓库的项目指引。以后只有本次内容定稿且你要求发布、上架或更新公开版本时，读取约定的 AI 才会主动核对邮局的新要求。创作、改稿或本地试读期间不查公告，无需重复复制提示词。

已上架的作品可在下次发布时用 `tools/UPDATE_PROMPT.txt` 或[上架作品更新](https://themajunjian.github.io/starpage-post/?view=updates)补充或修正旧约定，保留作品表和核对历史。工具和记录都放在纯发布目录之外。无需开启 Issues，详见[更新与提醒流程](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/updates.md)。

## 小说选句与原文配音

读者可在同一段中选中文字，按段落或具体范围保存私人批注、试配和分享定位链接。作者已有可公开的成品录音时，可在章节对象加 `"audio":{"1":"audio/p1.mp3","2.1":"audio/p2a.wav"}`。数字为阅读器的原文段号或段号.句号，从 1 起。同一段二选一。改稿后需核对实际分段。详见[配音说明](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/dubbing.md)和[给 AI 的步骤](https://themajunjian.github.io/starpage-post/kit/DUBBING_PROMPT.txt)。
