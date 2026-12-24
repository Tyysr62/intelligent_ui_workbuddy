import test from 'node:test'
import pkg from '../package.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { createWidgetBridge, INIT_REQUEST_ID, MCP_APPS_PROTOCOL_VERSION } from '../src/bridge.ts'

function harness() {
  const posted: any[] = []
  const contexts: any[] = []
  const payloads: any[] = []
  const bridge = createWidgetBridge({
    post: (msg) => posted.push(msg),
    onContext: (ctx) => contexts.push(ctx),
    onSpecs: (p) => payloads.push(p),
  })
  return { posted, contexts, payloads, bridge }
}

const spec = {
  title: 'Calculator',
  state: { x: 2 },
  elements: [{ type: 'slider', bind: 'x', min: 0, max: 10, step: 1 }],
}

test('handshake sends valid ui/initialize and initialized notification (no id on notification)', () => {
  const h = harness()
  h.bridge.start()
  assert.equal(h.posted[0].method, 'ui/initialize')
  assert.equal(h.posted[0].params.appInfo.version, pkg.version)
  assert.equal(h.posted[0].params.protocolVersion, MCP_APPS_PROTOCOL_VERSION)
  assert.deepEqual(h.posted[0].params.appCapabilities.availableDisplayModes, [
    'inline',
    'fullscreen',
    'pip',
  ])

  h.bridge.receive({
    jsonrpc: '2.0',
    id: INIT_REQUEST_ID,
    result: { protocolVersion: MCP_APPS_PROTOCOL_VERSION, hostContext: { theme: 'dark' } },
  })
  assert.equal(h.bridge.isInitialized(), true)
  assert.equal(h.contexts[0].theme, 'dark')
  assert.deepEqual(h.posted[1], {
    jsonrpc: '2.0',
    method: 'ui/notifications/initialized',
    params: {},
  })
})

test('renders tool-input immediately then replaces with authoritative tool-result', () => {
  const h = harness()
  h.bridge.receive({ jsonrpc: '2.0', method: 'ui/notifications/tool-input', params: { arguments: { spec } } })
  assert.equal(h.payloads.length, 1)
  assert.equal(h.payloads[0].fromResult, false)
  assert.equal(h.payloads[0].specs[0].version, 1)

  const finalSpec = { ...spec, state: { x: 7 } }
  h.bridge.receive({
    jsonrpc: '2.0',
    method: 'ui/notifications/tool-result',
    params: { content: [{ type: 'text', text: 'ok' }], structuredContent: { spec: finalSpec } },
  })
  assert.equal(h.payloads.length, 2)
  assert.equal(h.payloads[1].fromResult, true)
  assert.equal(h.payloads[1].specs[0].state.x, 7)

  // Late tool-input after tool-result must not overwrite the result.
  h.bridge.receive({ jsonrpc: '2.0', method: 'ui/notifications/tool-input', params: { arguments: { spec } } })
  assert.equal(h.payloads.length, 2)
})

test('invalid spec reports error instead of throwing; host requests are answered; self-init ignored', () => {
  const h = harness()
  h.bridge.receive({
    jsonrpc: '2.0',
    method: 'ui/notifications/tool-result',
    params: { structuredContent: { spec: { version: 99, elements: [] } } },
  })
  assert.equal(h.payloads.length, 1)
  assert.equal(h.payloads[0].specs.length, 0)
  assert.equal(h.payloads[0].errors.length, 1)

  h.bridge.receive({ jsonrpc: '2.0', id: 'host-ping-1', method: 'ping' })
  assert.deepEqual(h.posted.at(-1), { jsonrpc: '2.0', id: 'host-ping-1', result: {} })

  const count = h.posted.length
  h.bridge.receive({ jsonrpc: '2.0', id: INIT_REQUEST_ID, method: 'ui/initialize', params: {} })
  assert.equal(h.posted.length, count)
})
