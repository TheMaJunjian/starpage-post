# 星页邮局作品格式 v1

本文介绍漫画。网文请使用 [novel.json 小说格式](novel.md)，支持 TXT 与 Markdown 分章、稳定章节编号和作者提供的翻译。

[发布指南和链接生成器](https://themajunjian.github.io/starpage-post/?view=guide) · [AI 提示词](../public/kit/AI_PROMPT.txt) · [JSON Schema](../public/kit/comic.schema.json) · [真实示例](../public/samples/wind/comic.json) · [发布前检查](https://themajunjian.github.io/starpage-post/?view=check) · [命令行与报告](check.md)

## 电影漫画预告

可选的顶层 `trailer` 会开启影片简介页，并将作品归类为预告。真实影片可以在 `trailer` 中提供 `releaseStatus`、`releaseDate` 和 `releaseRegion`。虚构电影自动归为概念预告，省略这三个字段。此时也要填写公开署名 `author`、不剧透的开场 `description` 和题材 `tags`。详见[预告清单规则](trailer.md#清单格式)、[三页英文对照样片](../public/samples/fog/comic.json)和[发布表单](https://themajunjian.github.io/starpage-post/?view=studio)。普通漫画可省略整个 `trailer`。

## 单部漫画

将 UTF-8 编码的 `comic.json` 放在作品目录，使用相对路径引用该目录及下级目录的图片。数组顺序即阅读顺序。只有 `title`、`chapters` 和各话的 `pages` 必填。

```json
{
  "version": 1,
  "title": "风的来信",
  "author": "星页邮局编辑部",
  "description": "海岛邮差小满，收到了一封来自十年后的信。",
  "cover": "cover.webp",
  "tags": ["奇幻", "治愈"],
  "mode": "paged",
  "direction": "ltr",
  "chapters": [
    {
      "title": "海风邮局",
      "pages": [
        { "src": "ch01/001.webp", "alt": "小满骑着自行车，黑猫扑向一架纸飞机。" },
        "ch01/002.webp"
      ]
    },
    { "title": "灯塔之夜", "pages": ["ch02/001.webp", "ch02/002.webp"] }
  ]
}
```

| 字段 | 填法 |
| --- | --- |
| `version` | 数字 1，可省略 |
| `title` | 非空作品名，最长 120 字符 |
| `language` | 原文语言，例如 `zh-Hans`、`zh-Hant`、`en`、`ja` |
| `author`、`description` | 作者最长 100 字符，简介最长 2000 字符 |
| `support` | 可选的赞助主页，支持 `afdian` 和 `kofi`。见[支持作者](#支持作者) |
| `lite` | 可选布尔值。仅在作者已发布并验证同仓库 `starpage-lite` 分支同目录的压缩图时填写 `true`。单份 WebP 直接写图片路径即可，省略此字段。见[省流版教程](compression.md) |
| `cover` | 单张封面，省略时取第一页 |
| `tags` | 最多十个短标签，每个不超过 30 字符 |
| `mode` | `paged` 翻页或 `scroll` 条漫，默认翻页。读者可在阅读设置中覆盖 |
| `direction` | `ltr` 从左到右或 `rtl` 从右到左。两种都按剧情顺序写数组，不要倒排 |
| `chapters` | 1 到 2000 话，每话一个对象。标题省略时显示默认话数 |
| `chapters[].pages` | 每话至少一页。可用路径字符串，或含 `src` 和可选 `alt`、`text`、`translations`、`postcard`、`panels`、`dialogue` 的对象。读屏说明最多 1000 字符 |

- 支持 JPG、JPEG、PNG、WebP、GIF 和 AVIF，扩展名不区分大小写。文件路径区分大小写。漫画总计不超过 20000 页，清单不超过 4 MiB。
- 路径使用正斜线，不加 `./` 前缀，中文、空格和 `#` 原样填写。不能使用外部网址、绝对路径、空目录段、`..` 或反斜线。
- 请把图片作为可以直接访问的普通文件提交。Git LFS 指针文本不是图片。建议在公开前压缩超大原稿，并在手机上查看对白清晰度。
- 编辑器可通过 `"$schema": "https://themajunjian.github.io/starpage-post/kit/comic.schema.json"` 开启字段提示。文件存在性、总页数等还需单独校验。

## 画内文字

读者可以点招牌、菜单、信件等查看原文和译文。普通漫画和漫画预告都能用。原图的选区和文字写在页级 `sceneText` 数组里，译文以同一页的编号写入 `translations.en.sceneText` 等语言对象。画内译文和对白、整页译文、译图各自独立。按[画内文字格式](scene-text.md)或[给创作者 AI 的教程](https://themajunjian.github.io/starpage-post/kit/SCENE_TEXT_PROMPT.txt)准备。原有作品无需调整。

## 逐格、旁读与换画

普通页面保持原样。页面可加 `panels` 数组，标出整页上的阅读顺序和矩形范围。可选的 `dialogue` 提供按句出现的旁白、气泡和关键画面，支持 `translations.en.lines` 等逐句译文。每句的可选 `panelId` 指向同页画格，按原阅读顺序完整关联时可逐句跟读。整页无字图和换画图均与原页画格对齐时，可用 `dialogue.sheet: true` 按格裁切。分层和手动视差可单独提供。详见[完整格式和示例](dialogue.md)或[试读《明早的船》](https://themajunjian.github.io/starpage-post/?sample=ferry&ch=1&page=1)。

## 漫画明信片

[试用《风的来信》第一话](https://themajunjian.github.io/starpage-post/?sample=wind&ch=1&page=1) 的「分享漫画 → 制作漫画明信片」。读者可手动框选一格，或按顺序添加同一页的两三格。下载的 PNG 带有书名、作者、话数、页码和返回当前页的二维码。浏览器支持文件分享时也可以直接分享。二维码保留语言、译图选择和省流设置。画面取自当前图片，页外的文字译文不会印在卡上。

**默认关闭。** 普通漫画需填写顶层公开署名 `author`。作者同意读者截取并分享某一页时，在那一页的对象里设置 `"postcard": true`。每张译图单独确认。页面原本是路径字符串时，将它换成带 `src` 的对象，保持顺序和路径不变。

例如，下面这一页只允许用原图制作明信片。英文译图仍可阅读和分享链接。

```json
{
  "src": "ch01/002.webp",
  "postcard": true,
  "translations": {
    "en": { "src": "translations/en/ch01/002.webp" }
  }
}
```

- 要单独开放英文译图，在 `translations.en` 的 `src` 旁加 `"postcard": true`。授权以实际显示的图片为准。译图加载失败时按原图判断。只有文字的翻译不填写此项。
- 不在整本书或整话上设置。不依据公开、上架、许可展示封面或翻译自动推断许可。原图与对应省流副本共用同一设置。只改开关无需重压图片、迁移分支或重新上架。
- 长条页可在选框外上下滚动，轻点目标位置移动选框。键盘方向键移动，Shift 加方向键缩放，按住 Alt 可微调。
- 本地试读和电影预告不提供摘图入口。本地「阅读设置 → 导出发布包 → 漫画明信片」里可为每话的原图、各语种译图分别填入**导出前**的页码，如 `1-3,5`。留空表示全部关闭。导出不会自动继承本机清单中的授权。核对发布包重新编号后的页码、语言和署名。
- 此设置仅控制星页邮局的摘图入口，无法阻止系统截图、公开图片下载或收回已经分享的卡片。若要停用，请将对应字段改成 `false` 或移除，发布后刷新公开阅读页核对。浏览器无法导出跨域图片时仍可复制阅读链接。
- 维护旧作品时，仅在同一张图上保留此前已确认的设置。新增、替换或另行排字的图片默认关闭。作者的 AI 可读取[发布提示词](../public/kit/AI_PROMPT.txt)，经授权后检查 `postcards` 统计，并在正式阅读页核对可用范围。

## 支持作者

[生成赞助字段](https://themajunjian.github.io/starpage-post/?view=guide#support) 后，把它放在 `comic.json` 顶层，与 `title` 同级。也可在本地阅读时，通过「阅读设置 → 导出发布包 → 支持作者」填写。默认不从本地清单复制收款地址。

| 字段 | 主页格式 |
| --- | --- |
| `support.afdian` | `https://afdian.com/a/主页名` |
| `support.kofi` | `https://ko-fi.com/主页名` |

选一个或两个，替换“主页名”为平台分配的真实标识。星页邮局只接受 1 到 64 位英文字母、数字、下划线或连字符，末尾可带一个斜线。请使用上表的 HTTPS 地址，不带查询参数、片段或额外路径。不启用时省略整个 `support`。只填写自己拥有或获授权的公开主页。

主页由作品清单声明。地址无效或含未知字段时，阅读器隐藏整组入口，仍可正常阅读。检查器会报告 `invalid_support`。地址格式正确也不能证明账户属于作者。请读者到外部平台核对收款人、金额和是否为定期赞助，发现冒用时请勿付款。[作者收款与广告说明](support.md)

## 逐页翻译

在顶层填写原文语言，例如 `"language": "zh-Hans"`。把 `pages` 里要翻译的那一页改成下面的对象。原图路径和页码保持不变。其余页面可以继续使用原来的路径字符串。

```json
{
  "src": "ch01/001.webp",
  "alt": "小满骑车穿过港口，黑猫扑向纸飞机。",
  "text": "小满在海岛上送信。\n咦？",
  "translations": {
    "en": {
      "text": "Xiaoman delivers mail on an island.\nHuh?",
      "src": "translations/en/ch01/001.webp"
    },
    "ja": "小満は島で手紙を配っている。\nあれ？"
  }
}
```

- `text` 记录按阅读顺序排列的原文，用 `\n` 分隔台词。`alt` 用于读屏时描述画面。原文和译文各限 8000 字符，均为纯文本。
- `translations` 的键为语言代码，每种语言可提供字符串，或组合 `text`、`src`、`lines`、`sceneText` 的对象。译图也可以有自己的 `alt`。语言代码会统一大小写，同页请勿重复填写 `en` 和 `EN`。
- `src` 必须指向实际存在的图片，路径从 `comic.json` 所在目录开始。建议把译图放在 `translations/语言代码/` 下，与原版保持相同目录和页码。不用把译图加入正文页列表。
- 没有翻译的页面可以省略 `translations`。译图缺失或加载失败时显示原图，保留可用的译文。未提供任何翻译的作品也能正常阅读。

可直接使用[翻译提示词](../public/kit/TRANSLATE_PROMPT.txt)整理对白。发布前在本机逐页核对语序、角色名、漏行和译图路径。试读[中英对照](https://themajunjian.github.io/starpage-post/?sample=wind&ch=1&page=1&lang=en)和[英文译图](https://themajunjian.github.io/starpage-post/?sample=wind&ch=1&page=1&lang=en&images=1)。

## 多部漫画

仓库可包含多个作品目录，各放一份清单。例如 `comics/风的来信/comic.json` 和 `comics/狸猫食堂/comic.json`。打开整个仓库时，如果根目录没有清单，阅读器会寻找下级作品。只发现一部就直接打开，多部会让读者选择。

指定子目录可以跳过扫描。推荐直接复制 GitHub 文件夹地址或清单文件的地址。清单所属目录是图片路径的起点。

## 只有图片时

找不到清单时，星页邮局会尝试以下规则。自动识别只适合目录清楚的作品，作者清单优先。

1. 检查常用图片扩展名，跳过隐藏目录、工具、缩略图、草稿和 `translations/`、`locales/`、`译图/` 等目录，过滤封面和海报等常用文件名。根目录 `cover.*` 或 `封面.*` 可用于书架。
2. 有 `comic/`、`comics/`、`chapters/`、`pages/`、`正篇/`、`正文/` 或 `漫画/` 时，优先使用这些目录与番外。否则按图片所在文件夹分话。`2.webp` 排在 `10.webp` 前面，缺号不会产生空白页。
3. 若 `comic/` 是连续编号的正文，可在 `studio/volumes.json` 中写入 `[[1, "第一卷"], [22, "第二卷"]]`。第 1 至 21 页归入第一卷，从第 22 页起进入第二卷。空卷暂不显示。`bonus/`、`extra/`、`extras/`、`番外/` 或 `附录/` 排在最后。
4. 阅读时打开「阅读设置 → 导出清单」，核对并按需修改，再保存到作品目录中。自动识别不会修改源文件。

## 链接参数

| 参数 | 用途 |
| --- | --- |
| `repo` | `用户名/仓库名`，公开仓库 |
| `ref` | 分支、标签或提交号。省略则使用默认分支的 HEAD。分支名含斜线时建议在高级选项中明确填写完整分支名 |
| `path` | 从仓库根目录算起的作品子目录。根目录省略 |
| `ch`、`page` | 话数和话内页码，均从 1 开始。省略时尝试在本机续读。越界会收回到有效范围 |
| `lang` | 翻译语言代码，例如 `en` 或 `ja`。没有对应版本时打开原版 |
| `images` | 配合 `lang` 使用。`1` 优先显示译图，`0` 保留原图。省略时默认显示原图，只有译图的语言则自动显示译图 |
| `sample` | 内置样例代号，如 `wind`，与 `repo` 二选一 |

分享时可在阅读器里选当前页或从头阅读。链接使用 URL 编码，推荐交给[链接生成器](https://themajunjian.github.io/starpage-post/?view=guide)处理。给连载作品使用分支地址即可跟随更新。需要一版固定画面时，指定完整提交号。

阅读器在当前浏览器保存线上作品上次读到的图片路径。新页插到前面时，会尽量按路径找回原页。如果上次已经读完，再追加内容后从书架打开，会跳到第一张新页。带明确话数和页码的链接优先采用链接位置。

## 由本地素材生成发布包

1. 在「打开仓库 → 本地文件夹」选择作品目录，确认分卷和顺序。需要调整时，先在阅读设置里导出清单，修改后保存到原作品目录，再重新打开。
2. 点「阅读设置 → 导出发布包」，确认公开书名，署名可以留空。按话勾选，页码从 1 开始。选中某话后，页码留空表示整话。`1-3,5` 只选第 1、2、3、5 页。交叉区间自动合并，按原阅读顺序排列，越界或错误的范围不能导出。
3. 各语言的译文和译图分开选择，选择仅作用于勾选的页。原封面、章节名、简介与标签、原文和图片说明都需要主动勾选。默认封面是选中内容的第一页。原封面如果引用了排除的页或译图，也会改用这一页。
4. 默认发布一套阅读版 WebP，最大宽度 1280 像素。双画质还会另做一份省流包，先发布到作者仓库的 `starpage-lite` 分支，再发布常规包。见[双画质步骤](compression.md)。WebP 和静态 PNG 只写入画面，动画变成单帧，色彩和体积可能变化。「保留原文件」会保留动画，也可能保留生成提示词、坐标或设备信息。转换失败会中止导出。
5. 点「核对发布内容」逐张查看源图，展开 `comic.json` 检查公开文字。下载的 ZIP 仅有新清单和被引用的图片。页面按 `ch01/001.webp` 等方式重新编号，独立封面命名为 `cover` 加扩展名，同一路径只保存一份。原文件不变，ZIP 不会自动上传。超大作品可以分卷导出。
6. 解压到新空目录，使用[发布目录检查](https://themajunjian.github.io/starpage-post/?view=check&release=1)复查并试读。将解压后的清单和图片上传到独立的公开作品仓库，在星页邮局粘贴公开地址，复制阅读链接。不要上传 ZIP、检查报告或私有库历史。

每次导出的内容是独立作品，章节和图片均从头编号。连载更新时，可重新导出所有确认公开的章节，或者在新的作品子目录发布新卷。只导出最新一话时，切勿用它直接覆盖已有多话作品。先核对同名文件和新旧清单的差异。

勾选「画内文字」中的原文与位置后，再选择允许公开的画内译文语言。整页译文、译图和旁读的选项各自独立。请在下载前展开清单核对。

## 排查问题

| 现象 | 处理方式 |
| --- | --- |
| 提示未找到仓库 | 确认无需登录即可访问，检查仓库名、分支和子目录。私有作品请选本地文件夹 |
| 仓库没有清单且扫描失败 | 检查网络和 GitHub 访问限制。目录过大时，请直接提供作品子目录的 `comic.json` 链接 |
| 章节正确但某页打不开 | 核对扩展名、大小写、清单所在目录、文件是否已经提交，以及原文件是否能直接打开 |
| 页面顺序不对 | 导出清单调整 `chapters` 或 `pages` 顺序。避免把草稿和成稿混放 |
| 上传后仍读到旧版本 | 等待 GitHub 文件缓存更新，或在高级选项中指定最新提交号 |
| 需要离线检查 | 在阅读器源码目录使用 `npm run check:comic -- 作品目录`，或在已加载的网页里用本地文件夹预览 |

私有创作库与公开成稿库要使用不同的仓库。GitHub 按[仓库可见性](https://docs.github.com/en/repositories/creating-and-managing-repositories/about-repositories#about-repository-visibility)控制访问。作品目录和 `comic.json` 决定阅读顺序，不能隐藏公开仓库内的其他文件。请遵守 [GitHub 凭据安全指南](https://docs.github.com/en/rest/authentication/keeping-your-api-credentials-secure)，不把令牌放在网址、清单或网页源代码内。
