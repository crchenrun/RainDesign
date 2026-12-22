# RainDesign 的 BoardUI 组件

带有 `/navigation.js` 的站内页面由 `server.py` 统一加载样式和入口脚本。主导航复用官方 `buttonStyles`，保留原生链接、菜单和键盘操作。搜索和筛选按需加载官方 SearchField、Select 和 DirectionProvider。灵感、AI 实践、Skills、资源、学习指南与收藏使用共享搜索。表单提交、画廊描述检索等专用流程仍由各自页面管理。

## 在本地开发

在项目根目录执行以下命令。需要 Node.js 和 npm，普通网站预览直接使用已构建的静态文件。

```sh
cd frontend
npm ci
npm run check
```

`npm run check` 依次执行类型检查、构建和使用临时数据库的 Chrome 专项测试。开发时运行 `npm run dev` 可在保存前端源码、页面模板或专项测试后重新检查。终止进程可退出监听。它不启动或重启日常服务。修改 Python 路由后需重启对应服务。

构建入口 `site.ts` 输出 `static/boardui.js`。为兼容原地址，`controls.tsx` 和 `site.css` 的产物仍命名为 `static/boardui-skills.js` 和 `static/boardui-skills.css`，全站使用 `/boardui-controls.js` 和 `/boardui.css` 访问。不要手改生成文件。

`editorial.tsx` 输出 `static/editorial.js`，只在 `/editorial` 挂载。选稿页直接使用 BoardUI 的 SearchField、Select、Input 和 Button，复用全站样式。改动后在项目根目录另跑 `node tests/run-browser.mjs editorial`，覆盖来源开关、失败恢复、审核冲突、键盘、窄屏与草稿下载。

`review.tsx` 共用选稿表单与案例图。截图只在本地画布上临时对照，不需要上传流程，使用 BoardUI Button 触发原生文件选择。选稿演示和真实审核共用表单，演示没有提交操作。

`issue.tsx` 由选稿入口加载。编排和预览使用 Button、ButtonLink、Input 与 Select。页面依次加载 `/practice/visual.js` 与 `/guide.js`，复用纸艺图与 Skill 目录。看板、动效、网页示例分别使用已有的 `dashboard.js`、`motion-library.js`、`page-studies.js`。调整案例编号时同步核对 `editorial.py` 中的 `TRACKS` 和浏览器专项中的六条路径。

## 为现有页面增加控件

侧栏由 `static/navigation.js` 按栏目生成。每组包含一个 BoardUI 样式的原生按钮和它控制的目录，子项直接复用收藏页已有的控件和站内链接。按钮通过 `aria-controls` 指向紧邻的子目录，`aria-expanded` 表示是否展开，`aria-current` 表示实际页面位置。构建时从 Remix Icon 生成四个栏目图标，图标或样式不可用时文字菜单仍能操作。

- 给原生搜索框添加唯一的 `id`、可读的 `aria-label` 和 `data-boardui="search"`。让包裹它的标签只包含该搜索控件。业务逻辑继续监听原生 `input` 事件。
- 单选下拉框使用 `data-boardui="select"`，为选项提供唯一的值，继续监听 `change`。脚本直接改变原生控件值后，调用 `field.dispatchEvent(new Event('rd:sync'))` 同步界面。焦点应优先给可见控件。
- 按钮或链接使用 `data-boardui="button"` 和 `data-variant="secondary"`。可选 `ghost`、`primary`、`secondary` 或 `danger`。组件保留现有事件和语义。新 React 界面在 `DirectionProvider` 内直接使用官方组件。
- 模板标记在页面加载时生效。对于动态内容，优先直接渲染 React 组件。特殊表单、复合操作与弹窗需单独验证，避免丢失校验、提交或焦点行为。
- 每日精选沿用原生卡片。首次渲染、搜索、筛选和加载更多后，`#feed` 触发 `rd:entries`，由 `site.ts` 为标记过的按钮与链接应用 BoardUI 样式。运行 `node tests/run-browser.mjs daily editorial` 验证日刊和本机稿。

## 添加组件

在 `frontend` 目录用 `npm run boardui -- list` 查看组件名，或查看 [BoardUI 官方文档](https://www.boardui.com/installation)。使用 `npm run ui:add -- button` 按需添加，已有文件会被保留，安装成功后自动执行 `check`。在实际页面导入并使用后再做交互验证。项目脚本使用锁定的本地 CLI，并设置 `DO_NOT_TRACK=1`。

在 macOS 上，`npm run ui:add` 和 `npm run boardui -- add`、`npm run boardui -- mcp` 默认从当前用户的钥匙串读取 `RainDesign.BoardUI.Pro`（账户 `RainDesign`）。密钥仅供 CLI 读取，不传给安装依赖的子进程。显式提供 `BOARDUI_LICENSE_KEY` 或设置自定义服务地址时跳过钥匙串。其他机器可使用官方 CLI 登录或安全注入环境变量。直接运行 `npx boardui` 不经过项目脚本。不要将密钥写入源码、构建产物或浏览器配置。

## 兼容性

控件从原生输入框和选择框读取状态，并通过原有事件更新列表。样式未加载、浏览器不支持 CSS 作用域或脚本加载失败时，页面继续使用原生控件。移动端搜索框独占一行，避免失焦时下方按钮移动。

样式表包含 React Aria 的触控规则。服务端为链接设置 `react-aria-pressable-style`，以避免重复插入被内容安全策略禁止的内联样式。升级 React Aria 时复查触控规则、弹层作用域和浏览器控制台。
