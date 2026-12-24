import test from 'node:test'
import assert from 'node:assert/strict'
import sample from '../examples/compare.json' with { type: 'json' }
import { normalizeSpec, collectInitialState } from '../src/validate.ts'
import { checkInitialView } from '../src/preflight.ts'
import { evalDynamic } from '../src/expression.ts'
import { handleMcpRequest } from '../src/handler.ts'
import { buildSkillMarkdown } from '../src/prompt.ts'
import { createWidgetBridge, type SpecPayload } from '../src/bridge.ts'
import type { UiSpec } from '../src/protocol.ts'

async function call(spec: unknown) {
  const response = await handleMcpRequest(
    { id: 1, method: 'tools/call', params: { name: 'show_ui', arguments: { spec } } },
    { readWidgetHtml: () => '' },
  )
  return response?.result as { isError: boolean; structuredContent?: { spec: UiSpec }; content: { text: string }[] }
}

test('compact input, stringified input and normalized output produce identical responsive cards', async () => {
  const full = normalizeSpec(sample)
  const result = await call(sample)
  assert.deepEqual(result.structuredContent?.spec, full)
  assert.deepEqual(normalizeSpec(full), full)
  assert.deepEqual(collectInitialState([full]), { n: 8, price: 5 })
  assert.deepEqual(full.elements.map(el => el.type), ['grid', 'grid', 'callout', 'button'])
  const controls = full.elements[0]
  assert.ok(controls.type === 'grid')
  assert.deepEqual(controls.children.map(el => el.type), ['slider', 'number'])
  const messages: SpecPayload[] = []
  const bridge = createWidgetBridge({ post() {}, onContext() {}, onSpecs: msg => messages.push(msg) })
  for (const args of [sample, { spec: sample }, { spec: JSON.stringify(sample) }]) {
    bridge.receive({ method: 'ui/notifications/tool-input', params: { arguments: args } })
  }
  bridge.receive({ method: 'ui/notifications/tool-result', params: result })
  assert.equal(messages.length, 4)
  for (const message of messages) assert.deepEqual(message.specs, [full])
  for (const [n, advice] of [[8, '按次更省'], [10, '两者同价'], [11, '包月更省']] as const) {
    assert.equal(evalDynamic(sample.note, { n, price: 5 }), '包月 50 元。' + advice)
  }
})

test('Skill example is executable and more compact than its expanded form', async () => {
  const line = buildSkillMarkdown().split('\n').find(s => s.startsWith('试算示例'))!
  const args = JSON.parse(line.slice(line.indexOf('{'), line.lastIndexOf('}') + 1))
  const response = await call(args.spec)
  assert.equal(response.isError, false)
  assert.ok(Buffer.byteLength(JSON.stringify(args)) < Buffer.byteLength(JSON.stringify(response.structuredContent)))
})

test('invalid compact parameters and broken initial views return actionable errors', async () => {
  for (const spec of [
    { ...sample, elements: [] }, { ...sample, inputs: {} }, { ...sample, metrics: { cost: 'n*2' } },
    { ...sample, inputs: { n: { initial: 2, maximum: 4 } } },
    { ...sample, inputs: { PI: 3 } }, { ...sample, note: '{{n' },
    ...[
      { type: 'slider', bind: 'n', initial: 9, max: 8 },
      { type: 'slider', bind: 'n', initial: 3, step: 2 },
      { type: 'number', bind: 'n', min: 2, max: 1 },
      { type: 'slider', bind: 'n', step: 0 },
      { type: 'metric', value: '{{missing+1}}' },
      { type: 'metric', value: '{{1/0}} 元' },
      { type: 'text', text: '{{1+}}' },
      { type: 'select', bind: 'plan', initial: 'x', options: ['a'] },
      { type: 'button', label: 'Go', action: { toggle: 'typo' } },
      { type: 'chart', labels: ['a'], data: [1, 2] },
    ].map(node => ({ elements: [{ type: 'stack', children: [node] }] })),
  ]) {
    const result = await call(spec)
    assert.equal(result.isError, true, JSON.stringify(spec))
    assert.equal(result.structuredContent, undefined)
    if ('elements' in spec && spec.elements.length) assert.match(result.content[0].text, /elements\[0\].children\[0\]/)
  }
})

test('implicit minimum, boolean actions, multiple expressions and guarded division stay consistent', () => {
  const full = normalizeSpec({ state: { active: false }, elements: [
    { type: 'slider', bind: 'qty', min: 1, max: 10 },
    { type: 'metric', value: '{{qty}} / {{qty+1}}' },
    { type: 'metric', when: '{{active}}', value: '{{1/0}}' },
    { type: 'button', label: 'Enable', action: { set: { active: true } } },
  ] })
  checkInitialView(full)
  assert.equal(collectInitialState([full]).qty, 1)
  assert.equal(evalDynamic('{{qty}} / {{qty+1}}', { qty: 1 }), '1 / 2')
})

test('an authoritative rejection clears the input preview', () => {
  const messages: SpecPayload[] = []
  const bridge = createWidgetBridge({ post() {}, onContext() {}, onSpecs: msg => messages.push(msg) })
  bridge.receive({ method: 'ui/notifications/tool-input', params: { arguments: sample } })
  bridge.receive({ method: 'ui/notifications/tool-result', params: { isError: true, content: [{ text: 'invalid' }] } })
  assert.deepEqual(messages.at(-1)?.specs, [])
  assert.deepEqual(messages.at(-1)?.errors, ['invalid'])
})
