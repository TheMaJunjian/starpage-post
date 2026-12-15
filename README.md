# 漫匣 · Manga Shelf

从公开的 GitHub 仓库直接读漫画。创作者只需维护图片和一份可选的清单，读者点开一条链接就能翻页、看条漫和切换章节。

[打开阅读器](https://themajunjian.github.io/manga-shelf/) · [试读《风的来信》](https://themajunjian.github.io/manga-shelf/?sample=wind) · [创作指南](https://themajunjian.github.io/manga-shelf/?view=guide) · [下载可用样例](https://themajunjian.github.io/manga-shelf/kit/manga-template.zip)

[![风的来信 · 漫匣原创示例，点击试读](public/samples/wind/banner.webp)](https://themajunjian.github.io/manga-shelf/?sample=wind)

## 我想读漫画

1. 打开[漫匣](https://themajunjian.github.io/manga-shelf/)，选择「打开仓库」。
2. 填入 `用户名/仓库名`，或者粘贴公开仓库、作品子目录、`comic.json` 的 GitHub 链接。也可以选择本地文件夹。
3. 点击「打开阅读」。阅读时点目录选话，点设置切换条漫、翻页方向、缩放和背景。书架支持搜索、收藏和历史记录。

[从 GitHub 实时读取这部示例漫画](https://themajunjian.github.io/manga-shelf/?repo=TheMaJunjian/manga-shelf&ref=main&path=public/samples/wind&ch=2&page=1) 会打开第 2 话第 1 页。这里传入的是[作品文件夹](public/samples/wind/)，可以替换成自己的仓库。

| 操作 | 触屏与鼠标 | 键盘 |
| --- | --- | --- |
| 翻页 | 左右滑动，或点画面两侧 | ← / → |
| 向下读 | 条漫模式滚动 | 空格 / Page Down |
| 切换翻页和条漫 | 顶部模式按钮 | M |
| 显示或收起工具栏 | 点画面中间 | Esc 退出沉浸 |
| 选话 | 目录 | C |
| 切换逐页译文和译图 | 顶部翻译按钮 | T |
| 缩放 | 阅读设置或底部按钮 | + / − / 0 |
| 全屏 | 桌面顶部全屏按钮 | F |

## 我想看翻译

试读《风的来信》的[中英对照](https://themajunjian.github.io/manga-shelf/?sample=wind&ch=1&page=1&lang=en)、[英文译图](https://themajunjian.github.io/manga-shelf/?sample=wind&ch=1&page=1&lang=en&images=1)或[日文译文](https://themajunjian.github.io/manga-shelf/?sample=wind&ch=1&page=1&lang=ja)。

点「翻译」选择语言。翻页或滚动时，对照栏会跟随当前页。作者提供了译图时，可以在「原图」与「译图」之间切换。缺少译图时仍会显示原图。分享链接会保留当前语言和图片选择。

译文和译图来自作品仓库。阅读器不会把画面发给翻译服务。创作者可以把[翻译提示词](public/kit/TRANSLATE_PROMPT.txt)交给能读图的 AI，核对译文后再发布。[逐页翻译格式](docs/format.md#逐页翻译)支持单独提供文字、图片或同时提供两者。

## 我想分享自己的漫画

**最快的方式**是把[整理提示词](public/kit/AI_PROMPT.txt)交给能读取作品目录的 AI 助手。它会检查已有成稿，整理章节，生成清单和阅读链接。[网页指南](https://themajunjian.github.io/manga-shelf/?view=guide)可以一键复制提示词。

也可以[下载样例包](https://themajunjian.github.io/manga-shelf/kit/manga-template.zip)，解压并替换图片与清单，再用本地文件夹预览。只要作品仓库公开，无需为它另开 GitHub Pages，也不用复制阅读器。

**如果原仓库还存着草稿或提示词**，可直接打开本地副本，在「阅读设置 → 导出发布包」中填写公开书名和署名，勾选要分享的章节，选择是否包含翻译。下载的 ZIP 只包含整理好的清单、封面和所选章节的图片。原图及其内嵌元数据、已有简介、原文和页面说明都会保留，请解压核对后再上传到独立的公开作品仓库。

```text
my-comic/
  comic.json
  cover.webp
  ch01/
    001.webp
    002.webp
  ch02/
    001.webp
```

```json
{
  "version": 1,
  "title": "我的漫画",
  "cover": "cover.webp",
  "chapters": [
    { "title": "启程", "pages": ["ch01/001.webp", "ch01/002.webp"] },
    { "title": "归来", "pages": ["ch02/001.webp"] }
  ]
}
```

**分享链接**可以直接从阅读器复制。链接指向整本作品或具体页，`ch` 和 `page` 都从 1 开始。

```text
https://themajunjian.github.io/manga-shelf/?repo=OWNER/REPO
https://themajunjian.github.io/manga-shelf/?repo=OWNER/REPO&path=comics/book&ref=main&ch=2&page=1
```

多部作品可以放在同一仓库的不同子目录里，各自提供 `comic.json`。不提供清单时，阅读器会尝试按图片目录分话、按数字排页，可在阅读设置里导出识别结果。详见[格式和目录说明](docs/format.md)、[JSON Schema](public/kit/comic.schema.json) 和[完整清单](public/samples/wind/comic.json)。

## 访问与隐私

- 静态网页，无需注册、服务器或 GitHub 令牌。远程读取仅支持公开仓库，浏览器直接向 GitHub 请求清单和图片。缺少清单时会请求文件树，可能受到 GitHub 的访问频率和网络限制。
- 私有作品可以在本机下载或克隆后，选择「打开仓库 → 本地文件夹」。浏览器读取本地副本，不上传文件，不生成公开链接。刷新后需要重新选择。
- 在线作品的书架、收藏、阅读进度和偏好存放在当前浏览器。清除站点数据会重置这些记录。不同设备不会自动同步。
- 没有写入 `comic.json` 的文件，在公开仓库中仍然可被访问。请勿把私密草稿、密钥或不宜公开的原稿放入公开仓库。

## 开发和校验

建议 Node.js 24。所有示例图片和字体都随站点一起发布。

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

用浏览器跑端到端测试前，安装 Chromium。已安装 Chrome 时可设置环境变量 `PW_CHANNEL=chrome`。

```sh
npx playwright install chromium
npm run test:e2e
```

校验器可独立检查作品清单、文件路径大小写、图片文件头和重复引用。`--infer` 只把识别出的 JSON 输出到终端，方便先检查再保存。

```sh
npm run check:comic -- public/samples/wind
node scripts/check-comic.mjs /path/to/my-comic --infer
```

本仓库通过 [GitHub Pages 工作流](.github/workflows/pages.yml)发布。推送到 `main` 后会跑测试、构建并发布 `dist/`。在其他仓库部署时，先在 Settings → Pages 中选择 GitHub Actions，调整 `src/sources.ts`、`index.html` 和文档中的项目地址。[GitHub Pages 官方说明](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## 示例与素材

五部示例为此阅读器创作，由 OpenAI 内置图片生成工具辅助绘制。[记录的画面提示词](docs/art-prompts.json)包含各页脚本与参考图路径。标题字体为 Ma Shan Zheng 的精简字集，采用 [SIL Open Font License 1.1](public/fonts/OFL.txt)。界面图标使用 [Lucide](https://lucide.dev/)。
