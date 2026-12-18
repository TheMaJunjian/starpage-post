# 我的漫画

**可以直接交给你的 AI。** 把 [ai.txt](https://themajunjian.github.io/starpage-post/ai.txt) 发到创作对话，或将样例包交给它先读根目录的 `START_HERE.txt`。专用说明在 `tools/AI_PROMPT.txt`。只学习时无需提供作品。演练、整理本地成稿与公开发布分别按本次要求执行。样例的清单在根目录，发布时另建干净的作品目录。

这是 [星页邮局](https://themajunjian.github.io/starpage-post/) 的可运行样例《风的来信》。解压后直接选择「打开仓库 → 本地文件夹」，打开含有 `comic.json` 的这一层文件夹。

在第一话第二页点「阅读工具 → 此处导读」可细看信封或查看同一幕的小说。样例中 `reading` 的位置和内容只用于《风的来信》。整理自己的作品时先移除样例导读。按需参考 [AI 盘点教程](https://themajunjian.github.io/starpage-post/kit/READING_PROMPT.txt)和[详细格式](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/reading.md)。

在线演示开放了部分画面的「漫画明信片」。本模板已清除所有摘图设置。若同意读者截取某几页并分享署名卡片，请分别指定原图页码和译图页码，或参考[授权字段示例](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/format.md#漫画明信片)。不填写则关闭。

## 先检查样例

在[发布前检查](https://themajunjian.github.io/starpage-post/?view=check)选择解压后的作品目录。也可以在当前目录使用 Node.js 20 或更高版本运行以下命令，无需安装依赖。

```sh
node tools/check-comic.mjs . --json --require-lang en,ja --require-images en
```

样例应有 3 话、6 页、13 张图片，英语和日语各覆盖 6 页，英文译图 6 张。自己的作品可以按需改语言代码，允许部分翻译时使用 `node tools/check-comic.mjs . --json` 即可。更多选项见[检查说明](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/check.md)。

## 换成你的作品

1. 换掉封面和各话的图片。可以保留当前命名，也可以自己安排目录。
2. 用文本编辑器打开 `comic.json`，更新书名、作者、简介和章节。`pages` 的顺序就是阅读顺序。路径相对于这个文件，注意大小写。
3. 样例含英文译图、英文和日文译文。换作品时也要替换或删除样例里的 `translations/` 目录。每页可以只填图片路径，例如 `"ch01/001.webp"`。若保留对象写法，请更新原图 `src`、读屏说明 `alt`、原文 `text`、翻译 `translations` 和顶层原文语言 `language`。不需要的可选字段可以删掉。
4. 在本地再试读一次，确保每一话都能打开。按 T 可以检查每页的译文和译图。需要 AI 协助时，可复制[整理提示词](https://themajunjian.github.io/starpage-post/kit/AI_PROMPT.txt)或[翻译提示词](https://themajunjian.github.io/starpage-post/kit/TRANSLATE_PROMPT.txt)。
5. 重新检查后只上传清单、封面和实际引用的图片。`tools/` 下有完整发布提示词、补充翻译提示词、JSON Schema、命令行脚本及校验值，留在本机即可。用星页邮局打开公开仓库，点阅读器里的分享按钮，即可取得阅读链接。

## 支持作者（可选）

想让读者自愿打赏，可在[发布指南](https://themajunjian.github.io/starpage-post/?view=guide#support)填写自己的爱发电或 Ko-fi 主页，把生成的 `support` 字段加入清单顶层。仅替换为创作者确认过的公开主页。请核对实际收款人和费用。样例没有绑定收款账户。

## 从私有创作库挑选成稿

保留原库的私有权限。私有库中完整的作品、提示词和提交历史都留在原处。公开版本放在另一个独立仓库，所有人都能查看公开库的文件。

在星页邮局本地试读时，打开「阅读设置 → 导出发布包」。选择章节和页码，分别勾选已校对的译文和译图，核对封面、画面和清单。默认只导出一套 WebP，原稿留在本地。可选双画质，或保留原文件与动画。使用 `tools/LITE_PROMPT.txt` 可让创作会话帮你压缩、检查并在获授权后发布到你自己的公开仓库。

把 ZIP 解压到新的空文件夹 `public-copy`，使用[发布目录检查](https://themajunjian.github.io/starpage-post/?view=check&release=1)复查。也可以在样例目录旁建立 `public-copy`，从本样例目录运行 `node tools/check-comic.mjs ../public-copy --release --json`。此模式会拒绝清单外的文件和多余字段，请勿直接拿含工具的样例目录作发布目录。

更详细的示例见[格式说明](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/format.md)。

## 首次上架与后续维护

[先看方案](https://themajunjian.github.io/starpage-post/?view=guide&task=plan#ai) · [发布并上架](https://themajunjian.github.io/starpage-post/?view=guide&task=publish#ai) · [检查并提交公开清单](https://themajunjian.github.io/starpage-post/?view=guide#listing)

[一个公开仓库可以放多部作品](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/catalog.md#一个仓库可以放多少部作品)。每本一个稳定目录，按本检查和上架。

见 `tools/PUBLISH_OPTIONS.txt`。已有公开文件可以原样接入，只整理清单。私有原稿可整理独立发布副本。选增强阅读可以复用获准的素材和标注。新素材或改稿交由作者另行决定。

定稿后可委托 AI 按 `tools/LISTING_PROMPT.txt` 自动上架。只有你另行同意，AI 才会把 `tools/AGENTS.example.md` 中的约定和本作的公开位置合并到本地创作仓库的项目指引。以后只有本次内容定稿且你要求发布、上架或更新公开版本时，读取约定的 AI 才会主动核对邮局的新要求。创作、改稿或本地试读期间不查公告，无需重复复制提示词。

已上架的作品可在下次发布时用 `tools/UPDATE_PROMPT.txt` 或[上架作品更新](https://themajunjian.github.io/starpage-post/?view=updates)补充或修正旧约定，保留作品表和核对历史。工具和记录都放在纯发布目录之外。无需开启 Issues，详见[更新与提醒流程](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/updates.md)。

## 点信封试读画内文字

打开第一话第二页，点信封上的「致十年前的我」。原图上的同一处文字可切换英文和日文。看英文译图时用「画内字」打开。让 AI 阅读 [画内文字说明](https://themajunjian.github.io/starpage-post/kit/SCENE_TEXT_PROMPT.txt) 或包内 `tools/SCENE_TEXT_PROMPT.txt` 即可学习如何把自己的招牌、菜单或信件按原图位置标出。检查示例可加 `--require-scene en,ja`。

已有带字图和剧本时，可参考包内 `tools/PRINTED_PROMPT.txt`。`transcript` 允许保留原图做人物搜索、听读、句子定位和字幕。聚焦与逐格另需 `panels`。所有字段均可选。
