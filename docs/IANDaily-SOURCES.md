# 伊恩日刊的数据从哪里来

核对时间为 2026 年 12 月 20 日。只分析公开收录的元数据与作者公开说明，未向 RainDesign 导入文章、摘要、图片或用户资料。

## 可以确认的三层信息

1. **原文出处**。从[当期页面](https://iandaily.xyz/d/2026-12-20)可以直接访问设计媒体、品牌站、产品官网和 GitHub 项目。公开接口返回的 `source` 和 `url` 可以用于统计最终展示的出处。媒体报道和项目方官网需要分开看。
2. **发现与筛选**。伊恩在 [X 原帖](https://x.com/ianneo_ai/status/2121862512413225006)介绍先自选可信来源，按站点用 API 或让 AI 获取内容，再设定时间、质量等筛选条件，决定每条的呈现形式并制作日刊。此次 X 直连不可读，依据为[帖子镜像](https://zamantika.com/tl/ianneo_ai/status/2121862512413225006)及[另一份公开转录](https://www.xitter.cf/ianneo_ai)。这是作者对做法的描述，不能据此确认生产环境具体任务、模型或每篇的人工审核比例。
3. **对外提供内容**。[官方 MCP 说明](https://iandaily.xyz/mcp)列出最新一期、按日回看、归档检索和概况四种查询。它提供已经编排好的结果。没有看到完整上游订阅表、各条发现页面、排序权重、缩略图生产方法或再分发许可。

## 两个统计窗口

**逐期核对**。用 `get_issue_by_date` 读取 2026-12-14 至 2026-12-20 七期并核对返回日期，避免缺期回退重复计入。每天 30 条，210 条 URL 均不同，按 `source` 精确分组得到 144 个域名，其中 131 个仅出现一次，占条目数的 62.4%。设计标签共 116 条，来自 72 个域名，其中 63 个域名只出现一次。同时标有设计和 AI 的仅 2 条。标签可重叠。

**跨月复核**。用 `search_archive` 检索 2026-11-21 至 2026-12-20，去重库返回 1,118 条，带设计标签的 485 条。取七天高频的五个域名分别分页查询，每页至多 30 条，再用 `source` 精确匹配。以下为这五个域名的复核结果，未对整月所有域名排名。出现天数按归档记录的不同日期计算。

| 原文域名 | 7 天条数 | 30 天条数 | 30 天出现天数 | 30 天带设计标签 | 出处示例 |
| --- | ---: | ---: | ---: | ---: | --- |
| github.com | 15 | 92 | 28 | 7 | [Pieria 仓库](https://github.com/pieria-art/Pieria) · [12 月 20 日归档](https://iandaily.xyz/d/2026-12-20) |
| dezeen.com | 14 | 67 | 30 | 66 | [Newkid 办公空间](https://www.dezeen.com/2026/12/19/newkid-office-toronto-sara-reid-alan-delaney/) · [12 月 20 日归档](https://iandaily.xyz/d/2026-12-20) |
| wallpaper.com | 14 | 50 | 26 | 48 | [长岛住宅](https://www.wallpaper.com/architecture/residential/long-island-retreat-isay-weinfeld-usa) · [12 月 20 日归档](https://iandaily.xyz/d/2026-12-20) |
| fontsinuse.com | 10 | 26 | 20 | 26 | [Eclipse 海报](https://fontsinuse.com/uses/81860/eclipse-2026) · [12 月 20 日归档](https://iandaily.xyz/d/2026-12-20) |
| mindsparklemag.com | 5 | 16 | 13 | 16 | [Hagros 品牌设计](https://mindsparklemag.com/designs/hagros-sells-polish-wool-with-fleece-close-ups-and-a-blocky-little-sheep) · [12 月 18 日归档](https://iandaily.xyz/d/2026-12-18) |

- 域名筛选使用子串。GitHub 初筛 98 条，剔除 5 条博客子域和 1 条 Gist 后主域为 92 条。
- 四家设计媒体共覆盖 156 条设计收录，约占 32.2%。高频出现支持把它们列入长期观察名单，无法据此证明日刊直接订阅了某个 RSS。
- 210 条中有 199 条返回本站域名的封面地址，设计条目中为 114 / 116。封面地址只能说明图片由该站提供，无法据此确定是截图、原站分享图、人工编辑还是生成图片。
- RainDesign 的 `editorial.py` 内置 Codrops、Nielsen Norman Group、Smashing Magazine、CSS-Tricks、web.dev 五个手动检查源。七天内对应原链域名均未出现，30 天检索仅 CSS-Tricks 命中一次。这衡量的是展示内容重合度，不能据此否定这些来源在教学中的价值。

## RainDesign 应如何取舍

| 目标 | 建议观察的来源 | 人工选稿时要回答的问题 |
| --- | --- | --- |
| 字体与品牌灵感 | Fonts In Use、Mindsparkle Mag | 哪个字重、版式或图形关系能转成具体设计练习？ |
| 跨领域视觉参考 | Dezeen、Wallpaper* | 空间、材质和尺度能否启发当前业务？没有具体关联就跳过。 |
| 产品体验与交互 | 产品官网、产品更新页、创作者演示 | 能否验证真实状态变化？能否构造同类站内原型？ |
| AI 设计实践与复用 | GitHub 项目原仓、实际 SKILL.md、原有五个教学源 | 有没有可核对的安装说明、输入输出、适用边界与许可？ |

例如观察字体案例时，先标注字重和层次，再用「纸艺课报名页」测试把课程名加长一倍后，日期、余位和报名按钮是否还在首屏。用站内模板修改，保留改前改后两版。不要复制原海报或把站内示意当作原作截图。

若后续扩充来源，优先验证原站允许的获取方式。分别记录发现渠道、最终原链、推荐理由、关联练习、封面出处和可用范围。用能进入练习的条目比例、原链有效率、重复率衡量选源质量。Product Hunt、Hacker News、社交平台等只能作为待验证的发现渠道，本次没有证据确认伊恩日刊具体使用了其中哪一个。
