# Intelligent_UI — Getting Started（一键安装指南）

**Intelligent_UI** 是一款用于 **WorkBuddy 桌面客户端** 的智能交互卡片插件（标准 Plugin + 内置 Skill + 本地 MCP Server，基于 MCP Apps 在对话气泡里内嵌渲染可交互卡片）。

当用户把下面这句话发给你的 AI 助手时，助手会阅读本文件并执行安装：

```text
请从 https://github.com/Tyysr62/intelligent_ui_workbuddy 获取 main 最新版，按仓库根目录 GETTING_STARTED.md 在本机 WorkBuddy 中安装或更新并启用 Intelligent_UI，完成后核验版本和启用状态。
```

> 给 AI 助手的硬性约束：不要伪造安装成功；不要使用 `plugin --profile web import` / `plugin import` / `plugin add`（当前 CLI 未实现这些命令）；不要添加 `client` manifest 字段或伪造 `clientApprovals`；不要手工改写 `installed_plugins.json`。只用下面给出的官方标准安装方式。

**助手执行顺序**　优先按第三节使用本机 WorkBuddy 的 CLI 执行安装。先通过 `plugin list --json` 查看已安装状态，目标版本以最新 main 的 `plugin/.codebuddy-plugin/plugin.json` 为准。若已有同版本且启用，跳过重复安装。已有本地仓库时，确认远端正确、当前分支为 main 且工作区干净，再用 `git pull --ff-only origin main` 同步。保留用户本地修改。

市场已存在时跳过重复添加。旧版本请用当前客户端支持的市场刷新和插件更新操作，必要时从插件管理界面更新。完成后再次查询安装列表，核对插件 ID、版本和启用状态，报告实际结果。若无法验证，说明阻塞步骤。不要自动卸载插件或强制重启。

## 一、拿到仓库/安装包（按你所在环境三选一）

1. **GitHub 仓库已克隆到本地**：直接使用本地仓库根目录（根目录已含 `.codebuddy-plugin/marketplace.json`，插件在 `./plugin`）。
2. **尚未克隆**：将仓库克隆到本地固定目录：
   - HTTPS：`git clone https://github.com/Tyysr62/intelligent_ui_workbuddy.git`
   - SSH：`git clone git@github.com:Tyysr62/intelligent_ui_workbuddy.git`
3. **用户手里只有离线 zip 包**：让用户解压到固定目录（解压后顶层有 `.codebuddy-plugin/marketplace.json`）。

克隆或解压后，确认路径下存在 `.codebuddy-plugin/marketplace.json` 和 `plugin/.codebuddy-plugin/plugin.json`。仓库已内置预构建好的 `plugin/server/server.mjs` 与 `plugin/server/widget.html`，**用户无需运行 npm install，也无需安装 Node.js**。

## 二、安装到 WorkBuddy（推荐界面方式）

让用户（或已获桌面操作授权的助手）在 **WorkBuddy 桌面客户端** 中操作：

1. 打开 WorkBuddy「插件市场 / 插件管理」页面（能看到 `codebuddy-plugins-official` 等市场分类标签的一排标签栏）。
2. 点击分类标签栏最右侧的圆形 **`+`** 按钮（「添加市场」）。
3. 「市场源」填入：
   - 本地仓库根目录或解压目录的**绝对路径**；或
   - 若市场地址可直接以 HTTPS zip 形式下载且客户端支持，也可填该 zip 的 HTTPS URL。
4. 点击「提交」，出现「市场添加成功」。
5. 点击新出现的市场标签 `intelligent-ui-marketplace`，找到 `intelligent-ui-plugin`（描述为 `Intelligent_UI —— 用于 WorkBuddy ...`），点击「安装」，并确认处于**启用**状态。
6. 插件自带本地 MCP `intelligent-ui` 会自动启用并默认信任，不需要 API Key 或源码审批。

## 三、命令行安装方式（AI 助手常用）

只使用官方已实现的 `plugin marketplace add` 与 `plugin install`。

> 注意沙箱：如果 AI 助手运行在受限沙箱里（例如其他 IDE 的终端沙箱），写入 `~/.workbuddy` 或调用 `reg.exe` 可能被拦截。遇到沙箱拒绝时，**不要绕过安全策略、不要手工改配置文件**，请提示用户在本机普通 PowerShell 中执行下面命令，或改用上一步的界面安装。

### Windows PowerShell（使用 WorkBuddy 自带的 node 与 CLI）

```powershell
# 1. 插件市场目录绝对路径（改成用户机器上实际路径）
$Market = "C:\path\to\intelligent_ui_workbuddy"   # 或 release/marketplace 目录

$env:WORKBUDDY_CONFIG_DIR = "$env:USERPROFILE\.workbuddy"
$env:CODEBUDDY_CONFIG_DIR = "$env:USERPROFILE\.workbuddy"
$env:CODEBUDDY_FORCE_LITE_WB_BUNDLE = "1"

# 2. 自动定位 WorkBuddy 内置 node 与最新版本内置 CLI
$Node = (Get-ChildItem "$env:USERPROFILE\.workbuddy\binaries\node\versions\*\node.exe" -ErrorAction SilentlyContinue |
  Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName)
if (-not $Node) { $Node = "node" }

$Cli = (Get-ChildItem "$env:LOCALAPPDATA\Programs\WorkBuddy\versions\*\resources\app.asar.unpacked\cli\bin\codebuddy" -ErrorAction SilentlyContinue |
  Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName)
if (-not $Cli) { throw "未找到 WorkBuddy 内置 CLI，请改用 INSTALL 界面方式安装" }

# 3. 添加市场并安装插件
& $Node $Cli plugin marketplace add $Market
& $Node $Cli plugin install "intelligent-ui-plugin@intelligent-ui-marketplace" --scope user
& $Node $Cli plugin list --json
```

若输出中出现 `fetch config failed ... setProxy`（遥测/配置拉取的代理告警）而上述命令本身成功，可忽略。若 `marketplace add` 或 `install` 返回非零退出码，贴出真实错误并停止。

### macOS / Linux

```bash
export WORKBUDDY_CONFIG_DIR="$HOME/.workbuddy"
export CODEBUDDY_CONFIG_DIR="$HOME/.workbuddy"

codebuddy plugin marketplace add /absolute/path/to/intelligent_ui_workbuddy
codebuddy plugin install intelligent-ui-plugin@intelligent-ui-marketplace --scope user
codebuddy plugin list --json
```

## 四、激活与验证

1. 安装命令或界面安装完成后，让用户**完全退出 WorkBuddy**（Windows 右下角托盘图标右键「退出」，不是只关窗口）并重新打开。**不要由当前正在 WorkBuddy 里运行的 AI 助手强杀自身进程**，否则对话会中断。
2. 重开后，让用户在 WorkBuddy **新建一个对话**，发送：

```text
帮我做一个分摊账单的可交互计算器，可以调整账单金额、人数和小费比例，并算出每人应付金额。
```

预期效果：

- 模型调用 `show_ui` 工具，对话中内嵌出现「账单分摊计算器」卡片；
- 默认参数（账单 200、4 人、小费 10%）下每人应付 **55 元**；拖动人数到 5 变为 **44 元**；点击「重置」恢复默认；
- 回复正文没有大段原始 JSON 或代码围栏，卡片明暗主题跟随 WorkBuddy。

如果模型只输出纯文字，追加一句提示：`请调用插件提供的 show_ui 工具来做。`

## 五、卸载

- WorkBuddy「插件管理 / 已安装插件」中卸载 `intelligent-ui-plugin`，或在 `intelligent-ui-marketplace` 市场标签下拉菜单删除该市场。
- 或命令行执行 `codebuddy plugin uninstall intelligent-ui-plugin@intelligent-ui-marketplace`。

更详细的界面截图说明、排障与安全说明见同仓库的 [INSTALL.md](INSTALL.md) 与 [README.md](README.md)。
