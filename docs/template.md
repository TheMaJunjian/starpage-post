# 我的漫画

这是 [漫匣](https://themajunjian.github.io/manga-shelf/) 的可运行样例《风的来信》。解压后直接选择「打开仓库 → 本地文件夹」，打开含有 `comic.json` 的这一层文件夹。

## 换成你的作品

1. 换掉封面和各话的图片。可以保留当前命名，也可以自己安排目录。
2. 用文本编辑器打开 `comic.json`，更新书名、作者、简介和章节。`pages` 的顺序就是阅读顺序。路径相对于这个文件，注意大小写。
3. 样例含英文译图、英文和日文译文。换作品时也要替换或删除样例里的 `translations/` 目录。每页可以只填图片路径，例如 `"ch01/001.webp"`。若保留对象写法，请更新原图 `src`、读屏说明 `alt`、原文 `text`、翻译 `translations` 和顶层原文语言 `language`。不需要的可选字段可以删掉。
4. 在本地再试读一次，确保每一话都能打开。按 T 可以检查每页的译文和译图。需要 AI 协助时，可复制[整理提示词](https://themajunjian.github.io/manga-shelf/kit/AI_PROMPT.txt)或[翻译提示词](https://themajunjian.github.io/manga-shelf/kit/TRANSLATE_PROMPT.txt)。
5. 只将可公开的内容上传到你的 GitHub 公开仓库。用漫匣打开仓库，点阅读器里的分享按钮，即可取得阅读链接。

可以把此说明换成你自己的简介和阅读入口。更详细的示例见[格式说明](https://github.com/TheMaJunjian/manga-shelf/blob/main/docs/format.md)。
