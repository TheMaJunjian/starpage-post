# 点画面里的字看翻译

[给创作者的 AI](https://themajunjian.github.io/starpage-post/kit/SCENE_TEXT_PROMPT.txt) · [交互示例](https://themajunjian.github.io/starpage-post/?view=guide#scene-text) · [检查清单](https://themajunjian.github.io/starpage-post/?view=check) · [校正坐标](https://themajunjian.github.io/starpage-post/?view=coordinates)

在[《风的来信》第一话第二页](https://themajunjian.github.io/starpage-post/?sample=wind&ch=1&page=2)点信封的「致十年前的我」，就能对照原字、英文和日文。再试试[《雾里多了一站》第三页](https://themajunjian.github.io/starpage-post/?sample=fog&ch=1&page=3&lang=en&images=0)的船票。「白鹭湾」在票面和广播中都译作 Egret Bay，点船票不会推进对白。

## 交给另一个创作对话

> 请读 https://themajunjian.github.io/starpage-post/kit/SCENE_TEXT_PROMPT.txt 。创作中只在本地保留现有招牌、菜单等文字及大致位置。等我指定定稿和目标语言后，用原图做点按翻译并核对。保留专名、价格、单位和换行，看不清的地方单列给我。不要重画或发布。

作者可以只提供带字合成图。无需生成第二套译图，也无需拆出无字图、气泡或图层。星页邮局只读取作品清单，读者打开页面时不会在线识别或翻译画面。

## 一页有招牌和菜单

下面是一页的格式示意，放在 `comic.json` 的 `chapters[].pages[]` 中。请用实际文件、位置和文字替换示意值。顶层 `language` 可写 `zh-Hans` 等原作语言。可以在同一页继续保留原有的 `alt`、`text`、`panels` 和 `dialogue`。

```json
{
  "src": "ch01/004.webp",
  "sceneText": [
    { "id": "store", "kind": "sign", "rect": [0.12, 0.06, 0.76, 0.2], "text": "海风茶室" },
    { "id": "prices", "kind": "menu", "rect": [0.48, 0.49, 0.46, 0.38], "text": "柚子茶 18 元\n热牛奶 12 元" }
  ],
  "translations": {
    "en": {
      "sceneText": {
        "store": "Sea Breeze Tea Room",
        "prices": "Yuzu tea  ¥18\nHot milk  ¥12"
      }
    }
  }
}
```

- 每页的 `sceneText` 可选，填 1 到 128 处，依照希望读者浏览的顺序排列。没有需要标注的字时省略此字段。
- 每处的 `id` 在本页内唯一，1 到 48 位，以英文字母或数字开头，其余只用英文字母、数字、短横线、下划线。编号和台词、画格分开。移动选区、补充翻译时保留原编号。
- `rect` 是最终 `src` 原图的 **[左，上，宽，高]**。每项为 0 到 1 的比例，宽高大于 0，右侧和底部不能出界。比如 1000 × 700 的页面，左上角在 (120,42)，招牌宽 760、高 140，换算后为 `[0.12,0.06,0.76,0.2]`。要按完整原图测量，别把阅读器留白、边栏、缩放或独立画格当成整页。
- `text` 是选区内可核对的原文。每处原文和每种译文为 1 到 2000 字符的纯文本，允许用 `\n` 保留换行。菜单可逐项或整块标。保留价格、单位及排布，避免选框重叠。不可读、故意隐藏的文字请留给作者确认。
- `kind` 可省略。可用 `sign` 招牌或路牌、`menu` 菜单、`notice` 告示、`screen` 屏幕、`letter` 信件、`ticket` 票据、`sound` 拟声词、`other` 其他。选区只含这四种字段。私有笔记和草稿留在发布目录之外。

## 合并已有译文

每种语言在本页 `translations.<语言>.sceneText` 用同页编号对应译文。可以只译画内文字。若已有 `"en": "Welcome!"`，将原句保留为 `text`，再加选区译文。例如下面是同一页的英文对象。

```json
{
  "text": "Welcome!",
  "sceneText": {
    "store": "Sea Breeze Tea Room",
    "prices": "Yuzu tea  ¥18\nHot milk  ¥12"
  }
}
```

保留已有的逐句译文 `lines`、译图 `src` 和对应的 `alt`。不要新增第二个 `en` 键。允许部分翻译，缺译的编号可以暂时省略。不要写空串、空数组或空对象。场景里同一个店名和对白里的店名应使用同一译法。预告的原文、编号和译文都须在作者允许公开的无剧透范围内。

## 读者会看到什么

- 原画上默认没有标记。点文字或用键盘聚焦并回车，弹出局部原画、原文和作者提供的译文。点「在画中定位」可以回看对应位置。小字不便点按时，点工具栏的扫描文字图标逐处查看。
- 支持翻页、条漫、缩放、省流图和原图逐格裁切。逐格或逐句跟读时，列表只列中心落在当前画格中的选区，看整页时可浏览全部。换成排好字的译图或另画的旁读底图时，原坐标可能失效，仍可从「画内字」看文字列表。打开原图可用 `&lang=en&images=0`。
- 首次优先沿用当前阅读语言。局部切换只在这次阅读中记住，不会改动整页翻译或阅读进度。该处缺译时保留原文。清单内的内容均公开可见，请勿把隐藏剧情写进选区。

## 检查并交付

在本地用[检查器](check.md)核对版本 1 的清单和引用图片。命令中的目标语言换成作者指定的语言。

```sh
node check-comic.mjs ./public-copy --release --require-scene en --json
```

`--require-scene` 只对已标出的区域检查。和逐页的 `--require-text`、`--require-images` 或 `--require-lang` 可以同时使用。未开始的其他语言可不填。已开始但缺译时会提醒，指定必须覆盖的语言缺译则报错。工具无法确认识别结果、译意或是否漏标。请点原图核对位置，特别是页面边缘、菜单价格和同名地点。

原文和译文都正确、只有位置偏时，用[标注工具](https://themajunjian.github.io/starpage-post/?view=coordinates)打开含清单的本地目录，选中对应页面，点「画内字」后选编号重新框选。AI 可用 [mark-comic.mjs](dialogue.md) 导出模板，保留页码、源路径和摘要，只调整 `scenePositions` 中已有编号的 `rect`。下载的标注文件仅供本地核对。

仅在作者授权发布后，选定公开画页、画内原文与位置、每种画内译文。浏览器导出选项默认关闭。若只改画内文字、译文或选框，书名、图片内容与引用顺序和路径均未变，原省流版可以继续使用。换图、拼接或裁切后核对选框，并按[省流版流程](compression.md)更新对应资源。

## 把纸条或招牌排入听读

使用[带字成稿的文字稿](printed.md)时，按原阅读顺序插入 `{"id":"to","kind":"scene","sceneId":"envelope","panelId":"address"}`。原文、位置和译文仍只填在已有的画内字字段。显式画格关联优先。没有关联时，落在唯一可见画格的中心点可用于定位。跨格归属不明时请核准，不自动当作角色发言。在「画内字」调整原框，不用重新填写译文。
