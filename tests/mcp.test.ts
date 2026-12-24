import test from 'node:test'
import assert from 'node:assert/strict'
import {
  handleMcpRequest,
  MCP_APPS_EXTENSION,
  MCP_APPS_MIME,
  TOOL_NAME,
  WIDGET_URI,
} from '../src/handler.ts'

const deps = { readWidgetHtml: () => '<!doctype html><html><body>widget</body></html>' }

const billSpec = {
  version: 1,
  title: '账单分摊计算器',
  state: { bill: 200, people: 4, tip: 10 },
  elements: [
    { type: 'slider', bind: 'people', label: '人数', min: 1, max: 12, step: 1 },
    { type: 'metric', label: '每人应付', value: '{{round(bill * (1 + tip / 100) / people, 2)}}' },
    { type: 'button', label: '重置', action: { reset: true } },
  ],
}

test('initialize advertises MCP Apps extension and tool capabilities', async () => {
  const outcome = await handleMcpRequest(
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
    deps,
  )
  assert.ok(outcome?.result)
  const result = outcome.result as Record<string, any>
  assert.equal(result.protocolVersion, '2025-06-18')
  assert.ok(result.capabilities.tools)
  assert.ok(result.capabilities.resources)
  assert.deepEqual(result.capabilities.extensions[MCP_APPS_EXTENSION].mimeTypes, [MCP_APPS_MIME])
  assert.equal(typeof result.instructions, 'string')
})

test('notifications produce no response', async () => {
  assert.equal(await handleMcpRequest({ jsonrpc: '2.0', method: 'notifications/initialized' }, deps), null)
})

test('tools/list exposes show_ui with MCP Apps ui metadata', async () => {
  const outcome = await handleMcpRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, deps)
  const tools = (outcome?.result as any).tools
  assert.equal(tools.length, 1)
  assert.equal(tools[0].name, TOOL_NAME)
  assert.equal(tools[0]._meta.ui.resourceUri, WIDGET_URI)
  assert.deepEqual(tools[0]._meta.ui.visibility, ['model', 'app'])
})

test('tools/call returns normalized spec in structuredContent (nested, flat, stringified)', async () => {
  for (const args of [{ spec: billSpec }, billSpec, { spec: JSON.stringify(billSpec) }]) {
    const outcome = await handleMcpRequest(
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: TOOL_NAME, arguments: args } },
      deps,
    )
    const result = outcome?.result as any
    assert.equal(result.isError, false)
    assert.equal(result.structuredContent.spec.title, billSpec.title)
    assert.deepEqual(result.structuredContent.spec.state, billSpec.state)
    assert.ok(Array.isArray(result.content) && result.content[0].type === 'text')
  }
})

test('tools/call with invalid spec returns isError without structuredContent', async () => {
  const outcome = await handleMcpRequest(
    {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: TOOL_NAME, arguments: { spec: { version: 1, elements: [] } } },
    },
    deps,
  )
  const result = outcome?.result as any
  assert.equal(result.isError, true)
  assert.equal(result.structuredContent, undefined)
})

test('resources/list and resources/read serve text/html;profile=mcp-app', async () => {
  const list = await handleMcpRequest({ jsonrpc: '2.0', id: 5, method: 'resources/list' }, deps)
  assert.equal((list?.result as any).resources[0].mimeType, MCP_APPS_MIME)
  assert.equal((list?.result as any).resources[0].uri, WIDGET_URI)

  const read = await handleMcpRequest(
    { jsonrpc: '2.0', id: 6, method: 'resources/read', params: { uri: WIDGET_URI } },
    deps,
  )
  const content = (read?.result as any).contents[0]
  assert.equal(content.mimeType, MCP_APPS_MIME)
  assert.ok(content.text.includes('<html>'))
})
