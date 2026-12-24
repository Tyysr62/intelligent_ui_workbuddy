const SKILL_NAME = 'intelligent-ui'
const SKILL_DESCRIPTION =
  'Intelligent_UI（用于 WorkBuddy）交互卡片技能：在 WorkBuddy 对话中生成可实时交互的智能 UI 卡片（滑块试算、账单/预算分摊、参数微调、交互清单、表单、实时指标、对比表、柱状/折线图）。当用户的需求适合用可调节控件与本地实时联动计算来探索答案时，使用本技能调用 show_ui 工具生成内嵌交互卡片。'

const CALL_RULE = '用 show_ui。精确匹配选 preset；数值试算、对比和决策用 spec.inputs + metrics；其他交互用 spec.elements。三种格式互斥，不在正文输出 JSON。'

const TOOL_USAGE_RULES = [
  '用户要交互，或改变参数会影响结论时生成卡片。一次性计算、静态事实直接回答。工具名可带 __show_ui 后缀，找不到时先搜索；确实不可用再用文字或表格。',
  CALL_RULE,
  '人民币账单均分（1–12人，小费整数0–30%）：{"preset":"bill.v1","state":{"bill":200,"people":4,"tip":10}}。',
  '晚间学习（数学练习2小时、科学阅读2小时、历史复习1小时）：{"preset":"evening.v1","state":{"math":true,"science":true,"history":false}}。接受全部默认值可省略 state，否则传全。单位、公式、科目或布局不符时不用预设。',
  '试算示例：{"spec":{"title":"费用比较","inputs":{"n":{"label":"次数","initial":8,"min":1,"max":30}},"metrics":{"按次":"{{n*5}} 元","与包月差额":"{{n*5-50}} 元"},"note":"包月50元。{{n*5>50 ? \'包月省\' : n*5<50 ? \'按次省\' : \'同价\'}}"}}。',
  'inputs 的键为英文变量名，值为数字或 {label,initial,unit?,min?,max?,step?}，上下限齐全自动用滑块，默认步长1。metrics 为名称到含 {{表达式}} 的字符串，首项突出。note 可写联动建议。不要重复写 state、布局或重置。',
  '只放影响答案的控件。精确金额用数值框，范围探索用滑块，少量互斥项用 tabs，多项用 select。主结果放前面，同类值用自适应 grid，按钮用可换行 row；比较用柱图，趋势用折线。静态背景留在正文。',
  '用用户的语言和单位。核对默认值、边界、零分母、正负号、舍入和相等情形。控件与结果共享变量，决策建议应随输入变化。用1–3句说明假设和调法。操作仅本地生效，不声称已保存或提交。',
].join('\n')

export const MCP_SERVER_INSTRUCTION = CALL_RULE

const PROTOCOL_RULES = [
  '协议 v1 结构：`{ "version": 1, "title": "可选标题", "state": { "key": 初始值 }, "elements": [ ... ] }`。',
  '- `state` 值只能是 number、boolean 或 string；卡片内所有 `bind` 控件共享同一 `state`。',
  '- 任意字符串可内嵌 `{{expr}}`。表达式支持：状态 key、数字/字符串/布尔/数组字面量、算术 `+ - * / % **`、比较 `== != < <= > >=`、逻辑 `&& || !`、三元 `? :`，以及安全函数 `min max round floor ceil abs sqrt pow clamp sum avg if`（例如 `round(bill * (1 + tip / 100) / people, 2)`）。字符串恰好是 `{{expr}}` 时保留原始数值/布尔类型。',
  '支持的元素类型（`type` 字段区分）：',
  '- 布局：`stack` {gap?, children}、`row` {gap?, align?, justify?, wrap?, children}、`grid` {min?, cols?, gap?, children}、`card` {title?, subtitle?, tone?, children}、`divider`、`spacer` {size?}',
  '- 展示：`heading` {text, level?:1-4}、`text` {text, tone?, size?}、`metric` {label?, value, unit?, hint?, tone?, large?}、`badge` {text, tone?}、`progress` {value, max?, label?, showValue?, tone?}、`callout` {tone?, title?, text?}',
  '- 数据：`table` {columns:[...], rows:[[...], ...]}（单元格可用 `{{...}}`）、`chart` {kind:"bar"|"line", labels:[...], series:[{label?, data:[...]}], unit?, height?, showValues?}（data 元素可用 `{{...}}` 派生）',
  '- 控件：`slider` {bind, label?, min, max, step, unit?, initial?}、`number` {bind, label?, min?, max?, step?, unit?, initial?}、`input` {bind, label?, placeholder?, initial?, multiline?, rows?}、`select` {bind, label?, options, initial?}、`tabs` {bind, label?, options, initial?}、`switch` / `checkbox` {bind, label?, initial?}',
  '- 清单与按钮：`checklist` {items:[{text, detail?, bind?, checked?, initial?}]}、`button` {label, variant?:"primary"|"subtle", action:{set?:{key:值或"{{表达式}}"}, toggle?:key或[key,...], reset?:true}}',
  '- 公共属性：`tone` 取 `neutral | good | warn | bad | info`；`size` 取 `sm | md | lg`；`options` 为字符串数组或 `{label, value}` 数组；任何节点可加 `when: "{{条件表达式}}"` 条件渲染。',
  '限制：单个 spec 最多 160 个元素、嵌套深度 10、64 个状态 key；表格最多 8 列 60 行；图表最多 40 个数据点、4 个系列；选项最多 30 个。除上述字段外不支持 HTML、脚本、网络请求或外部资源引用。',
].join('\n')

export function buildSkillMarkdown(): string {
  return [
    '---',
    'name: ' + SKILL_NAME,
    'description: ' + SKILL_DESCRIPTION,
    '---',
    '',
    '# Intelligent_UI 交互卡片（用于 WorkBuddy）',
    '',
    '本技能（Intelligent_UI）指导你在合适的时候通过 MCP 工具 `show_ui` 在 WorkBuddy 对话流中直接渲染一张用户可实时操作的卡片。',
    '',
    '## 使用规则',
    '',
    TOOL_USAGE_RULES,
    '',
    '## 参数协议（UiSpec v1）',
    '',
    PROTOCOL_RULES,
    '',
  ].join('\n')
}
