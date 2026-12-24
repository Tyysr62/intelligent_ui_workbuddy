import test from 'node:test'
import assert from 'node:assert/strict'
import { handleMcpRequest, TOOL_NAME } from '../src/handler.ts'
import { createWidgetBridge, type SpecPayload } from '../src/bridge.ts'
import { presets } from '../src/presets.ts'
import { normalizeSpec } from '../src/validate.ts'
import { buildSkillMarkdown } from '../src/prompt.ts'

async function call(args: unknown) {
  const response = await handleMcpRequest(
    { id: 1, method: 'tools/call', params: { name: TOOL_NAME, arguments: args } },
    { readWidgetHtml: () => '' },
  )
  return response?.result as { isError: boolean; structuredContent?: { spec: unknown } }
}

function input(args: unknown) {
  const seen: SpecPayload[] = []
  const bridge = createWidgetBridge({ post() {}, onContext() {}, onSpecs: p => seen.push(p) })
  bridge.receive({ method: 'ui/notifications/tool-input', params: { arguments: args } })
  assert.equal(seen.length, 1)
  return seen[0]
}

test('both presets match full cards on the server and input-only hosts', async () => {
  for (const [preset, template] of Object.entries(presets)) {
    const state = template.state
    const custom = preset === 'bill.v1'
      ? { bill: 42.5, people: 12, tip: 0 }
      : { math: false, science: false, history: true }
    assert.ok(buildSkillMarkdown().includes(JSON.stringify({ preset, state })))
    for (const args of [{ preset }, { preset, state }, { preset, state: custom }]) {
      const spec = { ...template, state: args.state ?? state }
      const expected = normalizeSpec(spec)
      assert.deepEqual(await call(args), await call({ spec }))
      assert.deepEqual((await call(args)).structuredContent?.spec, expected)
      assert.deepEqual(input(args).specs, [expected])
      assert.ok(Buffer.byteLength(JSON.stringify(args)) * 10 < Buffer.byteLength(JSON.stringify({ spec })))
    }
  }
})

test('ambiguous, malformed and out-of-range presets fail before rendering', async () => {
  const preset = 'bill.v1'
  const state = presets[preset].state
  for (const args of [
    { spec: { preset } }, { preset: 'bill.v2' }, { preset: 'constructor' }, { preset, spec: presets[preset] },
    { preset, elements: [] }, { preset, title: 'custom' }, { preset, state: null },
    { preset, state: { bill: 10 } }, { preset, state: { ...state, other: 9 } },
    ...[{ tip: 31 }, { tip: -1 }, { tip: 0.5 }, { bill: -1 }, { bill: Infinity }, { bill: 1e307 },
      { people: '1' }, { people: 0 }, { people: 1.5 }, { people: 13 }]
      .map(change => ({ preset, state: { ...state, ...change } })),
    { preset: 'evening.v1', state: { math: 1, history: true, science: false } },
  ]) {
    const result = await call(args)
    assert.equal(result.isError, true)
    assert.equal(result.structuredContent, undefined)
    const message = input(args)
    assert.equal(message.errors.length, 1)
    assert.deepEqual(message.specs, [])
  }
})
