# 我的漫画

这是 [漫匣](https://themajunjian.github.io/manga-shelf/) 的可运行样例《风的来信》。解压后直接选择「打开仓库 → 本地文件夹」，打开含有 `comic.json` 的这一层文件夹。

## 先检查样例

在[发布前检查](https://themajunjian.github.io/manga-shelf/?view=check)选择解压后的作品目录。也可以在当前目录使用 Node.js 24 运行以下命令，无需安装依赖。

```sh
node tools/check-comic.mjs . --json --require-lang en,ja --require-images en
```

样例应有 3 话、6 页、13 张图片，英语和日语各覆盖 6 页，英文译图 6 张。自己的作品可以按需改语言代码，允许部分翻译时使用 `node tools/check-comic.mjs . --json` 即可。更多选项见[检查说明](https://github.com/TheMaJunjian/manga-shelf/blob/main/docs/check.md)。

## 换成你的作品

1. 换掉封面和各话的图片。可以保留当前命名，也可以自己安排目录。
2. 用文本编辑器打开 `comic.json`，更新书名、作者、简介和章节。`pages` 的顺序就是阅读顺序。路径相对于这个文件，注意大小写。
3. 样例含英文译图、英文和日文译文。换作品时也要替换或删除样例里的 `translations/` 目录。每页可以只填图片路径，例如 `"ch01/001.webp"`。若保留对象写法，请更新原图 `src`、读屏说明 `alt`、原文 `text`、翻译 `translations` 和顶层原文语言 `language`。不需要的可选字段可以删掉。
4. 在本地再试读一次，确保每一话都能打开。按 T 可以检查每页的译文和译图。需要 AI 协助时，可复制[整理提示词](https://themajunjian.github.io/manga-shelf/kit/AI_PROMPT.txt)或[翻译提示词](https://themajunjian.github.io/manga-shelf/kit/TRANSLATE_PROMPT.txt)。
5. 重新检查后只上传清单、封面和实际引用的图片。`tools/` 下有完整发布提示词、补充翻译提示词、JSON Schema、命令行脚本及校验值，留在本机即可。用漫匣打开公开仓库，点阅读器里的分享按钮，即可取得阅读链接。

可以把此说明换成你自己的简介和阅读入口。更详细的示例见[格式说明](https://github.com/TheMaJunjian/manga-shelf/blob/main/docs/format.md)。
