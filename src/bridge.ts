import { expandPreset } from './presets.ts'
import { LIMITS, type UiSpec } from './protocol.ts'
import { normalizeSpec } from './validate.ts'

export const MCP_APPS_PROTOCOL_VERSION = '2026-01-26'
export const INIT_REQUEST_ID = 'intelligent-ui-init-1'

type Obj = Record<string, unknown>

function isRecord(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export interface HostContextPayload {
  theme?: 'light' | 'dark' | string
  locale?: string
  styles?: {
    variables?: Record<string, unknown>
    css?: Record<string, unknown>
  }
  [key: string]: unknown
}

export interface SpecPayload {
  key: string
  specs: UiSpec[]
  errors: string[]
  fromResult: boolean
}

interface BridgeHandlers {
  post: (message: Obj) => void
  onContext: (context: HostContextPayload) => void
  onSpecs: (payload: SpecPayload) => void
}

function fromStructured(structured: unknown): unknown[] {
  if (!isRecord(structured)) return []
  if (Array.isArray(structured.specs)) return structured.specs
  if ('spec' in structured && structured.spec !== undefined) {
    return Array.isArray(structured.spec) ? structured.spec : [structured.spec]
  }
  if (Array.isArray(structured.elements) || 'inputs' in structured || 'metrics' in structured) return [structured]
  return []
}

function fromToolInputArgs(args: unknown): unknown[] {
  if (!isRecord(args)) return []
  if (isRecord(args.ui) && Array.isArray(args.ui.elements) && !('spec' in args)) return [args.ui]
  if (typeof args.spec === 'string' && !Array.isArray(args.specs)) {
    try {
      return fromStructured(JSON.parse(args.spec))
    } catch {
      return [args.spec]
    }
  }
  return fromStructured(args)
}

function fromTextContent(content: unknown): unknown[] {
  if (!Array.isArray(content)) return []
  for (const block of content) {
    if (!isRecord(block) || block.type !== 'text' || typeof block.text !== 'string') continue
    const candidate = block.text
    const start = candidate.indexOf('{')
    const end = candidate.lastIndexOf('}')
    if (start < 0 || end <= start) continue
    try {
      const parsed = JSON.parse(candidate.slice(start, end + 1)) as unknown
      if (isRecord(parsed) && (Array.isArray(parsed.elements) || Array.isArray(parsed.specs))) {
        return Array.isArray(parsed.specs) ? parsed.specs : [parsed]
      }
    } catch {
      // ignore non-JSON text
    }
  }
  return []
}

function normalizeRawSpecs(rawList: unknown[]): { specs: UiSpec[]; errors: string[] } {
  const specs: UiSpec[] = []
  const errors: string[] = []
  if (rawList.length > LIMITS.blocks) {
    errors.push(`最多支持 ${LIMITS.blocks} 个交互区块，超出的部分已忽略。`)
  }
  for (const raw of rawList.slice(0, LIMITS.blocks)) {
    try {
      specs.push(normalizeSpec(raw))
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error))
    }
  }
  return { specs, errors }
}

export function createWidgetBridge(handlers: BridgeHandlers) {
  let initialized = false
  let sawToolResult = false

  function publish(raw: unknown[], fromResult: boolean) {
    const { specs, errors } = normalizeRawSpecs(raw)
    if (specs.length || errors.length) {
      handlers.onSpecs({ key: JSON.stringify(specs), specs, errors, fromResult })
    }
  }

  return {
    start(): void {
      handlers.post({
        jsonrpc: '2.0',
        id: INIT_REQUEST_ID,
        method: 'ui/initialize',
        params: {
          appInfo: { name: 'Intelligent_UI', version: '0.3.0' },
          appCapabilities: {
            availableDisplayModes: ['inline', 'fullscreen', 'pip'],
          },
          protocolVersion: MCP_APPS_PROTOCOL_VERSION,
        },
      })
    },

    isInitialized(): boolean {
      return initialized
    },

    receive(data: unknown): void {
      if (!isRecord(data)) return
      const method = typeof data.method === 'string' ? data.method : undefined

      // Never process our own outgoing handshake messages (e.g. window self-postMessage fallback).
      if (method === 'ui/initialize' || method === 'ui/notifications/initialized') return

      if (!method && data.id !== undefined && ('result' in data || 'error' in data)) {
        if (data.id === INIT_REQUEST_ID && !initialized) {
          initialized = true
          if (isRecord(data.result) && isRecord(data.result.hostContext)) {
            handlers.onContext(data.result.hostContext as HostContextPayload)
          }
          handlers.post({
            jsonrpc: '2.0',
            method: 'ui/notifications/initialized',
            params: {},
          })
        }
        return
      }

      if (!method) return

      switch (method) {
        case 'ui/notifications/host-context-changed': {
          if (isRecord(data.params)) handlers.onContext(data.params as HostContextPayload)
          return
        }
        case 'ui/notifications/tool-input': {
          if (sawToolResult) return
          const args = isRecord(data.params) ? data.params.arguments : undefined
          if (isRecord(args) && 'preset' in args) {
            let template
            try {
              template = expandPreset(args)
            } catch (error) {
              const message = error instanceof Error ? error.message : String(error)
              handlers.onSpecs({ key: '[]', specs: [], errors: [message], fromResult: false })
              return
            }
            publish([template], false)
          } else {
            publish(fromToolInputArgs(args), false)
          }
          return
        }
        case 'ui/notifications/tool-result': {
          sawToolResult = true
          const params = isRecord(data.params) ? data.params : {}
          if (params.isError === true) {
            const first = Array.isArray(params.content) ? params.content[0] : undefined
            const message = isRecord(first) && typeof first.text === 'string' ? first.text.slice(0, 800) : 'Invalid card'
            handlers.onSpecs({ key: '[]', specs: [], errors: [message], fromResult: true })
            return
          }
          let rawList = fromStructured(params.structuredContent)
          if (rawList.length === 0) rawList = fromTextContent(params.content)
          publish(rawList, true)
          return
        }
        default: {
          if (data.id !== undefined) {
            handlers.post({
              jsonrpc: '2.0',
              id: data.id as string | number,
              result: {},
            })
          }
          return
        }
      }
    },
  }
}
