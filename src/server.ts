import { createInterface } from 'node:readline'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { handleMcpRequest, type RpcErrorShape } from './handler.ts'

const widgetPath = fileURLToPath(new URL('./widget.html', import.meta.url))

const deps = {
  readWidgetHtml(): string {
    return readFileSync(widgetPath, 'utf8')
  },
}

type RpcMessage = {
  jsonrpc: '2.0'
  id: string | number | null
  result?: unknown
  error?: RpcErrorShape
}

function writeMessage(message: RpcMessage): void {
  process.stdout.write(JSON.stringify(message) + '\n')
}

async function processLine(line: string): Promise<void> {
  const trimmed = line.trim()
  if (!trimmed) return
  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    writeMessage({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })
    return
  }

  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      await processOne(item)
    }
    return
  }
  await processOne(parsed)
}

async function processOne(item: unknown): Promise<void> {
  const id =
    item && typeof item === 'object' && 'id' in item
      ? ((item as { id?: string | number | null }).id ?? null)
      : null
  try {
    const outcome = await handleMcpRequest(item, deps)
    if (outcome === null) return
    const response: RpcMessage = { jsonrpc: '2.0', id }
    if (outcome.error) response.error = outcome.error
    else response.result = outcome.result
    writeMessage(response)
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    writeMessage({ jsonrpc: '2.0', id, error: { code: -32603, message: detail } })
  }
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity })
let queue: Promise<void> = Promise.resolve()
rl.on('line', (line) => {
  queue = queue.then(() => processLine(line)).catch((error) => {
    process.stderr.write('[intelligent-ui-mcp] ' + String(error) + '\n')
  })
})
rl.on('close', () => {
  queue.then(() => process.exit(0))
})
process.on('SIGINT', () => process.exit(0))
process.on('SIGTERM', () => process.exit(0))
process.stderr.write('[intelligent-ui-mcp] server ready (widget=' + widgetPath + ')\n')
