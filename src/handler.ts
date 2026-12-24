import { checkInitialView } from './preflight.ts'
import { expandPreset, presets } from './presets.ts'
import { type UiSpec } from './protocol.ts'
import { normalizeSpec } from './validate.ts'
import { MCP_SERVER_INSTRUCTION } from './prompt.ts'

export const MCP_APPS_MIME = 'text/html;profile=mcp-app'
export const MCP_APPS_EXTENSION = 'io.modelcontextprotocol/ui'
export const WIDGET_URI = 'ui://intelligent-ui/widget'
export const TOOL_NAME = 'show_ui'

const SERVER_NAME = 'intelligent-ui'
const SERVER_VERSION = '0.3.0'

export interface RpcErrorShape {
  code: number
  message: string
}

interface McpHandlerDeps {
  readWidgetHtml: () => string
}

type Obj = Record<string, unknown>

function isRecord(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function extractSpecArgument(args: unknown): unknown {
  if (!isRecord(args)) return args
  if ('preset' in args) return expandPreset(args)
  if ('spec' in args) {
    if ('inputs' in args || 'metrics' in args) throw new Error('Put inputs and metrics inside spec')
    const raw = args.spec
    if (typeof raw === 'string') {
      try {
        return JSON.parse(raw)
      } catch {
        return raw
      }
    }
    return raw
  }
  if (isRecord(args.ui) && Array.isArray(args.ui.elements)) return args.ui
  return args
}

const SHOW_UI_TOOL = {
  name: TOOL_NAME,
  title: '渲染智能 UI 交互卡片',
  description:
    'Render an interactive card for calculators, budgets, forms, simulations, checklists or charts. Use a preset only for an exact match. Otherwise send spec. Controls update locally.',
  inputSchema: {
    type: 'object',
    properties: {
      preset: { type: 'string', enum: Object.keys(presets), description: 'Use alone for defaults or with complete state only.' },
      state: { type: 'object', description: 'bill.v1 人民币均分 {bill:200,people:4,tip:10}, 1–12人, 小费0–30%整数. evening.v1 晚间学习 {math:true,science:true,history:false}, 固定2/2/1小时.' },
      spec: {
        type: 'object',
        description:
          'Numeric model: {title?,inputs:{n:{label,initial,unit?,min?,max?,step?}},metrics:{Total:"{{n*2}}"},note?}. Both bounds select a slider. Or UiSpec: { "version": 1, "title"?: string, "state"?: Record<string, string|number|boolean>, "elements": UiNode[] }. Element types: stack/row/grid/card (children), heading/text/metric/badge/progress/callout, divider/spacer, table, chart, checklist, slider/number/input/select/tabs/switch/checkbox, button. Strings support {{expression}}.',
      },
    },
    additionalProperties: true,
  },
  annotations: {
    title: 'Intelligent UI Card',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  _meta: {
    ui: {
      resourceUri: WIDGET_URI,
      visibility: ['model', 'app'],
    },
    'ui/resourceUri': WIDGET_URI,
  },
}

function callToolResultOk(spec: UiSpec): Obj {
  const title = typeof spec.title === 'string' && spec.title.trim() ? spec.title.trim() : '交互界面'
  const text = [
    `交互卡片「${title}」已生成并交由界面渲染（顶层组件 ${spec.elements.length} 个）。`,
    '请用 1～3 句自然语言简要说明默认参数、关键假设以及用户可以调整哪些控件；不要在回复中粘贴 JSON 或代码块。',
  ].join('')
  return {
    content: [{ type: 'text', text }],
    structuredContent: { spec },
    isError: false,
  }
}

function callToolResultError(message: string): Obj {
  return {
    content: [
      {
        type: 'text',
        text: 'Intelligent UI 卡片参数校验失败：' + message + '。请按 UiSpec v1 协议修正对应字段后重新调用 ' + TOOL_NAME + '。',
      },
    ],
    isError: true,
  }
}

export async function handleMcpRequest(
  message: unknown,
  deps: McpHandlerDeps,
): Promise<{ result?: unknown; error?: RpcErrorShape } | null> {
  if (!isRecord(message) || typeof message.method !== 'string') {
    if (isRecord(message) && message.id !== undefined) {
      return { error: { code: -32600, message: 'Invalid Request' } }
    }
    return null
  }
  const method = message.method
  if (method.startsWith('notifications/') || message.id === undefined) {
    return null
  }
  const params = isRecord(message.params) ? message.params : {}

  switch (method) {
    case 'initialize':
      return {
        result: {
          protocolVersion: typeof params.protocolVersion === 'string' ? params.protocolVersion : '2025-06-18',
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
            extensions: {
              [MCP_APPS_EXTENSION]: { mimeTypes: [MCP_APPS_MIME] },
            },
          },
          serverInfo: { name: SERVER_NAME, title: 'Intelligent_UI（用于 WorkBuddy）', version: SERVER_VERSION },
          instructions: MCP_SERVER_INSTRUCTION,
        },
      }
    case 'ping':
      return { result: {} }
    case 'tools/list':
      return { result: { tools: [SHOW_UI_TOOL] } }
    case 'tools/call': {
      const name = typeof params.name === 'string' ? params.name : ''
      if (name !== TOOL_NAME) {
        return { error: { code: -32602, message: 'Unknown tool: ' + name } }
      }
      try {
        const spec = normalizeSpec(extractSpecArgument(params.arguments ?? {}))
        checkInitialView(spec)
        return { result: callToolResultOk(spec) }
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error)
        return { result: callToolResultError(detail.slice(0, 600)) }
      }
    }
    case 'resources/list':
      return {
        result: {
          resources: [
            {
              uri: WIDGET_URI,
              name: 'Intelligent UI Widget',
              title: 'Intelligent UI 交互卡片视图',
              description: 'Single-file sandboxed HTML renderer for Intelligent UI UiSpec JSON blocks',
              mimeType: MCP_APPS_MIME,
            },
          ],
        },
      }
    case 'resources/templates/list':
      return { result: { resourceTemplates: [] } }
    case 'resources/read': {
      const uri = typeof params.uri === 'string' ? params.uri : ''
      if (uri !== WIDGET_URI && !uri.startsWith('ui://intelligent-ui/')) {
        return { error: { code: -32602, message: 'Unknown resource URI: ' + uri } }
      }
      const html = deps.readWidgetHtml()
      return {
        result: {
          contents: [
            {
              uri,
              mimeType: MCP_APPS_MIME,
              text: html,
              _meta: {
                ui: {
                  csp: {
                    resourceDomains: [],
                    connectDomains: [],
                    frameDomains: [],
                    baseUriDomains: [],
                  },
                  permissions: {},
                },
              },
            },
          ],
        },
      }
    }
    default:
      return { error: { code: -32601, message: 'Method not found: ' + method } }
  }
}
