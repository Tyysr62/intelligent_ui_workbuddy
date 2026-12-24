import test from 'node:test'
import assert from 'node:assert/strict'
import { collectInitialState, normalizeSpec, ProtocolError } from '../src/validate.ts'

test('normalizes a minimal spec and fills defaults', () => {
  const spec = normalizeSpec({
    elements: [
      { type: 'heading', text: 'Hello' },
      { type: 'slider', bind: 'n', min: 1, max: 5 },
      { type: 'select', bind: 'mode', options: ['A', { label: 'Bee', value: 'b' }] },
    ],
  })
  assert.equal(spec.version, 1)
  assert.deepEqual(spec.state, {})
  assert.equal(spec.elements[0]!.type, 'heading')
  const select = spec.elements[2] as Extract<(typeof spec.elements)[number], { type: 'select' }>
  assert.deepEqual(select.options, [
    { label: 'A', value: 'A' },
    { label: 'Bee', value: 'b' },
  ])
})

test('normalizes chart shorthand tables and checklists', () => {
  const spec = normalizeSpec({
    state: { a: 1 },
    elements: [
      { type: 'chart', labels: ['A'], data: [1, 2] },
      { type: 'table', columns: ['X', 'Y'], rows: [[1, '{{a}}']] },
      { type: 'checklist', items: ['One', { text: 'Two', bind: 'done', initial: true }] },
      { type: 'button', label: 'Go', action: { toggle: 'done', set: { a: '{{a + 1}}' }, reset: false } },
    ],
  })
  const chart = spec.elements[0] as Extract<(typeof spec.elements)[number], { type: 'chart' }>
  assert.equal(chart.kind, 'bar')
  assert.equal(chart.series.length, 1)
  assert.deepEqual(chart.series[0]!.data, [1, 2])
  const checklist = spec.elements[2] as Extract<(typeof spec.elements)[number], { type: 'checklist' }>
  assert.deepEqual(checklist.items, [
    { text: 'One' },
    { text: 'Two', bind: 'done', initial: true },
  ])
  const button = spec.elements[3] as Extract<(typeof spec.elements)[number], { type: 'button' }>
  assert.deepEqual(button.action, { set: { a: '{{a + 1}}' }, toggle: 'done', reset: false })
})

test('rejects malformed specs with protocol errors', () => {
  assert.throws(() => normalizeSpec({ version: 2, elements: [{ type: 'divider' }] }), ProtocolError)
  assert.throws(() => normalizeSpec({ elements: [] }), ProtocolError)
  assert.throws(() => normalizeSpec({ elements: [{ type: 'nope' }] }), ProtocolError)
  assert.throws(() => normalizeSpec({ elements: [{ type: 'slider', bind: 'bad key' }] }), ProtocolError)
  assert.throws(
    () => normalizeSpec({ elements: [{ type: 'text', text: 'x', tone: 'purple' }] }),
    ProtocolError,
  )
  assert.throws(
    () => normalizeSpec({ elements: [{ type: 'table', columns: ['A', 'B'], rows: [[1]] }] }),
    ProtocolError,
  )
  const deep = { type: 'stack', children: [] as unknown[] }
  let cursor = deep
  for (let i = 0; i < 12; i++) {
    const next = { type: 'stack', children: [] as unknown[] }
    cursor.children.push(next)
    cursor = next
  }
  assert.throws(() => normalizeSpec({ elements: [deep] }), ProtocolError)
})

test('collects shared initial state with first declaration winning', () => {
  const specs = [
    normalizeSpec({
      state: { guests: 4, tax: 0.1 },
      elements: [
        { type: 'slider', bind: 'guests', min: 1, max: 10, initial: 9 },
        { type: 'select', bind: 'tier', options: ['free', 'pro'], initial: 'pro' },
      ],
    }),
    normalizeSpec({
      state: { guests: 100 },
      elements: [
        { type: 'switch', bind: 'annual', initial: true },
        { type: 'checklist', items: [{ text: 'Plan', bind: 'planned', initial: true }] },
        { type: 'number', bind: 'count' },
        { type: 'input', bind: 'name', initial: 'Ada' },
      ],
    }),
  ]
  assert.deepEqual(collectInitialState(specs), {
    guests: 4,
    tax: 0.1,
    tier: 'pro',
    annual: true,
    planned: true,
    count: 0,
    name: 'Ada',
  })
})
