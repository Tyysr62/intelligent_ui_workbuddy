import test from 'node:test'
import assert from 'node:assert/strict'
import { planAction } from '../src/actions.ts'

test('plans set, toggle and reset actions', () => {
  assert.deepEqual(planAction({ set: { total: '{{a + b}}' } }, { a: 2, b: 3 }), {
    reset: false,
    updates: { total: 5 },
  })
  assert.deepEqual(planAction({ toggle: 'flag' }, { flag: false }), {
    reset: false,
    updates: { flag: true },
  })
  assert.deepEqual(planAction({ toggle: ['a', 'b'] }, { a: true, b: false }), {
    reset: false,
    updates: { a: false, b: true },
  })
  assert.deepEqual(planAction({ reset: true, set: { a: 1 } }, { a: 0 }), { reset: true, updates: {} })
  assert.deepEqual(planAction(undefined, {}), { reset: false, updates: {} })
})

test('invalid computed updates fail before any changes are committed', () => {
  const state = { n: 0, label: 'x'.repeat(1200) }
  assert.throws(() => planAction({ set: { n: '{{1/n}}' } }, state), /Non-finite/)
  assert.throws(() => planAction({ set: { n: 1, label: '{{label+label}}' } }, state), /too long/)
  assert.equal(state.n, 0)
})
