# Karakeep 源码复用评估

核查日期：2026-12-20。结论来自官方仓库的定点源码阅读和 GitHub 元数据，不是安装或运行验收。

## 结论

**可以复用，但不适合不加改造地替换当前 RainDesign。**

Karakeep 是值得考虑的长期书签平台：有嵌套列表、多格式导入、持久化任务、全文/语义检索、账号、浏览器扩展、REST API 和 MCP。它不是当前零依赖核心的轻量插件。对本项目而言，最大的冲突不是界面，而是数据语义：它默认按 URL 自动去重，而 RainDesign 要保留每次收藏的来源、原目录，并由人核对重复项。

建议现在保留 RainDesign 为主库，借鉴成熟的任务与查询设计；未来获准增加依赖后，先用合成数据验证 Karakeep 是否适合作为可选的内容抓取/索引服务。不要把当前数据直接迁入，也不要把独立源码克隆误当成已经接通的后端。

## 克隆和维护快照

- 官方仓库：<https://github.com/karakeep-app/karakeep>。
- 本机源码：`research/karakeep`。
- main 提交：`27bf814dad41e572550b4d0deb9aaaab37f6d0d6`，2026-12-14 08:17:09 UTC。
- 提交标题：`fix(workers): render PDF screenshots with pdftoppm and check crawled file types (#3555)`。
- GitHub API 当次返回未归档、最近 push 为 2026-12-14；最新 release 为 [v0.36.0](https://github.com/karakeep-app/karakeep/releases/tag/v0.36.0)，发布时间 2026-12-06。这是近期仍在维护的证据，不是长期维护保证。
- 本次评估对象是上述 main 提交，不是 release 标签；不能假定全部观察也适用于 v0.36.0。
- 浅克隆，不拉子模块，跳过 LFS smudge，克隆时禁用 Git hooks。没有安装依赖、执行上游脚本、创建账号或凭证。
- 克隆结束及调研结束时 `git status --short` 均为空；`git fsck --no-reflogs` 通过。
- RainDesign 根目录不是 Git 仓库；本轮仅新增此报告、追加 `.gitignore` 的 `research/karakeep/`，未修改应用代码或正式数据库。

## 按实际需求比较

| 需求 | 当前源码中的行为 | 对 RainDesign 的意义 |
| --- | --- | --- |
| 导入前预览并由人选择 | Web 文件选定后解析，直接调用上传；随后创建列表/会话、分批 staging 并自动 finalize | staging 是后台暂存，不是人工预览确认；需要另外实现选择和提交门禁 |
| 嵌套目录 | Netscape 解析得到路径数组；导入器按层级创建列表，列表有 parentId | 层级建模可借鉴，但活动列表不等于不可变原目录 |
| 重复候选人工核对 | 解析阶段已合并同 URL 条目；后台又复用同用户已有 URL 的记录 | 与“不自动合并”直接冲突，不能只在界面补一个确认框 |
| 来源可追溯 | bookmark.source 是 api/web/extension/import 等固定渠道；导入统一标记 import | 不足以表达“Chrome 工作配置/Firefox 私人配置/原文件/原目录/每次收藏” |
| 大批量与恢复任务 | 每批 50 条 staging；持久化状态、暂停/恢复、队列公平调度 | 适合借鉴长任务设计；不是整批全成全败的导入事务 |
| 易检索 | 布尔查询、标签/列表/来源/日期等限定符；全文搜索插件和语义搜索路径 | 能力明显丰富，但要额外服务；不是直接用现有 SQLite 就可获得的能力 |
| AI 只读 | REST/OpenAPI/MCP 已有；API key 支持资源级 read/readwrite scope | 可作为未来接口参考，但 MCP 默认还包含写入和删除工具 |
| 安全恢复 | 后台备份是列表与链接/文本的 JSON ZIP；导入该 JSON 走普通导入链路 | 不等价于完整实例快照，也没有本项目要求的差异预览＋恢复前回退副本闭环 |

### 1. 导入不是人工审核工作流

证据：
- [Web 文件选择入口](../research/karakeep/apps/web/components/settings/ImportExport.tsx#L215)：`onFileSelect` 解析后直接调用 `runUploadBookmarkFile`，没有逐条预览选择。
- [上传 hook](../research/karakeep/apps/web/lib/hooks/useBookmarkImport.ts#L62)：先检查配额，再调用导入器，成功提示后台自动开始。
- [导入器](../research/karakeep/packages/shared/import-export/importer.ts#L93)：先创建根列表/会话，再创建目录；末尾按 50 条暂存并 finalize。
- [服务端批大小限制](../research/karakeep/packages/trpc/routers/importSessions.ts#L105)：每次 staging 最多 50 条。
- [批次调度](../research/karakeep/apps/workers/workers/importBatchSelection.ts#L1)：这里的 selection 指 worker 挑选下一批任务，不是用户选择条目。

大文件方面，已读入口使用 `file.text()` 和同步解析，HTML 使用 Cheerio 建完整树；没有看到对应 RainDesign 的文件字节数/总条数/目录深度预检。服务端每批 50 条不能避免客户端整文件读取的内存压力。目录名、笔记、文本在导入器中存在 substring 截断；HTML 解析未提取 DD 描述。不能据此断言所有入口都无保护，但不能当作已满足本项目的异常/大文件要求。

嵌套目录可参考 [Netscape parser](../research/karakeep/packages/shared/import-export/parsers.ts#L53) 的路径表示及 [列表模型](../research/karakeep/packages/db/schema.ts#L578)。HTML 路径来自实际书签条目，不保证保留空文件夹；它还要求文件以特定 Netscape doctype 开头。需要用各浏览器合成导出变体单独验证，而不是直接宣称兼容全部浏览器。

### 2. 自动去重发生在两个层次

1. [解析器 deduplicateBookmarks](../research/karakeep/packages/shared/import-export/parsers.ts#L614) 按原 URL 字符串建 Map，同 URL 合并标签/路径/外部列表 ID，保留较早日期及首个标题，若有 notes 则拼接；`parseImportFile` 统一调用它。
2. [createBookmark](../research/karakeep/packages/trpc/routers/bookmarks.ts#L131) 查找同用户、相同 URL；`source=import` 走已有记录返回分支，不创建独立收藏。
3. [import worker](../research/karakeep/apps/workers/workers/importWorker.ts#L428) 对已有记录也追加标签、挂入本次列表，并把结果标为 `skipped_duplicate`。这不是“无副作用跳过”。

数据库 URL 列目前是普通索引，不是全局唯一约束；自动去重主要来自业务逻辑。只移除某个数据库约束或改 UI 无法解决上述行为。普通手动/API 再保存还可能更新已有条目的标题、笔记和排序时间，与 import 的豁免分支不同。

人工核对若要落地，必须在任何去重/写入之前保留逐条导入记录，返回候选和原因，并允许“另存为独立收藏”。更长期可以分开建模“网址内容实体”和“收藏发生记录”，但当前不修改 RainDesign 模型或数据。

### 3. 目录和来源不等于永久溯源

[schema](../research/karakeep/packages/db/schema.ts#L276) 的 source 是固定渠道枚举；[staging schema](../research/karakeep/packages/db/schema.ts#L1080) 保存 listIds 和 sourceAddedAt，没有本项目同等的原文件、浏览器配置来源、原始路径快照契约。

而且 [worker](../research/karakeep/apps/workers/workers/importWorker.ts#L113) 将完成超过 30 天的会话归档，[repo](../research/karakeep/packages/trpc/models/importSessions.repo.ts#L101) 汇总统计后删除 staging 明细和 session-bookmark 关联。因此不能把这些临时表直接视为永久 provenance。需要另设不会随任务清理而删除的溯源数据。

### 4. 检索和 AI 接口是最值得借鉴的部分

- [查询语法文档](../research/karakeep/docs/help/search-query-language.md#L1)：支持 AND/OR、括号、标签、列表、标题、URL、来源、日期等限定符。可为 RainDesign 将来的高级检索设计参考。
- [搜索路由](../research/karakeep/packages/trpc/routers/bookmarks.ts#L1049)：全文检索未配置 provider 时抛出 `Search functionality is not configured`；已读路径没有 SQLite 全文回退。普通列表浏览/数据库筛选不应与全文搜索混为一谈。
- 当前插件有 Meilisearch 和 Turbopuffer；后者是外部服务方向，不符合本轮纯本机边界，不接入。语义搜索还要求 embedding 和 vector store 配置，不是开一个 UI 开关即可。
- [API scopes](../research/karakeep/packages/shared/types/apiKeys.ts#L30) 和 [服务端授权](../research/karakeep/packages/trpc/index.ts#L190) 已区分查询 read 与 mutation readwrite。这是实际的后端限制，不只是 MCP 描述提示。
- [API key 创建逻辑](../research/karakeep/packages/trpc/routers/apiKeys.ts#L48) 在省略 scopes 时默认为 fullaccess；未来若接 AI，需显式最小只读权限，如 bookmarks:read、lists:read、tags:read，并逐端点测试。
- [MCP 文档](../research/karakeep/docs/docs/05-integrations/03-mcp.md#L1) 包括新增、修改、删除；不能把整套 MCP 直接叫作只读接口。还应只暴露需要的读取工具，并验证写操作被后端拒绝。本轮未创建 token、未接 MCP。

### 5. 备份导出不等于完整恢复

[backupWorker](../research/karakeep/apps/workers/workers/backupWorker.ts#L325) 分批读取列表和书签，生成 JSON 后压 ZIP，并有定时调度与保留期清理。分批/流式写法值得借鉴，但不是数据库、资产、账号及设置的完整实例快照。

[导出 schema 与转换函数](../research/karakeep/packages/shared/import-export/exporters.ts#L18) 只涵盖特定字段：链接/文本、标题、标签、列表、时间、笔记、归档等；asset 类型被排除，未保存完整 bookmark ID、收藏星标、全部抓取资产/全部元数据。当前 JSON 导入重新创建/复用记录和列表，不是原位精确恢复。Netscape 导出也不是目录/状态完整备份。

[backups router](../research/karakeep/packages/trpc/routers/backups.ts#L16) 提供列表、获取、删除和触发备份。所读路由及普通 JSON 导入链路没有本项目要求的“恢复前校验＋差异预览＋明确确认＋自动回退副本＋整库事务恢复”。因此不要替换 RainDesign 已有的完整逻辑备份流程。

## 不用 Docker 能否运行

**架构上可以走源码手动运行，但本轮没有安装或验证它在这台 Mac 上启动。**

| 组件 | 来源/要求 | 本次状态 |
| --- | --- | --- |
| Node.js | [官方](https://nodejs.org/)，仓库 .nvmrc 指定 26 | 本机 node --version 为 v26.10.0 |
| pnpm | [官方](https://pnpm.io/)，根 package.json 固定 pnpm@11.28.9 | PATH 存在可执行入口；为避免自动下载/切换版本，没有运行它核验版本 |
| Web/worker/npm 包 | 官方源码＋[npm registry](https://registry.npmjs.org/)，受 pnpm-lock.yaml 约束；Next/React、tRPC、Drizzle、better-sqlite3、Cheerio 等 | clone 没有 node_modules；未下载、安装、构建或跑测试 |
| Meilisearch | [官方仓库](https://github.com/meilisearch/meilisearch)，本机全文搜索的候选服务 | PATH 未找到；不代表机器其他位置绝对没有安装 |
| Chromium/抓取工具 | 浏览器自动化及可选 PDF/归档/视频工具；需按功能确认平台兼容与许可 | 未复用真实浏览器配置，未下载或启动抓取组件 |
| AI/语义搜索 | 可选模型服务与向量索引 | 未接通、未创建任何凭证 |

[手动开发文档](../research/karakeep/docs/docs/08-development/01-setup.md#L31) 需要安装工作区依赖、迁移独立数据库并分别运行 web/workers。[Debian/Ubuntu 脚本](../research/karakeep/docs/docs/02-installation/06-debuntu.md#L1) 是 Linux/systemd 安装路线，不应在此 Mac 上运行；`start-dev.sh` 还会启动 Docker 和按需安装依赖，本轮没有执行。

隐私方面，创建链接会排入抓取队列；仅不填 OpenAI 配置并不能关闭网站抓取。[worker 开关](../research/karakeep/apps/workers/index.ts#L37) 可分别控制 crawler、lowPriorityCrawler、inference 等，但不能据此保证禁用后导入流程完整结束：[导入完成判断](../research/karakeep/apps/workers/workers/importWorker.ts#L549) 还依赖抓取/标注终态。未来需实测禁用组合及状态处理。还需限制监听到 loopback、审查外部更新检查/联网任务；不能直接套用上游启动命令就称为本机私有安全配置。

## 已知问题与证据边界

首次 GitHub API 搜索得到以下开放 issue 的标题/链接：
- [#2736 Automatic de-duplication when importing not working](https://github.com/karakeep-app/karakeep/issues/2736)。
- [#864 Deduplication doesn't take into account the trailing slash](https://github.com/karakeep-app/karakeep/issues/864)。
- [#75 Feature: Import / Export for backup purposes](https://github.com/karakeep-app/karakeep/issues/75)。

后续请求正文时 API 返回 `HTTP Error 403: rate limit exceeded`。因此本轮只把它们作为风险线索：没有阅读评论全文、没有复现，也不宣称这些问题在当前 main 仍可触发。没有为绕过限流创建 token。具体自动去重/导出限制的结论以本机源码为依据。

阅读了部分上游测试：parser 的嵌套/去重用例、importer 的目录与 staging 用例，以及 backup 生命周期用例片段。注意 `merges notes from duplicate bookmarks` 用例自己注明当前 HTML parser 不提取 DD，不能仅凭测试名称声称支持。测试文件存在或写了断言也不等于本轮执行通过。

## 许可证与方案选择

许可证是 [AGPL-3.0](../research/karakeep/LICENSE#L1)。允许按条件使用、修改和分发，并非禁止商用；但复制/派生代码不能当作无条件闭源素材。[第 13 条](../research/karakeep/LICENSE#L540) 对修改版本通过网络向用户提供交互有相应源码提供要求；分发还涉及其他条款。未来发布前应做具体许可审查。

独立服务通过公开 API 通信通常比嵌入源码更容易划清边界，但“用了 API”并不是自动免责结论；还需看实际组合方式与所用 SDK 的许可。parser 文件顶部还有外部 gist 来源说明，本轮没有核实该片段的独立许可，也没有复制其实现。依赖和素材须分别查许可。

| 路线 | 判断 |
| --- | --- |
| 直接整体替换 | 不推荐当前执行。功能面广，但与人工重复审核、不可变来源、恢复语义及禁止安装的约束不符 |
| fork 后深度改造 | 技术上可行。需改导入器/模型/worker/恢复/权限与隐私默认，并持续合并上游；要接受 AGPL 义务和较高维护成本 |
| RainDesign UI ＋ Karakeep 唯一后端 | 仅换 UI 不够：自动去重和字段缺失在后端。若做，必须先设计独立收藏记录及溯源映射 |
| RainDesign 主库 ＋ 可选 Karakeep 内容/索引服务 | 推荐未来验证的集成路线。主库保留独立收藏记录；经人工批准才将指定内容交给后端，索引作为可重建投影，不做双向自动合并 |
| 仅借鉴协议与流程 | 当前推荐。继续独立实现小范围需求，不搬 AGPL 代码；优先考虑查询语法、持久化任务状态和最小只读权限 |

未来接入验证门槛：先批准所需依赖及来源 → 固定上游版本、独立测试库和 loopback 配置 → 合成 HTML 同 URL 不同目录/不同浏览器来源验证 → 检查无自动合并及来源无损 → 禁用联网抓取后的任务终态验证 → AI 读成功/写拒绝验证 → 中途失败、重启及完整恢复演练。所有步骤都不能直接使用真实收藏或旧 .env。

## 本轮已验证与未验证

已验证：官方源码独立克隆、commit/origin、Git 对象完整性、工作树干净；本机 Node/Python 版本及命令路径；上述关键源码链路。未改应用、未访问真实收藏/知识库/旧 .env、未启动服务或连接 X、未部署。共享背景只读取本地有效 global 资料，未与远端版本核对。

未验证：Karakeep 依赖安装、构建、测试通过、macOS 启动、UI/原生文件选择器、移动端、真实 API 权限拒绝、离线工作、性能和恢复演练。RainDesign 本轮没有功能改动，也没有重跑前一轮测试；既有测试结果仍以原验收文档及其日期为准。
