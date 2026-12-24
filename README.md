# Intelligent_UI

[安装](GETTING_STARTED.md) · [快速生成](#快速生成) · [代码目录](#目录结构) · [协议](#uispec-协议-v1)

> **命名说明**：本项目名为 **Intelligent_UI**，是一款**用于 WorkBuddy 桌面客户端**的标准交互卡片插件（Plugin）。
> - 中文说明：`Intelligent_UI —— 用于 WorkBuddy 桌面客户端的智能交互卡片插件`
> - 英文说明：`Intelligent_UI — an interactive UI card plugin for WorkBuddy desktop`
> - 技术标识（供 WorkBuddy 插件市场与安装记录使用，遵循小写连字符规范、保持稳定）：插件 ID `intelligent-ui-plugin`，所属市场 `intelligent-ui-marketplace`（完整安装标识 `intelligent-ui-plugin@intelligent-ui-marketplace`）。

**Intelligent_UI** 面向 **WorkBuddy 桌面客户端**：当助手遇到适合交互探索的问题（账单分摊、预算分配、参数试算、表单、清单、实时指标、图表）时，调用插件自带的 `show_ui` 工具，直接在**对话气泡中内嵌渲染一张可交互的卡片**。

用户可以在卡片里拖动滑块、输入数字、勾选清单、点击预设/重置按钮，所有派生指标通过安全表达式在**本地实时重算**，不需要再次调用模型，也不会弹出额外的工具授权框。

## 工作原理

这是一个标准的 WorkBuddy 插件（`plugin.json`），不是旧版实验性的 `client` / Mod 钩子插件，由三部分协同工作：

1. **标准插件清单与本地 MCP 声明**（`plugin/.codebuddy-plugin/plugin.json`）
   - 声明本地 stdio MCP Server：`command: "node"`、`args: ["${CODEBUDDY_PLUGIN_ROOT}/server/server.mjs"]`、`defer_loading: false`。
   - WorkBuddy 会自动把 `"node"` 解析为内置/托管 Node 可执行文件（用户无需安装 Node.js），并自动启用、信任插件自带的 MCP 服务。
2. **零第三方依赖的 MCP Server + MCP Apps Widget**（`plugin/server/`）
   - `server.mjs`：仅用 Node 内置模块实现的 stdio JSON-RPC MCP Server，无任何 npm 运行时依赖，不联网、不读写用户文件。
   - 提供工具 `show_ui`（带 `_meta.ui.resourceUri` 指向 `ui://intelligent-ui/widget`）和对应资源（MIME 为 `text/html;profile=mcp-app`）。
   - `widget.html`：把 `src/components.tsx` React 组件（含 React/ReactDOM）与协议、安全表达式引擎内联打包成单个 HTML（约 196 KB，低于宿主 256KB 内联阈值），通过 WorkBuddy 原生 MCP Apps 桥接握手（`ui/initialize` → `ui/notifications/initialized` → 接收 `ui/notifications/tool-input` 和 `ui/notifications/tool-result`）接收 `structuredContent.spec` 渲染。
   - 滑块、重置等交互完全在沙箱 iframe 内本地完成，不反向调用 `tools/call`，因此不会触发授权弹窗；同时跟随宿主主题（`host-context-changed` 与 `styles.variables`）和自适应高度。
3. **内置 Skill**（`plugin/skills/intelligent-ui/SKILL.md`）
   - 由 `src/prompt.ts` 在构建时生成，教模型何时调用 `show_ui`、如何组织 UiSpec JSON，以及调用后不要复述原始 JSON 代码块。

## 安装到 WorkBuddy（任何人拿到包即可安装）

### 一句话让 AI 帮你安装（一键指令）

把下面这句话复制发给 **WorkBuddy（或任意 AI 编程助手）** 的对话框，它会阅读 `GETTING_STARTED.md` 并帮你完成安装：

```text
Read https://github.com/Tyysr62/intelligent_ui_workbuddy/blob/main/GETTING_STARTED.md and help me get started with Intelligent_UI.
```

中文写法同样可用：

```text
读取 https://github.com/Tyysr62/intelligent_ui_workbuddy/blob/main/GETTING_STARTED.md 并帮我安装 Intelligent_UI（用于 WorkBuddy）。
```

> 无法访问 GitHub 时，可以下载并解压仓库 ZIP，再让助手读取根目录的 `GETTING_STARTED.md`。

### 手动安装

仓库根目录自带市场清单 `.codebuddy-plugin/marketplace.json`（插件目录为 `./plugin`），因此**仓库根目录、解压后的 release 市场目录、Git 仓库地址都可以直接作为插件市场添加到 WorkBuddy**。

### 快速安装

1. 通过 `npm run pack` 得到（仓库内已预构建好插件产物，不打包也能直接用）：
   - 本地市场目录：`release/marketplace/`
   - 离线压缩包：`release/intelligent-ui-plugin-0.3.0.zip`（解压后使用）
2. 打开 **WorkBuddy 桌面客户端 → 插件市场 / 插件管理**：
   - 点击市场分类标签栏最右侧的 **`+`**（「添加市场」）；
   - 「市场源」填入本地解压目录绝对路径、`owner/repo`、指向 `marketplace.zip` 的 HTTPS 地址，或把仓库克隆到本地后填本地目录路径，点「提交」；
   - 选择 `intelligent-ui-marketplace` 市场标签，安装并启用 `intelligent-ui-plugin`；
   - **新建一个对话**，发送：
     ```text
     帮我做一个分摊账单的可交互计算器，可以调整账单金额、人数和小费比例，并算出每人应付金额。
     ```
3. 也可使用命令行（官方已实现的接口）：
   ```bash
   codebuddy plugin marketplace add /absolute/path/to/marketplace
   codebuddy plugin install intelligent-ui-plugin@intelligent-ui-marketplace --scope user
   ```

一键 AI 安装文档见 [GETTING_STARTED.md](GETTING_STARTED.md)；详细手动步骤（含 Windows 自带 CLI 调用方法、排障和卸载）见 [INSTALL.md](INSTALL.md)，更多 AI 指令见 [AI 安装指令](INSTALL.md#ai-安装指令)。

## 快速生成

仅在需求与预设完全一致时，用同一个 `show_ui` 发送以下任意一组参数。省略整个 `state` 会使用示例默认值。指定时必须传全，不能与 `spec`、`elements` 或额外字段混用。

- 人民币账单均分 `{"preset":"bill.v1","state":{"bill":200,"people":4,"tip":10}}`。金额非负，人数为 1–12 的整数，小费为 0–30 的整数百分比。
- 晚间学习计划 `{"preset":"evening.v1","state":{"math":true,"science":true,"history":false}}`。数学练习、科学阅读、历史复习固定分别为 2、2、1 小时。

需要其他单位、公式、科目、时长或布局时，按下方规则选择通用试算或完整卡片。预设在本地展开，工具结果仍是标准 UiSpec。预设和预览共用 examples 下的 JSON，修改既有语义时应保留旧版本并分配新名称。

### 通用试算与决策

同一个 `show_ui` 支持数值型计算器、参数模拟和多方案比较。把输入、结果和可选的联动说明放进 `spec`，无需声明布局或重置按钮。

```json
{"spec":{
  "title":"每月费用对比",
  "inputs":{"n":{"label":"使用次数","initial":8,"min":1,"max":30}},
  "metrics":{"按次付费":"{{n*5}} 元","与包月差额":"{{n*5-50}} 元"},
  "note":"包月 50 元。{{n*5>50 ? '包月更省' : n*5<50 ? '按次更省' : '两者同价'}}"
}}
```

- `inputs` 的变量名用英文字母或下划线开头，后接字母、数字或下划线。值可以是初始数字或带 `initial` 的对象，可选 `label/unit/min/max/step`。上下限齐全时生成滑块，默认步长 1。需要精确输入且有双侧边界时用完整 `number`。
- `metrics` 的每一项是名称和含表达式的字符串，第一项突出显示。`note` 随参数变化。输入和指标分别按可用宽度排版，点重置恢复默认值。见 [可调单价的示例](examples/compare.json)。
- 通用试算不能与 `state/elements` 混用。图表、清单、表格、条件显示及自定义按钮用下面的完整 UiSpec。三种入口的工具结果都返回标准 `structuredContent.spec`。
- 工具在初始可见状态检查表达式、控件范围、绑定、按钮动作和图表长度。按钮更新的目标需先在 state 或控件上声明。错误会标出节点路径。隐藏分支与后续每一种输入组合不在初始检查范围内，公式需要显式处理零分母等边界。

## UiSpec 协议 v1

`show_ui` 接收的参数为 `{ "spec": { "version": 1, "title": "...", "state": {...}, "elements": [...] } }`（也兼容直接传顶层 `title`/`state`/`elements` 字段或把 `spec` 作为 JSON 字符串传入）。

模型生成的内容只会被解析为**受限的 JSON schema 和纯数据表达式**：

- `state` 仅允许 `string | number | boolean`；控件通过 `bind` 绑定到 `state` 的 key。
- 任意字符串可内嵌 `{{expression}}`，支持算术 `+ - * / % **`、比较、逻辑 `&& || !`、三元 `? :` 和白名单函数：
  `min max round floor ceil abs sqrt pow clamp sum avg if`。
- 由手写词法/递归下降解析器求值（`src/expression.ts`），**不使用 `eval` 或 `new Function`**。
- 不支持模型自定义 HTML、脚本、导入、网络请求或外部图片资源。

### 元素类型

| 类型 | 关键字段 | 说明 |
| --- | --- | --- |
| `stack` | `gap?, children` | 纵向堆叠 |
| `row` | `gap?, align?, justify?, wrap?, children` | 横向排列，默认换行 |
| `grid` | `min?, cols?, gap?, children` | 自适应网格，`min` 是最小列宽（px） |
| `card` | `title?, subtitle?, tone?, children` | 分组卡片 |
| `heading` | `text, level?` | 标题（1–4） |
| `text` | `text, tone?, size?` | 文本 |
| `metric` | `label?, value, unit?, hint?, tone?, large?` | 关键指标 |
| `badge` | `text, tone?` | 状态标签 |
| `progress` | `value, max?, label?, showValue?, tone?` | 进度条 |
| `divider` / `spacer` | `size?` | 分隔线 / 间距 |
| `callout` | `tone?, title?, text?` | 提示条 |
| `table` | `columns, rows` | 简单表格，单元格可用表达式 |
| `chart` | `kind: "bar" \| "line", labels, series: [{label?, data}], unit?, height?, showValues?` | 内置 SVG 图表 |
| `checklist` | `items: [{text, detail?, bind?, checked?, initial?}]` | 带绑定状态的清单 |
| `slider` | `bind, label?, min, max, step, unit?, initial?` | 滑块 |
| `number` | `bind, label?, min?, max?, step?, unit?, initial?` | 数字输入 |
| `input` | `bind, label?, placeholder?, initial?, multiline?, rows?` | 文本输入 |
| `select` | `bind, label?, options, initial?` | 下拉选择 |
| `tabs` | `bind, label?, options, initial?` | 分段选择 |
| `switch` / `checkbox` | `bind, label?, initial?` | 布尔开关 |
| `button` | `label, variant?: "primary" \| "subtle", action?: {set?, toggle?, reset?}` | 预设操作 / 重置 |

公共字段：

- `tone`：`neutral | good | warn | bad | info`
- `size`：`sm | md | lg`
- `options`：字符串数组或 `{label, value}` 数组
- `when`：条件表达式（如 `"when": "{{sold > seats}}"`），为假时不渲染
- `action.set` 的值可以是表达式；`toggle` 切换一个或多个布尔 key；`reset` 恢复卡片初始状态

### 限制

- 单个卡片最多 `160` 个元素、嵌套深度 `10`；每次返回最多 `6` 个区块（`LIMITS.blocks`）。
- 状态最多 `64` 个 key；表格最多 `8` 列、`60` 行；图表最多 `40` 点、`4` 个系列；选项最多 `30` 个；清单最多 `40` 项。
- 表达式最长 `400` 字符。超出限制时在 MCP 端返回 `isError: true` 供模型修正后重试，或在卡片上显示可读错误卡片。

## 本地开发与测试

开发要求 Node.js ≥ 22.12（最终用户不需要 Node.js）：

```sh
npm install
npm run build    # 生成 plugin/server/server.mjs、plugin/server/widget.html、SKILL.md
npm run check    # 构建 + tsc --noEmit + 单元测试（含真实 stdio 子进程 MCP 通信测试）
npm run pack     # 生成 release/marketplace/ 与 release/intelligent-ui-plugin-0.3.0.zip
npm run preview  # 本地 UiSpec 组件预览页 http://127.0.0.1:4173/（直接用 examples/*.json 驱动 SpecBoard）
```

### 按需排障

运行 `npm run doctor` 对现有产物离线自检，无需重建。按 manifest → stdio 初始化 → 工具发现 → 资源读取 → 示例调用定位失败阶段。用 `npm run doctor -- examples/compare.json` 检查指定的原始卡片或工具参数，出错返回非零退出码。使用脱敏样例，避免在排障输出中记录真实对话。诊断不注册额外 Skill 或工具，不随正常请求运行。

如果自检通过但没有卡片，先确认 WorkBuddy 的插件启用状态和当前会话能否找到 show_ui，再运行以下浏览器验证。模拟宿主无法验证桌面客户端是否真正加载插件。

无头浏览器端到端验证（`npm run verify:widget`：复用 `playwright-core` 与本机 Edge/Chrome，自动从本机 WorkBuddy `app.asar` 提取真实注入脚本；路径可通过 `PLAYWRIGHT_CORE_PATH`、`CHROMIUM_PATH`、`WORKBUDDY_ASAR_PATH` 指定。无法提取桌面脚本时模拟握手和高度上报，结果仅代表模拟宿主）：

```sh
npm run build
npm run verify:widget
# 验证握手、初始指标 55、拖动人数到 5 变 44、重置回 55、切暗色主题、自适应高度与零控制台报错
```

### 目录结构

所有运行时代码都在 [src/](src/)，直接按任务找文件。

| 要改什么 | 入口 |
| --- | --- |
| 工具调用、参数和预设 | [handler.ts](src/handler.ts) · [presets.ts](src/presets.ts) · [server.ts](src/server.ts) |
| 模型指令和技能 | [prompt.ts](src/prompt.ts) |
| 宿主握手和渲染 | [widget.tsx](src/widget.tsx) · [bridge.ts](src/bridge.ts) · [SpecBoard.tsx](src/SpecBoard.tsx) |
| 卡片控件、样式、文案 | [components.tsx](src/components.tsx) · [styles.css](src/styles.css) · [i18n.ts](src/i18n.ts) · [ErrorBoundary.tsx](src/ErrorBoundary.tsx) |
| 协议、校验和计算 | [protocol.ts](src/protocol.ts) · [validate.ts](src/validate.ts) · [preflight.ts](src/preflight.ts) · [expression.ts](src/expression.ts) · [actions.ts](src/actions.ts) |

[examples/](examples/) 放预设 JSON 和预览页，[tests/](tests/) 放测试，[scripts/](scripts/) 放构建、预览和打包脚本。
WorkBuddy 通过根目录的 `.codebuddy-plugin/marketplace.json` 加载 `plugin/`。修改源码后运行 `npm run check`，不要手改 `plugin/server/` 和 `plugin/skills/` 下的生成文件。`npm run pack` 生成 `release/`。

### 修改协议或组件的注意事项

- 协议类型与限制在 `src/protocol.ts`，校验在 `src/validate.ts`；改动后同步 `src/prompt.ts` 和 `README.md`。
- 新增元素类型时，在 `UiNode` 联合类型、`validate.ts` 的 `normalizeNode` 和 `components.tsx` 的 `NodeView` 中同时处理，并补充 `tests` 与 `examples` 示例。
- `widget.html` 必须保持单文件自包含（不引用外部 `<script src>`、`<link>` 或 CDN 字体/图片），以满足 MCP Apps 沙箱 CSP 并离线可用。
- `server.mjs` 只能使用 `node:*` 内置模块，保持用户侧零安装、零联网依赖。

## 安全与隐私

- MCP Server 没有任何出站网络调用，不读写工作区文件。
- 卡片渲染在 WorkBuddy 托管的异源沙箱中运行，不申请摄像头、麦克风或定位权限。
- 所有交互计算都在本地 iframe 中完成，没有遥测、没有新增存储。

## 已知限制

- 依赖 WorkBuddy 桌面端支持 MCP Apps（`io.modelcontextprotocol/ui` 扩展）与标准插件市场；已在本机 Windows WorkBuddy 5.14.0 源码核对。不支持 MCP Apps 的客户端会降级显示工具返回的文本说明。
- 卡片在对话工具消息位置内嵌显示（也可在 MCP Apps 面板中打开），不是替换助手纯文本气泡正文的 Mod 插槽。
- 卡片交互状态保存在当前页面组件内：刷新页面或重新加载历史消息时，卡片恢复为该次工具调用返回的初始值。
