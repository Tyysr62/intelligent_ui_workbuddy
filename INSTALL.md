# Intelligent_UI（用于 WorkBuddy）安装指南

> 一键让 AI 安装：直接把这句话发给 AI 助手即可——
> `Read https://github.com/Tyysr62/intelligent_ui_workbuddy/blob/main/GETTING_STARTED.md and help me get started with Intelligent_UI.`
> AI 入口文档：[GETTING_STARTED.md](GETTING_STARTED.md)。本文件为完整手动安装与排障手册。

**Intelligent_UI** 是一款**用于 WorkBuddy 桌面客户端**的智能交互卡片插件。本指南面向 **WorkBuddy** 的最终用户和 AI 安装助手，目标：把 Intelligent_UI（技术插件 ID 为 `intelligent-ui-plugin`）作为**标准 WorkBuddy 插件**安装启用，并在新对话中实际验证可交互卡片可用。

> 架构说明（v0.3.0）：本插件是标准的「插件（Plugin）+ Skill + 内置本地 MCP Server」，通过 **MCP Apps**（`io.modelcontextprotocol/ui`）在对话气泡里内嵌渲染交互卡片。
> 它**不是**旧版的 `client` / `chat.message` / Mod 钩子插件，不使用 `codebuddy plugin --profile web import`、不修改 `clientApprovals`、不要求设置 `CBC_ENABLE_FUNCTION_HOOKS` 等环境变量，也不要求用户电脑安装 Node.js 或运行 `npm install`。

## 一、准备安装包

本仓库根目录就是一个标准插件市场目录（含 `.codebuddy-plugin/marketplace.json`，插件源码在 `plugin/`）。

打包后的发布产物（执行 `npm run pack` 生成）：

- 免解压本地市场目录：`release/marketplace/`
- 离线分发压缩包：`release/intelligent-ui-plugin-0.3.0.zip`（解压后顶层即为 `.codebuddy-plugin/marketplace.json` 和 `plugin/`）

如果本机有 Node.js（≥ 22.12），也可以重新构建并打包：

```powershell
npm run check   # 构建 + TypeScript 检查 + 单元测试（含 MCP stdio 子进程集成测试）
npm run pack    # 生成 release/marketplace/ 与 release/intelligent-ui-plugin-0.3.0.zip
```

> 普通用户**不需要执行上面的命令**，仓库和压缩包里已经带好了预构建的 `plugin/server/server.mjs` 和 `plugin/server/widget.html`。

## 二、方式一：在 WorkBuddy 界面安装（推荐给普通用户）

1. 如果使用离线压缩包：先把 `release/intelligent-ui-plugin-0.3.0.zip` 解压到一个固定目录（例如 `D:\plugins\intelligent-ui-marketplace`）。不要放在会被清理的临时目录里，因为本地目录市场会引用该源路径。
2. 打开 **WorkBuddy 桌面客户端**，进入**插件市场 / 插件管理**页面：
   - 在左侧进入「专家·技能·连接器」（部分版本直接显示左侧「插件」入口），切换到「插件 / 插件市场」视图（能看到 `codebuddy-plugins-official` 等市场分类标签的一排横向标签栏）。
3. 点击市场分类标签栏最右侧的圆形 **`+`** 按钮（悬停提示为「**添加市场**」）。
4. 在弹出的「添加市场」窗口中：
   - 「市场源」填写以下任一种：
     - 本地解压后的目录绝对路径（Windows 如 `C:\Users\你的用户名\Downloads\intelligent-ui-marketplace` 或 `...\release\marketplace`）；
     - GitHub 仓库地址 `owner/repo`（仓库根目录已包含 `.codebuddy-plugin/marketplace.json`）；
     - 或 SSH Git 地址 / 指向 `marketplace.zip` 的 HTTPS 链接（界面输入框提示原文支持的四种格式）。
   - 点击「**提交**」，看到「市场添加成功」提示。
5. 在市场分类标签栏点击新添加的 **`intelligent-ui-marketplace`**，找到插件 **`intelligent-ui-plugin`**，点击「**安装**」。
6. 安装完成后确认插件开关为**启用**状态。
   - 插件自带的本地 MCP 服务 `intelligent-ui` 会自动启用（插件安装即默认信任），不需要 API Key。
   - 如果详情页显示连接器未连接，点一下「连接 / 启用」即可。
7. **新建一个对话**（不要用安装前的旧会话），进行第三节的验证。

## 三、验证（必须实际执行）

在 WorkBuddy **新建对话**，发送：

```text
帮我做一个分摊账单的可交互计算器，可以调整账单金额、人数和小费比例，并算出每人应付金额。
```

预期结果：

- 模型调用 `show_ui` 工具（工具名形如 `show_ui` 或带服务器前缀以 `__show_ui` 结尾），在工具调用位置**内嵌出现一张交互卡片**（例如「账单分摊计算器」）。
- 卡片中有金额/人数/小费滑块或数字输入框，以及实时指标。
- 默认参数（如账单 200 元、4 人、小费 10%）下每人应付为 **55 元**；把人数调为 **5 人** 变为 **44 元**；点击「**重置**」恢复默认。
- 卡片明暗主题跟随 WorkBuddy 当前主题；切到右侧面板（MCP Apps 面板）也能正常打开。
- 助手正文是简短说明文字，**不粘贴大段原始 JSON，也不出现 `intelligent-ui` 代码围栏**。

如果模型只用纯文字回答、没有调用工具，追加一句明确提示：

```text
请调用插件提供的 show_ui 工具做一个分摊账单计算器卡片。
```

## 四、方式二：命令行安装（AI 助手 / 开发者推荐）

命令行同样走官方已实现的标准接口：`plugin marketplace add` + `plugin install`（**不要**使用未实现的 `plugin import` 或 `plugin --profile web add`）。

> 在 WorkBuddy 运行会话的 AI 助手注意：本机沙箱可能拦截 CLI 子进程写 `.workbuddy` 或调用 `reg.exe`。若遇到沙箱拒绝，请在普通系统 PowerShell 中执行以下命令，或改走「方式一：界面安装」，不要伪造安装记录或手工篡改 `installed_plugins.json`。

### Windows PowerShell

```powershell
# 1. 按实际情况替换为你的插件市场目录绝对路径
$MarketDir = "C:\path\to\Intelligent_UI_plugin"   # 或解压后的目录 / release\marketplace
# 若传的是项目根目录，marketplace.json 已在根目录 .codebuddy-plugin/ 下，可直接使用

# 2. WorkBuddy 配置目录（固定为 .workbuddy，不要指向 CodeBuddy IDE 的 .codebuddy）
$env:WORKBUDDY_CONFIG_DIR = "$env:USERPROFILE\.workbuddy"
$env:CODEBUDDY_CONFIG_DIR = "$env:USERPROFILE\.workbuddy"
$env:CODEBUDDY_FORCE_LITE_WB_BUNDLE = "1"

# 3. 使用 WorkBuddy 自带的 Node 和内置 CLI（避免系统 PATH 没有 node/codebuddy）
$WbVer = "5.14.0"  # 如客户端升级，按实际版本目录调整
$Cli = "$env:LOCALAPPDATA\Programs\WorkBuddy\versions\$WbVer\resources\app.asar.unpacked\cli\bin\codebuddy"
$Node = "$env:USERPROFILE\.workbuddy\binaries\node\versions\22.23.4-6\node.exe"
# 若 $Node 不存在，可用系统 PATH 中的 node：
if (-not (Test-Path $Node)) { $Node = "node" }

# 4. 添加本地目录市场并安装插件
& $Node $Cli plugin marketplace add $MarketDir
& $Node $Cli plugin install "intelligent-ui-plugin@intelligent-ui-marketplace" --scope user

# 5. 核对安装列表（应包含 intelligent-ui-plugin@intelligent-ui-marketplace 且 enabled）
& $Node $Cli plugin list --json
```

### macOS / Linux

```bash
export WORKBUDDY_CONFIG_DIR="$HOME/.workbuddy"
export CODEBUDDY_CONFIG_DIR="$HOME/.workbuddy"

codebuddy plugin marketplace add /absolute/path/to/marketplace
codebuddy plugin install intelligent-ui-plugin@intelligent-ui-marketplace --scope user
codebuddy plugin list --json
```

安装后在 WorkBuddy 中确认插件已启用，并**新建对话**按第三节验证（如有需要可完全退出 WorkBuddy 后重开一次以确保连接器目录刷新）。

## 五、排障

| 现象 | 排查与处理 |
| --- | --- |
| 添加市场时报「添加市场失败」 | 确认填写的目录下**直接**存在 `.codebuddy-plugin/marketplace.json`（不要多套一层目录）；路径不要有权限限制；本地目录必须真实存在 |
| 市场装上了但找不到 `intelligent-ui-plugin` | 点击市场标签栏右侧的刷新或重新进入插件市场；确认 `plugin/.codebuddy-plugin/plugin.json` 存在且 `version` 与 `marketplace.json` 中一致（构建脚本已自动校验一致） |
| 模型只输出文字、不调用工具 | 确认已在「插件管理 / 我的插件」中启用插件；确认当前会话允许使用连接器/MCP 工具；明确提示「请调用 show_ui 工具」；新建对话重试 |
| `show_ui` 显示连接失败 / 工具不可用 | 在插件详情或「连接器」页查看 `intelligent-ui` 本地 MCP 状态，点击「连接 / 重试」；完全退出并重新打开 WorkBuddy |
| 卡片区域提示权限被拒绝 | 本插件不申请摄像头、麦克风、定位权限；若出现该提示，检查是否有其他安全软件修改了 iframe 权限策略 |
| 卡片空白或加载超时 | WorkBuddy 会在 `127.0.0.1` 随机端口为每张卡片启动隔离页面；确认系统代理或安全软件**不要代理/拦截 127.0.0.1 回环连接**；查看 WorkBuddy 日志中的 `mcp-apps` 相关记录 |
| 交互状态想恢复到初始值 | 点击卡片上的「重置」按钮（按钮的 `reset` 动作会恢复 `state` 初始值），或重新生成一张卡片 |

## 六、卸载 / 回滚

- 界面：在「插件管理 / 已安装插件」中找到 `intelligent-ui-plugin`，选择「卸载 / 删除」；也可以在 `intelligent-ui-marketplace` 市场标签的下拉菜单中选择「删除」（会一并卸载该市场关联插件）。
- 命令行：
  ```powershell
  codebuddy plugin uninstall intelligent-ui-plugin@intelligent-ui-marketplace
  codebuddy plugin marketplace remove intelligent-ui-marketplace
  ```
- 本插件不修改模型配置、不读写聊天记录、不存储任何凭据，卸载后无残留业务数据。

## 七、安全说明

- MCP Server（`plugin/server/server.mjs`）仅使用 Node 内置模块，无任何第三方 npm 运行时依赖，**不发起任何出站网络请求**，不读写用户工作区文件（只读取同目录下的静态模板 `widget.html`）。
- 卡片 HTML 运行在 WorkBuddy 托管的异源沙箱中（随机 `127.0.0.1` 端口、独立 origin、CSP 限制、`allow-scripts allow-same-origin allow-forms`），不申请摄像头、麦克风或地理位置权限。
- 模型生成的 `spec` 只是受限 JSON 数据和纯表达式（手写解析器求值，无 `eval`），不会执行任意 HTML/JavaScript。

## AI 安装指令

把 Intelligent UI 标准插件安装到本机 WorkBuddy 并告诉我结果。这是一个标准插件（Skill + 内置本地 MCP Server，用 MCP Apps 渲染卡片），不是 Mod，不要使用任何 Mod / `--profile web` / `plugin import` / `plugin add` 命令，也不要手工修改 `settings.json`、`installed_plugins.json` 或伪造 `clientApprovals`、不要声称未验证的成功。

请严格按下面步骤执行（默认路径已按本机 Windows WorkBuddy 5.14.0 写好；若文件不存在再查找实际版本目录）：

1. 在 PowerShell 中设置环境（必须用本机 WorkBuddy 自带的 node 和 lite-wb CLI）：
```powershell
$env:WORKBUDDY_CONFIG_DIR = "$env:USERPROFILE\.workbuddy"
$env:CODEBUDDY_CONFIG_DIR = "$env:USERPROFILE\.workbuddy"
$env:CODEBUDDY_FORCE_LITE_WB_BUNDLE = "1"
$Node = "$env:USERPROFILE\.workbuddy\binaries\node\versions\22.23.4-6\node.exe"
$Cli = "$env:USERPROFILE\AppData\Local\Programs\WorkBuddy\versions\5.14.0\resources\app.asar.unpacked\cli\bin\codebuddy"
$Market = "$env:USERPROFILE\Desktop\intelligent_ui_workbuddy"
Test-Path "$Market\.codebuddy-plugin\marketplace.json"
Test-Path $Node
Test-Path $Cli
```
如果 `$Market` 不存在或缺少 `marketplace.json`，停止并告诉我；不要用 `npm pack` 或自己造安装记录。

2. 只执行以下官方已实现的命令（严格按这个顺序，不要加 `--profile web`，不要换成 `import` / `add`）：
```powershell
& $Node $Cli plugin marketplace add $Market
& $Node $Cli plugin install "intelligent-ui-plugin@intelligent-ui-marketplace" --scope user
& $Node $Cli plugin list --json
```
如实汇报三条命令的真实退出码和输出。如果出现网络配置拉取的 `fetch config failed ... setProxy` 警告但与上述命令结果无关，可忽略并注明；如果命令失败，贴出真实错误并停止，不要手工改配置文件补救。

3. 若命令成功，只读核对以下内容并汇报：
- `$env:USERPROFILE\.workbuddy\settings.json` 中 `enabledPlugins` 是否含 `"intelligent-ui-plugin@intelligent-ui-marketplace": true`（只读，不改文件）；
- `$env:USERPROFILE\.workbuddy\plugins\installed_plugins.json` 是否有 `intelligent-ui-plugin@intelligent-ui-marketplace` 的安装记录且 `installPath` 在 `.workbuddy\plugins\cache\` 下；
- 已安装缓存目录中是否包含 `server/server.mjs`、`server/widget.html`、`skills/intelligent-ui/SKILL.md`。

4. **不要自己强杀当前 WorkBuddy 进程**（那会中断你自己的对话）。完成后告诉我：
“插件已通过官方命令行安装。请完全退出 WorkBuddy（右下角托盘图标右键退出）后重新打开，然后新建一个对话发送下面这句话测试：
帮我做一个分摊账单的可交互计算器，可以调整账单金额、人数和小费比例，并算出每人应付金额。
（如果没有直接出卡片，再发一句：请调用插件提供的 show_ui 工具来做。）”
