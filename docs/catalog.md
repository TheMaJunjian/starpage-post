# 把作品送进星页邮局书城

[逛书城](https://themajunjian.github.io/starpage-post/) · [我的书架](https://themajunjian.github.io/starpage-post/?view=shelf) · [上架、更新或下架](https://github.com/TheMaJunjian/starpage-post/issues/new?template=listing.yml)

## 读者怎样找书

书城展示编辑已收录的公开漫画、[小说](https://themajunjian.github.io/starpage-post/?format=novel)和[电影漫画预告](https://themajunjian.github.io/starpage-post/?format=preview)。三类作品在「全部作品」中一起展示，点「漫画」只看普通漫画。小说未提供封面时显示书名。可搜索书名、作者、仓库、标签、简介，或组合题材、形式和翻译语言。例如[只看有英文翻译的科幻短篇](https://themajunjian.github.io/starpage-post/?tag=科幻&format=single&translation=en)。复制地址就能分享筛选条件。

预告专区可按[已上映](https://themajunjian.github.io/starpage-post/?format=preview&release=released)、[未上映](https://themajunjian.github.io/starpage-post/?format=preview&release=upcoming)、[概念预告](https://themajunjian.github.io/starpage-post/?format=preview&release=concept)和[待确认](https://themajunjian.github.io/starpage-post/?format=preview&release=unknown)筛选，还能叠加题材和翻译语言。状态、上映地区与日期显示在片名下方，广告另行标明。点击海报先看简介。

默认按编辑顺序排列。还可以按上架日期、篇幅或书名排序。「猜你喜欢」只在当前浏览器里比较已收录作品的题材。收藏的题材权重是读过的三倍，优先显示没读过、没收藏的相似作品，并标明相似之处。没有可参考的记录时沿用编辑顺序。推荐不会把你的阅读记录写进分享链接。

个人书架显示自己收藏、读过或导入的作品。阅读历史只显示读过的作品。记录保存在当前浏览器，本地文件夹关闭或刷新后需重新选择。私人导入不会自动进入书城或参与题材推荐。

## 对照书城和当前公开版本

作者要求核验时，可把作品的完整阅读链接交给 AI，按[线上验收说明](check.md)使用 `--published` 和 `--catalog`。预期已收录时用 `--listed`。比较书名、署名、简介首行、封面路径、题材、语言、译文、章页数、卷数、完结状态、预告声明及上映资料。书城里的推荐位、版本说明、缓存封面需要编辑另行确认。发现差异时报告具体字段，不自动改目录或发布 Issue。

## 创作者怎样上架

题材、画风、叙事、分章、画页数量与顺序由作者决定。邮局核对的是能否读取和展示已确认的成稿。缺少资料时请作者补充，不为上架改写作品。

小说按[小说发布说明](novel.md)准备 `novel.json`、UTF-8 分章文件和可选的封面与各章译文。清单中请写好书名、公开署名、简介、题材及连载状态。先用[发布前检查](https://themajunjian.github.io/starpage-post/?view=check&release=1)检查独立目录，确认公开链接可以阅读，再按下方第 3、4 步申请。单个 TXT 或 Markdown 链接可直接阅读，申请上架时需补齐清单。

漫画按以下步骤准备。

1. 用[发布提示词](https://themajunjian.github.io/starpage-post/kit/AI_PROMPT.txt)或[格式说明](format.md)准备一份独立的公开成稿。每部作品一个目录，在 `comic.json` 写好 `title`、`author`、`description`、`tags`、`cover`、`chapters`。书城使用简介第一行的前 220 个字符。请核对作者确认的公开简介和题材，标签为 1 至 10 个。翻译按页填在 `translations`，电影预告还有[预告专用字段](trailer.md)。
2. 先在[发布前检查](https://themajunjian.github.io/starpage-post/?view=check&release=1)核对文件、页序和译图。只把核对过的成稿发布到公开仓库，自己点开读者链接试读。**这时已能直接分享。** 想为慢网读者节约流量，可加做[省流版](compression.md)。
3. 申请时把[首次上架提示词](https://themajunjian.github.io/starpage-post/kit/LISTING_PROMPT.txt)交给 AI。若已使用新版发布提示词，只要说「请帮我申请上架」即可。作者同意后，AI 在本地创作仓库记住作品位置和维护约定，以后只在成稿进入发布阶段时主动核对新要求。也可跳过此项。
4. [提交收录申请](https://github.com/TheMaJunjian/starpage-post/issues/new?template=listing.yml)。表单内容公开可见。请用能证明发布权限的账号提交，标明公开作品地址、署名、创作方式和内容提醒，选择封面授权范围。请勿提交私人信息、令牌、草稿或私有仓库。编辑确认来源、链接、内容和授权后再收录，首页推荐单独选择。
5. 补充翻译、改变清单或封面时，可用同一表单申请更新。阅读器打开作品时从指定仓库读取最新清单，书城上的简介、篇幅和筛选信息则随网站重新发布更新。作者可申请下架或撤回展示副本，历史提交和第三方缓存可能仍保留以前的公开文件。

## 让星页邮差提醒我（可选）

漫画与漫画预告的作者可以按作品申请。首次上架时，选择「星页邮差」里的开通选项，确认愿意公开本人的 GitHub 用户名，在表单里填写用户名，不加 @。未选择时保留原设置，新作品默认不开通。一个仓库里可以为不同的作品登记不同作者，小说跳过此项。

来信由读者在星页仓库提交，提交后立即公开。逐条审核通过后，机器人在原帖 @ 作者。无需开启作品仓库的 Issues。已指定的邮箱、表单或关闭设置优先。已有作品可用同一表单申请「更改本作的星页邮差提醒」或停用。[登记清单](https://themajunjian.github.io/starpage-post/postman.json) · [核验、审核与退出](postman.md)

## 以后怎样知道需要更新

新内容定稿后，告诉读取了约定的 AI「发布这一话」即可。只委托创作或修改本地文件时，不查公告或 Issue。关闭 Issues 不影响收录。尚未保存的作品可在下次发布时到[上架作品更新](https://themajunjian.github.io/starpage-post/?view=updates)选择仓库，试读、检查，或复制专用提示词交给自己的 AI。勾选本地记录后交给 AI 一次，以后发布时无需再次复制。详见[更新与提醒流程](updates.md)。

若希望在公开作品仓库接收邮局的维护提醒 Issue，请在上架表单里单独选择。提醒按仓库登记，适用于该仓库内全部上架作品。随时可在同一表单申请关闭。仅变更提醒偏好时保留原封面授权，不需要修改作品。上架和维护提醒都不会开通[星页公开收件箱](postman.md)。[读者反馈渠道](format.md#读者反馈)由作者另行决定。

## 哪些文件放在哪里

- 作者仓库保管正文、译文、图片及清单（`comic.json` 或 `novel.json`）。星页邮局不要求作者提供仓库写入权限。
- 站点公开[书目](https://themajunjian.github.io/starpage-post/catalog.json)，包括地址、署名、简介、标签、篇幅、翻译语言和封面位置。获得授权后可在本站 `public/covers/` 保存封面展示副本，列表和手机使用小图。未授权保存时，读者直接加载作者的公开封面。
- 仅有分享链接、在书架收藏或通过检查均不会自动上架。书城只列出已收录的公开作品。任何人都能查看公开仓库和公开分支的文件。

## 维护者与 Codex 的步骤

在星页邮局仓库安装 Node.js 24 依赖后，先生成条目草稿。作品在根目录时省略最后的目录，分支也可改为不可变的提交号。

```sh
npm ci
npm run catalog:entry -- OWNER/REPO main path/to/book
```

脚本以匿名方式取公开清单并输出书目 JSON，不会自动加入目录或推送。核对申请人、署名、AI 披露、宣传性质和封面授权。检查全部文件和翻译，试读首尾页。若作者允许保存封面，在本机用已核对的公开成稿运行以下命令，使用新的文件名。

```sh
npm run compress -- --cover ../public-copy public/covers/my-book.webp
```

小说也使用 `npm run catalog:entry`，可直接传入公开 `novel.json` 的 GitHub 链接。条目标记 `novel: true`，`count` 为章数，`pages` 为 0。维护者只保留清单摘要，不复制各章或译文。封面可选，站内保存封面仍需作者许可。

预告条目由脚本从 `comic.json` 的 `trailer` 提取。核对 `preview: true`、`ad` 以及 `film` 中的发布身份和可选的上映状态、日期、地区。不要复制影片外链、私密说明或剧情答案。片方改档或确认上映时，作者先更新作品仓库，再申请更新书城。维护者重新运行上面的命令，保留首次上架日期，核实后更新书目。书城读取审核过的摘要，读者打开影片简介时读取作者的清单。

在 `catalog/works.json` 的 `works` 数组加入核对过的书目。允许缓存时设置 `"coverPreview": "covers/my-book.webp"`，工具会同时写出 `my-book-small.webp`。可选的 `"lite": {"ref":"starpage-lite","path":"path/to/book"}` 指向同一作者仓库中的 `lite.json` 所在目录。根目录用空字符串。省流版需按[教程](compression.md)检查，作者替换同名原图时也要更新。`featured` 标记轮播作品，数组中第一部被推荐的漫画就是首页首推。可用 `edition` 说明特殊的卷、话或番外结构。

按[更新流程](updates.md)核对提醒偏好。在 `catalog/updates.json` 中只为明确选择接收的仓库登记 `issueOptIn`。最后一部作品下架时一并移除该仓库的订阅。

[星页邮差登记](postman.md#维护者如何登记)按作品单独核实。先查本人意愿，再用 `npm run postman -- --prepare 公开作品地址 --login 个人用户名` 核对编号。只把已确认的记录加入 `catalog/postman.json`，本作停用或下架时一并移除。

```sh
npm run updates
npm test
npm run build
```

核对 `dist/catalog.json` 和本地预览。只发布审核过的条目与获准的展示图。检查构建流程和网站上的书城、作品详情、首尾页及原仓库链接。更新时保留其他作者的条目。下架时移除对应条目和已获准撤下的展示文件，保持其他条目可正常访问。
