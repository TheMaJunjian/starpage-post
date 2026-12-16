# 通过星页邮局支持创作者

漫画的 `comic.json` 和小说的 [`novel.json`](novel.md) 都支持相同的顶层 `support` 字段。小说读者可从详情、目录和最后一章进入作者主页。

[填写赞助主页](https://themajunjian.github.io/starpage-post/?view=guide#support) · [检查发布目录](https://themajunjian.github.io/starpage-post/?view=check&release=1) · [清单字段](format.md#支持作者)

## 现在可以做什么

星页邮局提供作品整理、检查、本地预览、选页打包和在线阅读。创作者或获授权的助手把选定内容发布到独立公开仓库，再分享阅读链接。星页邮局本身不替作者推送文件，不托管钱包，也不代收、抽成或分配打赏。未提供主页的漫画完全不显示支持入口。

1. 作者先在自己适用的平台建立赞助主页，确认能够收款和提现。选择平台时请考虑所在地区、收款方式、作品类型及平台规则。
2. 打开[发布指南](https://themajunjian.github.io/starpage-post/?view=guide#support)，填写一个或两个公开主页。可复制生成的 `support` 字段，或将含有地址的提示词交给创作会话中的 AI。也可以在本地阅读的「阅读设置 → 导出发布包」中填写。
3. 在独立的成稿目录检查并试读。新建发布包默认不带原支持地址。请逐项核对页面是否属于正确的创作者，再公开清单和图片。不要把私有库或其历史一并公开。
4. 读者在作品详情、章节目录或全书读完后展开「支持作者」，会看见提供链接的来源和实际网址。确认后自行前往外部平台。所有页面都能免费阅读，赞助完全自愿。
5. 作者在对应平台核对明细、结算和退款。删除清单里的 `support` 并更新公开版本即可撤下当前入口。旧版清单、缓存或外部平台上的订阅可能仍然存在。

## 钱到哪里

| 方式 | 收款和对账 |
| --- | --- |
| [爱发电](https://guide.afdian.com/faq/faq-for-creators) | 读者在爱发电赞助，创作者查看爱发电余额及提现记录。官方 FAQ 列出的创作者份额为 94%。按这个比例，10 元赞助对应 9.40 元创作者份额，星页邮局得 0 元 |
| [Ko-fi](https://help.ko-fi.com/hc/en-us/articles/115003980093-How-do-I-get-paid) | 读者在 Ko-fi 赞助，作者通过自己绑定的 PayPal 或 Stripe 收款。费用随功能、账户及支付渠道变化，见 [Ko-fi 费用说明](https://help.ko-fi.com/hc/en-us/articles/360002506494-Does-Ko-fi-take-a-fee) |

费率举例核对于 2026 年 12 月 15 日，以实际平台条款、地区、账户和结算单为准。两个入口是读者可选的两条渠道，每笔赞助只去读者选择的主页。星页邮局不会按编剧、绘师或译者自动拆分一笔款项。多人协作请在发布前明确收款主体和结算约定。

## 如何避免误付

- 星页邮局可以打开第三方仓库。仓库管理员能修改清单，署名和赞助链接均由发布者提供。检查器只看地址格式，不能证明作品版权、收款人身份、页面是否存在或能否到账。读者应从作者可信的公开账号交叉核对。发现不一致时请勿付款。
- 不在图片、清单或提示词里附上支付密钥、银行资料、付款订单或个人收款码。仅使用支持的公开主页。星页邮局不加载支付 SDK，不记录赞助点击或金额。读者前往外部网站后适用该平台的条款和隐私政策。
- 请如实说明 AI 如何参与创作，确保对作品及翻译拥有相应权利。特别留意 [Ko-fi 对 AI 创作的说明](https://help.ko-fi.com/hc/en-us/articles/19789627403293-Ko-fi-s-stance-on-AI)。

## 广告和平台分成的可选方案

**当前版本没有广告，也没有广告收益承诺。** [GitHub Pages 附加条款](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features#pages)允许赞助按钮及众筹链接，同时限制以交易为主要目的的站点和在线商业服务。若要运营商业平台，建议使用独立的商业托管和结算服务，并重新核对相关条款。

- 对于开放任意仓库的阅读器，先保持本地预览、未审作品和漫画正文无广告。若测试广告，可在独立服务上邀请自愿加入的创作者，按提交版本审核作品和版权授权。仅在有实际作品介绍或编辑内容的审核页试投。不得把广告贴在翻页或下载按钮附近。[Google 用户生成内容政策](https://support.google.com/adsense/answer/1355699?hl=zh-Hans)及[广告与交互的间距要求](https://support.google.com/publisherpolicies/answer/11035030?hl=zh-Hans)
- [AdSense for Platforms 透明模式](https://developers.google.com/adsense/platforms/transparent/overview)可由 Google 按平台与创作者约定的比例分别付款。该计划[当前采用邀请制](https://developers.google.com/adsense/platforms/register-interest)，创作者还要过[账号及站点审批](https://developers.google.com/adsense/platforms/transparent/approvals)。不能假定星页邮局已经具备资格。
- 作为讨论示例，若某作品经广告平台最终确认的可分配收入为 100 元，双方事前约定作者 80%、平台 20%，则作者 80 元、平台 20 元。这个比例不适用于打赏，也不是已启用的费率。用可核对的结算报表归属作品，明确冲正和异议处理，不按本地翻页数发钱。
