# 实现前调研

## 2026-12-20 · 设计参考推荐

| GitHub 项目 | 维护、许可和依赖 | 实现思路与已知限制 |
| --- | --- | --- |
| [Qdrant](https://github.com/qdrant/qdrant) | Apache-2.0，Rust 向量数据库，[发布记录](https://github.com/qdrant/qdrant/releases)持续更新 | 通过 [MMR](https://qdrant.tech/documentation/search/search-relevance/) 兼顾相关性和多样性。[#10567](https://github.com/qdrant/qdrant/pull/10567) 修复带 offset 的 MMR 翻页。这里在一次检索的有限候选中完成清单与替换，不跨页累加。 |
| [Weaviate](https://github.com/weaviate/weaviate) | Go，[许可](https://github.com/weaviate/weaviate/blob/main/LICENSE)规定 wl 目录外源码为 BSD-3-Clause，wl 目录需单独企业许可。[发布记录](https://github.com/weaviate/weaviate/releases)有近期维护 | [官方文档](https://docs.weaviate.io/weaviate/search/hybrid)说明先融合再挑选多样子集。候选窗口过小会限制结果，分页步长错误会重复或跳项。重排次序不能当作相似度。 |

核对了仓库、发布说明和官方文档，未运行上游或复现其故障。只借鉴从候选中逐项选择互补资料的思路。RainDesign 用已有可核对的命中字段、资料类别和画面场景挑选，保留完整的分组检索。未引入向量服务、模型、代码或新依赖。

## 2026-12-20 · 全库备份与迁移

| 项目与维护证据 | 思路与依赖 | 风险与取舍 |
| --- | --- | --- |
| [Karakeep](https://github.com/karakeep-app/karakeep) · AGPL-3.0 · [发布记录](https://github.com/karakeep-app/karakeep/releases) | Next.js、SQLite，独立搜索服务。[维护者在 #75 的说明](https://github.com/karakeep-app/karakeep/issues/75)区分用户导出、服务数据和可重建索引。 | 链接导出会缺少截图和其他状态。RainDesign 保留旧 JSON，另做显式列举资产的迁移包，排除收件箱和其他原始资料。 |
| [Immich](https://github.com/immich-app/immich) · AGPL-3.0 · [发布记录](https://github.com/immich-app/immich/releases) | NestJS、PostgreSQL 和媒体文件。[官方恢复指南](https://docs.immich.app/administration/backup-and-restore/)要求同时保护数据库和原图。 | 分开复制可导致文件与引用不同步。将图片与记录绑定在同一份清单中，校验摘要，清点缺失引用，恢复到新目录。 |
| [PocketBase](https://github.com/pocketbase/pocketbase) · MIT，仓库提示主站已迁移，仅作历史故障参考 | Go、SQLite，[本地备份](https://pocketbase.io/docs/going-to-production/)使用 ZIP。 | [#2519](https://github.com/pocketbase/pocketbase/issues/2519) 和 [#3089](https://github.com/pocketbase/pocketbase/issues/3089) 记录挂载目录和跨卷移动失败。在目标父目录内暂存，避免替换活动目录。 |

核对仓库、发布页、文档和问题讨论，未运行上游、复现其历史问题或复制代码。对照 SQLite [在线备份](https://www.sqlite.org/backup.html)和 [ATTACH 事务边界](https://www.sqlite.org/lang_attach.html)，单库快照不能覆盖独立 JPEG。用本机只读事务保持现有库的读锁，核对文件变化，恢复新库后回读。无需安装或引入第三方服务。

## 2026-12-20 · 设计任务工作台

| GitHub 项目 | 维护、许可和依赖 | 已知问题与取舍 |
| --- | --- | --- |
| [Plane](https://github.com/makeplane/plane) | AGPL-3.0，React、Django、PostgreSQL、Redis。[1.5.2 系列发布记录](https://github.com/makeplane/plane/releases)有近期维护及窄屏修复 | 视图能保存过滤条件。[问题 9508](https://github.com/makeplane/plane/issues/9508)报告后端支持的筛选字段在编辑页面不可见。这里把原检索词和严格匹配一并保留，后续搜索只追加引用，不重写原条件。 |
| [Joplin](https://github.com/laurent22/joplin) | [持续发布](https://github.com/laurent22/joplin/releases)，[根许可](https://github.com/laurent22/joplin/blob/dev/LICENSE) AGPL-3.0-or-later，子目录有例外。[桌面架构](https://joplinapp.org/help/dev/spec/architecture/)采用 Electron、React、Node.js 和本机 SQLite | [多处编辑冲突](https://joplinapp.org/help/apps/conflict/)需保留本地修改并人工核对。这里用版本号拒绝陈旧保存，在当前表单保留未提交文字。 |

本轮查看仓库说明、许可证、发布记录、问题报告和官方文档。未运行上游或复现上游问题。沿用现有 SQLite、检索校验与知识卡候选流程，不引入代码或依赖。

## 2026-12-20 · 设计任务检索

| GitHub 项目 | 维护、许可证与依赖 | 已知问题和借鉴 |
| --- | --- | --- |
| [Typesense](https://github.com/typesense/typesense) | 服务端 GPL-3.0，C++、Bazel、ICU 等 | [多集合检索](https://typesense.org/docs/31.0/api/federated-multi-search.html)可以分组返回，合并排序对字段有要求。[v30.2](https://github.com/typesense/typesense/releases/tag/v30.2) 修复了合并去重、并发写入时的高亮问题。这里保留四组结果和各自稳定编号，重名资源不合并，下载前重新读取。 |
| [Meilisearch](https://github.com/meilisearch/meilisearch) | [v1.60.2](https://github.com/meilisearch/meilisearch/releases/tag/v1.60.2)，Rust 独立服务，社区版 MIT 和 OpenLDAP 许可，企业特性另有许可 | [排序规则](https://www.meilisearch.com/docs/capabilities/full_text_search/relevancy/ranking_rules)优先考虑命中词数。[2026 年 11 月说明](https://www.meilisearch.com/blog/november-2026-updates)指出部分版本跨索引检索曾跳过排序规则。这里用可解释的直接命中、关联和缺失条件，单独测试严格模式。 |

查阅公开仓库、官方文档和发布说明，未运行上游或复现缺陷。复用本项目的词表、案例引用、有效原图校验、确认卡投影和参考包校验方式，不另建外部索引，不复制上游代码或安装依赖。

## 2026-12-20 · 设计知识卡

| 项目 | 维护与依赖 | 风险和借鉴 |
| --- | --- | --- |
| [Joplin](https://github.com/laurent22/joplin) | [3.8 系列发布记录](https://github.com/laurent22/joplin/releases)，桌面 Electron、移动端 React Native。[根许可](https://github.com/laurent22/joplin/blob/dev/LICENSE) 为 AGPL-3.0-or-later，子目录可能另有条款 | [冲突说明](https://joplinapp.org/help/apps/conflict/)讨论多处修改同一笔记或附件时的人工核对。发布记录也有外部编辑丢失修复。这里按卡片版本拒绝陈旧写入，保留当前表单供复制。 |
| [Memos](https://github.com/usememos/memos) | MIT，Go、React，可用 SQLite。[26.11.3 与 26.12.0-rc.1 记录](https://github.com/usememos/memos/releases) | 标签串联短笔记，检索单独开放接口。发布记录提到中文输入法回车提前提交的修复 #6675，以及开启语义检索后会向供应方发送笔记。这里不监听输入法回车提交、不接外部服务，单独提供已确认内容的投影。 |

只查项目说明、许可、发布记录与冲突文档，未复现上游问题或运行上游。BookStack 的 GitHub 页已指向 Codeberg，因此没有把它计为 GitHub 活跃样本。未引入上游代码、素材或依赖。

## 2026-12-20 · 设计案例库

查看 [Topinspo](https://topinspo.design/) 的分类入口和 [伊恩日刊](https://iandaily.xyz/) 的分组与视图选择，只参考信息组织。案例使用本机已有图片、原始顺序和项目名称。

| GitHub 项目 | 维护、许可证与依赖 | 已知问题和本次取舍 |
| --- | --- | --- |
| [Immich](https://github.com/immich-app/immich) | [发布记录](https://github.com/immich-app/immich/releases)，AGPL-3.0，SvelteKit、NestJS、Flutter | [失效封面报告](https://github.com/immich-app/immich/issues/10033) 与[相册仓库的缩略图维护逻辑](https://github.com/immich-app/immich/blob/main/server/src/repositories/album.repository.ts) 提示封面需校验归属。案例只从本条仍有效的引用中依次取图，不写回封面或改变顺序。 |
| [Karakeep](https://github.com/karakeep-app/karakeep) | [发布记录](https://github.com/karakeep-app/karakeep/releases)，AGPL-3.0，Next.js、React Native 和后端服务 | [0.34.0](https://github.com/karakeep-app/karakeep/discussions/3203) 提及分页漏项与重复的修复。聚合视图保留来源与编号，用稳定顺序处理同名和相同时间，筛选不改变原文。 |

仅做页面、发布说明、讨论和相关代码片段对照，未运行上游或复现缺陷。继续采用标准库和同源原生页面，无上游代码、素材或依赖引入。

## 2026-12-20 · 个人专题编排

本次复查两个仍有发布或修复记录的 AGPL-3.0 项目，阅读仓库、发布说明和问题讨论。没有运行上游、复现其问题或复制代码。

- [Karakeep](https://github.com/karakeep-app/karakeep) 的 Next.js / React Native 客户端将书签组织成列表。[0.34.0](https://github.com/karakeep-app/karakeep/discussions/3203) 记录了列表弹窗与预览互相干扰、翻页遗漏或重复的修复。这里让选图先暂存，确认才放入步骤，按图片键校验，预览和保存独立。
- [Immich](https://github.com/immich-app/immich) 使用 SvelteKit、NestJS、Flutter 等组织相册。[手工排序讨论](https://github.com/immich-app/immich/discussions/1689) 和 [移动端排序问题与修复](https://github.com/immich-app/immich/issues/28465) 提醒我们区分图片时间与讲解顺序。这里直接持久化步骤和引用的数组顺序，跨步骤复用时各自记录借鉴点。
- 本机单人使用，沿用 SQLite 事务、版本冲突保护与原生对话框。上下移动按钮同时适用于键盘和触屏，无新增依赖。

## 2026-12-20 · 设计专题与项目复用

复查 GitHub 许可、近期发布记录和相关讨论。依赖信息沿用本项目已有的依赖评估，未在上游运行或复现问题。没有下载、复制上游代码或引入新依赖。

| 参考 | 思路和依赖 | 已知问题及取舍 |
| --- | --- | --- |
| [Karakeep](https://github.com/karakeep-app/karakeep/releases) · [AGPL-3.0](https://github.com/karakeep-app/karakeep/blob/main/LICENSE) | Node、Next.js、数据库与任务服务。手动列表保存明确选择，智能列表根据查询动态生成 | [0.34.0 记录](https://github.com/karakeep-app/karakeep/discussions/3203)提到分页遗漏和重复的修复。专题用固定引用与步骤顺序，追加按图像标识检查已有项，避免动态搜索改变项目内容 |
| [Immich](https://github.com/immich-app/immich/releases) · [AGPL-3.0](https://github.com/immich-app/immich/blob/main/LICENSE) | Web、移动客户端、数据库和图片服务。用相册组织多张图片 | [讨论 1689](https://github.com/immich-app/immich/discussions/1689)提出按叙事顺序手工编排图片的需求。专题按任务步骤组织，用户可以在项目中另行排序，无需改变图库时间或已有项目顺序 |

本地专题由独立 JSON 维护，原创模拟界面只演示任务状态。引用图复用已核对的本机文件，按摘要读取。观察来自截图，借鉴点和待验问题属于编辑建议。项目写入和导出继续走已有灵感板接口。

## 2026-12-20 · 多方向视觉参考与截图核对

在原有依赖评估上复查两项目官方仓库、许可及相关问题。维护情况沿用本文件中 12 月的推送记录。问题是上游用户报告，本轮没有在上游重现，也没有安装或移植代码。

| 项目 | 机制与依赖 | 本机取舍 |
| --- | --- | --- |
| [Karakeep](https://github.com/karakeep-app/karakeep) · AGPL-3.0 | 列表、标签、自动提取与截图。Node、Next.js、后台任务及浏览器 | [#3086](https://github.com/karakeep-app/karakeep/issues/3086) 报告弹窗重排期间截图超时。保留隔离浏览器、文件待审与人工核对，不替用户同意弹窗，不因超时自动放开访问范围 |
| [Linkding](https://github.com/sissbruecker/linkding) · MIT | Django、标签、批量编辑与书签预览 | [#773](https://github.com/sissbruecker/linkding/issues/773) 提到预览图缺失或只显示通用标志。区分首页、固定公开演示与确切页面，缺图判断保留原地址，仅在展示层聚合 |

参考 [Topinspo](https://topinspo.design/) 的分类入口和 [伊恩日刊](https://iandaily.xyz/) 的多视图信息组织。公开演示依据 [shadcn/ui](https://ui.shadcn.com/examples/dashboard) 和 [Ant Design Mobile](https://mobile.ant.design/zh/components/form/) 的公开文档，具体来源见 `public_demos.json`。只在本机保留截图和自行撰写的图像观察，第三方页面及素材的公开传播权限未审查。

## 2026-12-20 · 按设计描述检索

核对下列 GitHub 仓库、维护记录、官方文档和问题讨论。未下载、运行或复制上游实现。

| 方案及维护依据 | 机制与依赖 | 问题及本机取舍 |
| --- | --- | --- |
| [PhotoPrism](https://github.com/photoprism/photoprism) · [AGPL-3.0](https://github.com/photoprism/photoprism/blob/develop/LICENSE) · [发布记录](https://github.com/photoprism/photoprism/releases) | [组合搜索](https://docs.photoprism.app/user-guide/search/)使用标签、字段和筛选条件。Go、数据库与 Web 前端 | [讨论 16779](https://github.com/photoprism/photoprism/discussions/16779)涉及排除和组合条件的表达。这里明确列出识别条件，排除项先执行，再排序，不把类比当作全部命中 |
| [Immich](https://github.com/immich-app/immich) · [AGPL-3.0](https://github.com/immich-app/immich/blob/main/LICENSE) · [发布记录](https://github.com/immich-app/immich/releases) | [智能检索](https://docs.immich.app/features/searching/)采用图文模型、机器学习服务和向量索引 | [问题 28418](https://github.com/immich-app/immich/issues/28418)记录特定多语言模型在英文检索时召回为空的用户报告，不据此推断所有版本。模型下载、重新索引和多语质量评估超出本轮范围 |

沿用 Python 标准库和原生前端，私有画廊与正式库先各自限制可见范围，再复用同一套检索规则。词表以现有设计风格、颜色、页面类型、场景、局部元素和对应中英文表达为主。没有加入向量库、图像识别、远程推理或用户行为追踪。

## 2026-12-20 · 项目灵感板

核对 GitHub 项目说明、许可与发布记录，另查相册排序问题。仅参考公开设计思路，未安装、运行或复制上游代码。

| 项目 | 机制与依赖 | 风险和取舍 |
| --- | --- | --- |
| [FormRef](https://github.com/nodemode-dev/formref) · Apache-2.0，按本次复核的仓库许可 | 本机画布整合图片、分组和笔记。Rust 核心、Tauri 桌面外壳及独立服务 | [发布记录](https://github.com/nodemode-dev/formref/releases)中 0.39.2 提到同名模板覆盖确认、中文导出字体与窄屏适配。用唯一项目名、稳定编号和版本校验，输出 UTF-8 JSON，避免字体和图像渲染依赖 |
| [Immich](https://github.com/immich-app/immich/releases) · [AGPL-3.0](https://github.com/immich-app/immich/blob/main/LICENSE) | 多端相册与资产关联，依赖服务端和数据库 | [问题 28465](https://github.com/immich-app/immich/issues/28465)记录移动端排序时图片看似消失，维护者已标为修复。项目内保存独立顺序，导出保留原序号，失效引用可见 |
| [BeeRef](https://github.com/rbreu/beeref) · GPL-3.0，补充桌面方案 | Python、PyQt6、SQLite，支持排列、笔记和内嵌图片 | [0.3.3 发布说明](https://github.com/rbreu/beeref/releases)记录图片导入和删除后磁盘占用问题。此处只作功能对照，不据该版本推断近期维护。项目内只保存引用，导出图片需另选 |

本机版本复用画廊的图片标识与采样方式，用现有 Python 标准库 SQLite、zipfile 和浏览器原生控件。选择固定列和可滚动对比区，排除无限画布、外部账号和自动传送。

## 2026-12-20 · 视觉画廊与多条件检索

先核对 GitHub 仓库、许可证、近期发布与问题讨论，参考其信息组织和交互方式。本次没有运行以下项目、引入它们的依赖或复制实现。问题讨论只作风险提示。

| 项目与维护依据 | 机制与依赖 | 已知问题与本项目取舍 |
| --- | --- | --- |
| [PhotoPrism](https://github.com/photoprism/photoprism) · [AGPL-3.0](https://github.com/photoprism/photoprism/blob/develop/LICENSE) · [2026 年发布记录](https://github.com/photoprism/photoprism/releases) | Go、Vue、数据库、图片索引。支持浏览、标签和检索，可选本地模型。参阅[项目开发计划中的颜色筛选](https://github.com/photoprism/photoprism/discussions/1678) | [标签讨论 809](https://github.com/photoprism/photoprism/discussions/809) 提到人工标签与自动标签的排序、来源识别问题。画廊将建议、确认、待标注分开，颜色采样独立于可人工校正的色系 |
| [Immich](https://github.com/immich-app/immich) · [AGPL-3.0](https://github.com/immich-app/immich/blob/main/LICENSE) · [2026 年发布记录](https://github.com/immich-app/immich/releases) | Web 和移动端、数据库与独立处理服务，支持标签、多条件搜索和图片详情。[官方 Compose 配置](https://github.com/immich-app/immich/blob/main/docker/docker-compose.yml) | [讨论 16779](https://github.com/immich-app/immich/discussions/16779) 涉及组合筛选和反向筛选的理解成本。本轮只提供各维度同时满足的条件、可见选中状态、空结果重置和筛选地址，不做隐藏反选 |

本机现有 SQLite 足以存储人工标注，浏览器 Canvas 能直接读取同源缩略图像素。按内容摘要绑定首页建议，按封面 ID 绑定自定义图片，避免同站不同页共用风格判断。采样只反映截图中的部分颜色，不推断视觉规范。

## 2026-12-20 · 批量视觉整理

核对了两个项目的 GitHub 仓库、许可和发布记录。两者均有近期维护，均为 AGPL-3.0。本次沿用本机已有工具，独立编写队列，未引入项目代码或依赖。

| 依据 | 机制与依赖 | 已知风险与取舍 |
| --- | --- | --- |
| [Karakeep 发布记录](https://github.com/karakeep-app/karakeep/releases)、本地浅克隆 27bf814（2026-12-14）的 `apps/workers/workers/crawlerWorker.ts`、[问题 3086](https://github.com/karakeep-app/karakeep/issues/3086) | Node worker、Playwright，限制并发、区分可重试的响应、处理限流和旧任务晚到 | 有用户报告弹窗导致布局变动、截图超时。本项目限制单页时间和并发，只允许手动重试，关闭后不再接受旧结果 |
| [Linkwarden 发布记录](https://github.com/linkwarden/linkwarden/releases)、[归档说明](https://github.com/linkwarden/docs/blob/main/docs/usage/preservation.md)、[worker 说明](https://github.com/linkwarden/linkwarden/blob/main/AGENTS.md)、[问题 586](https://github.com/linkwarden/linkwarden/issues/586) | Node、Chromium、数据库、独立后台队列，可按批处理，支持重新生成 | 用户反馈排队状态不清晰。官方说明重新归档会先删除原副本。本项目显示单条状态和总进度，生成候选时保留旧封面，通过审核和版本检查后才替换 |

本次核查限于上述源码片段、官方文档、仓库信息与问题报告，未运行两个上游项目，未独立复现其问题。未采用第三方截图服务、外部归档、自动联网或跨会话恢复队列。

核查日期：2026-12-19。通过 GitHub API 读取仓库、最新 release、默认分支 commit、依赖清单、相关源码和开放 issue；未安装或运行这些项目，也未复制其代码。issue 是用户报告，不代表本次已复现。

| 项目 | 维护和许可（当次快照） | 思路、依赖 | 本项目取舍 |
| --- | --- | --- | --- |
| [Linkding](https://github.com/sissbruecker/linkding) | MIT；默认分支 2026-12-06 提交；v1.47.0 | Django、REST API、标签、Netscape HTML；当前 pyproject 要求 Python ≥3.15，另需 uv/npm 构建 | 借鉴解析与持久化分离、结构化标签；不采用同 URL 自动更新、批内跳过或自动获取预览 |
| [Linkwarden](https://github.com/linkwarden/linkwarden) | AGPL-3.0；默认分支 2026-12-18 提交；v2.17.0 | React/Next、Prisma、worker、Playwright；嵌套集合、图文卡片、API | 借鉴集合层级与卡片摘要。完整栈较重，postinstall 还安装 Chromium，不符合本轮禁止安装要求；不引入 AGPL 源码 |
| [Shiori](https://github.com/go-shiori/shiori) | MIT；默认分支 2026-10-26 提交；v1.8.0 发布于 2025-09-26，发布节奏较慢 | Go 1.25.1、单二进制、SQLite、Netscape 导入、默认归档抓取 | 借鉴本机服务＋SQLite；目前没有确认已安装的二进制，不能下载；不自动抓取或归档 |

## 核查锚点

- Linkding commit：`33a9c58f57225a81d820ebd47bae653264fcbc59`。阅读 [importer.py](https://github.com/sissbruecker/linkding/blob/33a9c58f57225a81d820ebd47bae653264fcbc59/bookmarks/services/importer.py) 与 [pyproject.toml](https://github.com/sissbruecker/linkding/blob/33a9c58f57225a81d820ebd47bae653264fcbc59/pyproject.toml)。其导入器会更新已有 URL、跳过批内重复，并调度 favicon/preview；这些行为不符合本轮边界，不采用。
- Linkwarden commit：`9c83eff065611f237ea8f433106fdd312768d32e`。阅读 [客户端导入入口](https://github.com/linkwarden/linkwarden/blob/9c83eff065611f237ea8f433106fdd312768d32e/apps/web/lib/client/importBookmarks.ts) 与 web/package.json；没有宣称审计完整后端。
- Shiori commit：`aebb4021a56048eed4c8feb325399be5f46e5470`。阅读 README、go.mod 与 issue；未深入审计其解析器。
- [Linkding #69](https://github.com/sissbruecker/linkding/issues/69)：目录与标签的语义不能混为一谈。本项目原始目录独立保存，不自动转成标签。
- [Linkwarden #1939](https://github.com/linkwarden/linkwarden/issues/1939)：查重与保存规范化不一致可能导致漏查。本项目共用比较函数，原 URL 保留，候选永不自动合并。
- [Linkwarden #1842](https://github.com/linkwarden/linkwarden/issues/1842)：导入描述被截到 254 字符。本项目保存完整允许长度，超限明确报告，不静默截断。
- [Shiori #1129](https://github.com/go-shiori/shiori/issues/1129)：bookmarklet 导入争议。本项目明确只接收 HTTP(S)，危险协议显示为不可选并说明原因。

## v1.6 单页截图与分享范围（2026-12-20）

沿用已有许可和依赖调查，补查 GitHub 公开项目和问题，复看 Karakeep 本机浅克隆的 crawler。两者均为维护中的 AGPL-3.0 项目。只对照思路，没有移植上游代码或安装新组件。

- [Karakeep #3086](https://github.com/karakeep-app/karakeep/issues/3086) 报告同意弹窗重排使截图超时。该项目有 Node worker 和浏览器截图流程，可将截图失败与书签保存分开。这里用既有本地 Chrome 临时配置和进程管道，限制并发与时长，不自动操作弹窗，不为截图失败改写书签。
- [Linkwarden #1916](https://github.com/linkwarden/linkwarden/issues/1916) 希望调高低质量 JPEG 的分辨率和质量。该项目涉及扩展、后台 worker、图像处理。这里沿用 720 × 440，截取首屏，保存前可放弃，正文细字仍需打开原网页查看。两项问题只阅读报告，没有在上游复现。
- [MDN getDisplayMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia) 说明浏览器共享需要用户交互和授权。应用取流后检查 displaySurface，拒绝窗口、显示器或无法确认的来源。页面网址与共享内容仍需使用者自己核对。该能力在缺少权限或不支持共享的环境中不可用。

## v1.5 截图审核与分类冲突（2026-12-20）

沿用 v1.4 的源码对照，补查 GitHub 公开仓库、发布和问题。

- [Karakeep #3086](https://github.com/karakeep-app/karakeep/issues/3086) 记录了同意提示重排导致等待截图超时。项目是 AGPL-3.0，依赖 Node worker 和浏览器自动化。[发布记录](https://github.com/karakeep-app/karakeep/releases) 包括截图与分页修复。保留本地 Chrome、有界等待与独立图片存储，增加人工检查后启用。没有运行上游或操作验证按钮。
- [Linkding](https://github.com/sissbruecker/linkding) 的 MIT 方案使用 Django 与异步任务。[发布记录](https://github.com/sissbruecker/linkding/releases) 包含预览图、上传自定义预览、使失败截图任务停止重试的修复。这里沿用手动配图优先、静态清单、离线回退，失败后不在浏览时重试。图片管理与确认导入分开。
- 本地独立实现方向建议。对比宽泛关键词与具体短语、多义父目录与最近目录，按证据来源筛选。没有采用外部模型、同步收藏或引入第三方代码。上游已知问题依据 issue 或版本说明，未在其应用中复现。

## v1.4 公开首页、手动配图和分类（2026-12-20）

沿用已核查的两个活跃 AGPL-3.0 项目，补查本地源码和 GitHub 公开代码、问题。只借鉴交互与技术取舍，未移植实现或安装其依赖。

| 来源与核查范围 | 实现与已知问题 | 本地取舍 |
| --- | --- | --- |
| [Karakeep](https://github.com/karakeep-app/karakeep) 本地浅克隆 27bf814 的 apps/workers/workers/crawler/localCrawler.ts，阅读 captureScreenshot 及相邻调用 | Node worker 与浏览器自动化，将 JPEG 作为独立资产，可选择整页。[#3086](https://github.com/karakeep-app/karakeep/issues/3086) 报告同意弹窗重排与截图超时。[#2566](https://github.com/karakeep-app/karakeep/discussions/2566) 涉及手动替换。 | 仅取公开首屏，单站限时，使用临时浏览器配置，不操作登录、验证或同意按钮。人工看图后撤下不完整的结果。 |
| [Linkwarden](https://github.com/linkwarden/linkwarden) 的 apps/extension/src/@/lib/screenshot.ts、apps/worker/lib/archiveHandler.ts 搜索片段和 [#1916](https://github.com/linkwarden/linkwarden/issues/1916) | 扩展含首屏回退，后台可按标签决定归档类型。依赖扩展权限、Node worker 和图片处理库。用户反馈高压缩导致细节模糊。 | 公开首页 1440 × 880 缩至 720 × 440，JPEG 质量 85。手动选图走浏览器原生画布。分类建议与是否收录、是否联网彼此独立。 |

参考 Chrome DevTools [Page.captureScreenshot](https://chromedevtools.github.io/devtools-protocol/tot/Page/#method-captureScreenshot) 与 [Fetch.enable](https://chromedevtools.github.io/devtools-protocol/tot/Fetch/#method-enable)。本地工具通过进程管道与临时 Chrome 通信，无调试监听端口。固定公开清单，默认不联网。请求过滤用于减少无关加载，不能代替受控网络隔离，未将其开放为任意网址抓取接口。上游 issue 为用户报告，未在上游项目复现。

## v1.3 本机浏览器适配与页面观察（2026-12-20）

| 核查对象 | 实际阅读与取舍 |
| --- | --- |
| [Buku](https://github.com/jarun/buku) | GPL-3.0，未归档，当次 API 显示 2026-12-12 有推送。核对 requirements.txt 和 [buku.py 的 Firefox 查询片段](https://github.com/jarun/buku/blob/6cd3e57ac6dc538d7df635af85660d081bce4b70/buku.py)，涉及按父目录与关联键读取书签和标签。依赖包括 Beautiful Soup、html5lib、urllib3 和 cryptography。本地保留每次收藏及目录，不在读取阶段去重。 |
| [browser-history](https://github.com/browser-history/browser-history/blob/master/browser_history/browsers.py) | Apache-2.0，当次查到 2025-12-28 推送，活跃度低于本轮主要参考。只参考 Firefox 书签与网址关联的只读查询思路。RainDesign 使用标准库 sqlite3，未引入通用历史读取器，也不查询访问事件。 |
| [Linkding](https://github.com/sissbruecker/linkding) 与 [Karakeep](https://github.com/karakeep-app/karakeep) | 前者 MIT，Django 与 REST，后者 AGPL-3.0，Node、Web 和后台任务栈。沿用本地已核对的导入分层和来源映射，详见下方记录和 [克隆源码评估](KARAKEEP-REUSE.md)。同网址自动跳过或自动更新会消除多浏览器的来源差异，本版只在显示层分组。 |

GitHub 项目报告 [Buku #930](https://github.com/jarun/buku/issues/930) 涉及失败导入使标签污染其他记录，[#921](https://github.com/jarun/buku/issues/921) 涉及多行标题的往返丢失。只核对了问题标题，未在上游复现。这里按条建模、异常统计、原始目录独立保存，测试覆盖事务中断和恢复。GitHub REST 补查时返回 403 rate limit exceeded，随后通过 GitHub 搜索连接器核对代码片段与问题编号。没有安装、运行或移植这些项目的代码。

重新查看 Topinspo 与伊恩日刊的桌面和窄屏页面。取前者的横向分类和大卡片节奏，结合后者的来源、紧凑摘要和独立白色内容区。新版用苔绿、浅灰、衬线标题和离线生成的 SVG 图案。图案按域名选择构图和配色，不代表实际网页外观。没有请求第三方缩略图或复用原站素材。

## 初版视觉参考和独立设计

实际浏览了 [Topinspo](https://topinspo.design/) 和 [伊恩日刊](https://iandaily.xyz/) 首页，读取页面结构并查看截图。借鉴类别导航、图文卡片、来源摘要、列表切换；不复制布局细节、文章、图像、品牌或源码，不采集它们的内容。日报组织方式仅作为未来设计参考。

RainDesign 使用浅灰白工作台、紫色索引标记和原创几何封面。颜色：纸白 `#fafafa`、墨黑 `#24232c`、灰 `#74717e`、边界 `#e7e5eb`、紫 `#6650c9`、浅紫 `#f0ecfa`。系统中文无衬线与 Avenir Next 为界面字体，不下载字体；标题 32px、正文 14px、辅助 12px。左侧导航承载分类和来源，主区搜索筛选＋三列资源卡，详情右侧抽屉；移动端导航折叠、卡片单列。卡片封面是原创 CSS 示意图，明确不是目标网站截图。

## 决策

现有 Python 3.9.6＋标准库 SQLite/HTMLParser/HTTPServer 足以满足本轮本机核心，不安装第三方依赖。成熟产品提供功能语义参考；本轮独立编写小范围适配层，不移植成熟产品的全部复杂度。正式上线必须另选生产服务器、认证和权限方案，不能将本机开发服务直接暴露。

## v1.1 备份与导入复核（2026-12-20）

动手前再次读取三个仓库的 GitHub 元数据、目录树及开放问题。Linkding：MIT、最近 push 2026-12-14；Linkwarden：AGPL-3.0、2026-12-18；Shiori：MIT、2026-10-26；均未归档。依赖取舍沿用上文已读清单，没有安装或运行三者。此轮深入读取 Linkding 备份文档；其他项目只查相关问题与既有说明，没有宣称审计全部源码。

| 来源 | 当次观察 | RainDesign 决策 |
| --- | --- | --- |
| [Linkding backups 文档](https://github.com/sissbruecker/linkding/blob/master/docs/src/content/docs/backups.md) | 明确不建议直接复制正在使用的 SQLite 文件；区分完整备份和仅导出书签，后者可能缺少重要状态 | 本项目无抓取资产/账号表；用同一数据库事务读取资源和回执，生成完整逻辑备份。AI 检索 JSON 与完整备份在 UI/格式上区分 |
| [Linkding #1556](https://github.com/sissbruecker/linkding/issues/1556) | 开放报告称 full backup 未包含 WAL/SHM 等状态；本轮未复现该产品问题 | 不照搬文件复制流程；先保存一致事务快照，恢复前保留回退副本。测试写入中途失败和重启 |
| [Linkwarden #1890](https://github.com/linkwarden/linkwarden/issues/1890) | 建议导出文件名包含应用名和时间，避免多个 backup.json 难辨认 | 备份文件使用 RainDesign＋时间＋唯一 ID，排他创建、不覆盖，显示资源数量和类型 |
| [Linkwarden #435](https://github.com/linkwarden/linkwarden/issues/435) | 提议第三方自动备份 | 本轮不接外部存储、不创建凭证；明确同机副本不抵御整盘损坏 |
| [Shiori #702](https://github.com/go-shiori/shiori/issues/702) | 讨论迁移错误时先备份再处理，包含自动下载迁移器提议 | 借鉴保护当前状态，不采用自动下载或自动迁移。已有 v1 库重新打开不重写数据页 |
| [Python 3.9 sqlite3 官方文档](https://docs.python.org/3.9/library/sqlite3.html#sqlite3.Connection.backup) | 核查在线备份 API 可用性，理解一致性备份不是直接复制活跃文件 | 本轮选择结构化事务快照＋校验 JSON，以便先做差异预览并拒绝任意 SQLite/SQL 输入；未引入外部备份依赖 |

Shiori 猜测路径 `docs/Backup.md` 返回 404，因此不把它当成已读指南。上述 issue 都是当次开放报告，不等于本轮独立复现；仅将相关风险纳入本项目测试。

导入方面继续采用标准 Netscape 语义，但不沿用自动更新/跳过。重复引用截取只用于摘要，提供全部库内候选分页与文件内同组筛选；源 URL 和目录始终保留。所有实现为本轮独立编写，没有复制第三方代码、依赖包或媒体。
