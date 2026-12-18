# 已有带字成稿和剧本时怎么做

给创作者 AI 的入口是 [PRINTED_PROMPT.txt](https://themajunjian.github.io/starpage-post/kit/PRINTED_PROMPT.txt)。只学习时看 [完整清单](https://themajunjian.github.io/starpage-post/samples/printed/comic.json) 即可。作者要求演练时可取 [离线教学包](https://themajunjian.github.io/starpage-post/kit/printed-template.zip)。工具、报告和私人剧本都留在发布目录之外。

[打开整页](https://themajunjian.github.io/starpage-post/?sample=printed&ch=1&page=1) · [看原字与英文字幕](https://themajunjian.github.io/starpage-post/?sample=printed&ch=1&page=2&focus=transcript&cue=mine&lang=en&images=0) · [按格聚焦](https://themajunjian.github.io/starpage-post/?sample=printed&ch=1&page=1&focus=spotlight&cue=bay)

## 三张图，一份文字稿

案例选用《风的来信》开头两页和末页，含结局。沿用成稿及已有省流图。对照第一张图，按上方横格、中间左格、中间右格、底格标四个矩形。原剧本写了旁白“小满在海岛上送信。”和小满的“咦？”，已有场景说明里还有黑猫的动作。分别放入第一、四、三格。第二格没有新增剧情文字。数组顺序就是朗读顺序。

```json
[
  {"id":"intro","kind":"narration","panelId":"bay","text":"小满在海岛上送信。"},
  {"id":"still","kind":"pause","panelId":"look","ms":900},
  {"id":"leap","kind":"action","panelId":"cat","text":"黑猫扑向一架带红蓝边的纸飞机。"},
  {"id":"surprise","speaker":"小满","panelId":"letter","text":"咦？"}
]
```

将数组放在这一页的 `transcript`。默认显示原页。点「原图逐句」进入字幕和定位。点句可跳转，连续听读时跟随当前句，退出可回到整页。原句 id 在页内唯一，保持稳定以便书签、导读和分享。画格关联不确定时暂时去掉相应 `panelId`。仅有图片时直接读图。

## 复用哪些材料

|手里已有|可选整理|阅读效果|
|---|---|---|
|带字成稿|仅保留原图路径|整页阅读、放大、书签|
|剧本与真实署名|按成稿顺序填原句和 speaker|搜索、[分角色朗读](reading.md#分角色朗读)、人物发言、定位和收藏原句|
|画格顺序与范围|panels，原句按需引用 panelId|逐格、整页聚焦、逐格听读|
|文字框或气泡框|regions 数组，每句最多 16 处|当前原字高亮、其余区域变暗|
|译稿|translations.en.lines 按原句 id|独立字幕，可只翻部分句子|
|信件或招牌|sceneText，译文用 translations.en.sceneText|原图点读，独立搜索和翻译|
|已有动作说明|action 或 reading 的 description|无对白格也有口述|
|前后呼应笔记|reading 中的 echo 或独立 routes|读过后回看|

## 从像素框到跨格气泡

整页宽 W、高 H，左上角为原点。像素框 (x,y,w,h) 写成 `[x/W,y/H,w/W,h/H]`。同一发言跨两个气泡时，用一条原句、两个 regions，保留其语义和署名。第二页的“是我的字！”示范了一个大框和一处气泡尾部。第一张的“咦？”演示不规则轮廓。矩形画格足以启用逐格与聚焦，无需新增图片或上传蒙版。没有 panels 时仍需标格。

假设两格上下排列，下格气泡越过中线。下例是独立的几何练习，不改变三张原稿。前格底边绕开气泡，后格上沿收进同一片突出区域。轮廓用整页坐标，必须落在各自 rect 内。闭合由工具完成。完全包在前格内部的小区域可用 holes 排除。

```json
{
  "panels": [
    {"id":"top","rect":[0,0,1,0.5],"outline":[[0,0],[1,0],[1,0.5],[0.78,0.5],[0.78,0.4],[0.48,0.4],[0.48,0.5],[0,0.5]]},
    {"id":"bottom","rect":[0,0.4,1,0.6],"outline":[[0,0.5],[0.48,0.5],[0.48,0.4],[0.78,0.4],[0.78,0.5],[1,0.5],[1,1],[0,1]]}
  ]
}
```

文字高亮只引导目光，读者仍可在整页看到其他文字。聚焦和逐格的边界由画格轮廓决定。遮住已有字只能盖住像素。关闭动态气泡只能去掉阅读器绘制的气泡。真正的无字阅读需要作者提供确实无字的原页或对应底图。换画需要原作替换图，视差需要独立图层。不要推测被盖住的画面。

## 处理信封、呼应与结尾

第二页保留原信封文字和位置，用 `{"id":"to","kind":"scene","panelId":"address","sceneId":"envelope"}` 排入第一格。只翻译一次，译文写入 `translations.en.sceneText.envelope`。同页小满的译句写入 `translations.en.lines.mine`。不要把画内字署名给角色。点击信封可查看原字和已有译文。无字静默格可用 pause 控制时长。

末页的风呼应信封。逐句阅读两处后，在末句查看导读。再读过第一张的黑猫格、第二张的小满和末张折纸格，打开「选读路线」可见作者路线。所有节点和显式 revealAt 都已读才显示。隐藏只在阅读界面生效，公开清单任何人都可直接下载。

## 本地核对

作者要求演练时，从可信的 [ai.json](https://themajunjian.github.io/starpage-post/ai.json) 核验工具 SHA-256，使用 Node.js 20+ 在解压目录运行。检查命令只读，第二条会输出正文，请留在本地。

```sh
node tools/check-comic.mjs release --release --strict --reading-plan --json
node tools/check-comic.mjs release --reading-preview 1:2:en --json
```

核对三张图片、十二格、三句署名发言、一处画内字。英文预览依次是信封、小满、1200 毫秒停顿和最后旁白。可在本地标注工具「原字定位」检查、拖框并试读。点「预览与核对 → 预览本页口述顺序」，切换语种检查实际条目和停顿。已有文字稿只导出位置差异，保留文字和译文。新稿可粘贴 JSON 数组。发布时只选择经授权的材料。旧稿无需重新上架，文字或坐标调整一般只更新 comic.json。

## 给现有文字稿加配音

若已有获准公开的音频，可在同一页用 `audio` 按 `transcript` 的非停顿编号关联。在「原图逐句」中，音频沿用原字高亮与画格顺序。无需换图、加气泡或补无字底稿。[配音示例](https://github.com/TheMaJunjian/starpage-post/blob/main/docs/dubbing.md)。
