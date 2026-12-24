import test from 'node:test'
import assert from 'node:assert/strict'
import { ExpressionError, evalBoolean, evalDynamic, evalExpression, evalNumber, evalText, formatNumber } from '../src/expression.ts'

test('arithmetic precedence and operators', () => {
  assert.equal(evalExpression('1 + 2 * 3'), 7)
  assert.equal(evalExpression('(1 + 2) * 3'), 9)
  assert.equal(evalExpression('2 ** 3 ** 2'), 512)
  assert.equal(evalExpression('-3 + 5'), 2)
  assert.equal(evalExpression('10 % 3'), 1)
  assert.equal(evalExpression('10 / 4'), 2.5)
})

test('comparisons, logic and ternary', () => {
  assert.equal(evalExpression('2 > 1 ? "yes" : "no"'), 'yes')
  assert.equal(evalExpression('1 < 2 && 3 >= 3'), true)
  assert.equal(evalExpression('false || "fallback"'), 'fallback')
  assert.equal(evalExpression('!(1 === 2)'), true)
  assert.equal(evalExpression('1 == 1'), true)
  assert.equal(evalExpression('"a" + 1'), 'a1')
})

test('helpers and Math namespace', () => {
  assert.equal(evalExpression('min(4, 2, 9)'), 2)
  assert.equal(evalExpression('max(4, 2, 9)'), 9)
  assert.equal(evalExpression('round(1.2345, 2)'), 1.23)
  assert.equal(evalExpression('clamp(12, 0, 10)'), 10)
  assert.equal(evalExpression('sum(1, 2, 3)'), 6)
  assert.equal(evalExpression('avg(2, 4)'), 3)
  assert.equal(evalExpression('if(1 > 2, "a", "b")'), 'b')
  assert.equal(evalExpression('Math.round(2.5)'), 3)
  assert.equal(evalExpression('Math.max(1, 7)'), 7)
})

test('scope lookups and arrays', () => {
  assert.equal(evalExpression('guests * 2', { guests: 4 }), 8)
  assert.equal(evalExpression('[1, 2, 3][1]'), 2)
  assert.equal(evalExpression('[1, 2, 3].length'), 3)
  assert.equal(evalExpression('"hello".length'), 5)
  assert.throws(() => evalExpression('missing + 1', {}), ExpressionError)
  assert.throws(() => evalExpression('constructor', {}), ExpressionError)
  assert.throws(() => evalExpression('Math.PI', {}), ExpressionError)
})

test('interpolation and typed dynamic values', () => {
  assert.equal(evalDynamic('{{x * 2}}', { x: 3 }), 6)
  assert.equal(evalDynamic('Total: {{x}}', { x: 3 }), 'Total: 3')
  assert.equal(evalDynamic('{{ok ? "On" : "Off"}}', { ok: true }), 'On')
  assert.equal(evalDynamic('plain', {}), 'plain')
  assert.equal(evalNumber('{{n}}', { n: '4.5' }), 4.5)
  assert.equal(evalNumber('{{n}}', { n: 'oops' }, 7), 7)
  assert.equal(evalBoolean('{{on}}', { on: 1 }), true)
  assert.equal(evalText('A {{n}} B', { n: 2.5 }), 'A 2.5 B')
})

test('number formatting and errors', () => {
  assert.equal(formatNumber(0.1 + 0.2), '0.3')
  assert.equal(formatNumber(1 / 3), '0.333')
  assert.equal(formatNumber(Number.NaN), '—')
  assert.throws(() => evalExpression(''), ExpressionError)
  assert.throws(() => evalExpression('unknownFn(1)'), ExpressionError)
  assert.throws(() => evalExpression('(1 + 2'), ExpressionError)
  assert.throws(() => evalExpression('a'.repeat(401), {}), ExpressionError)
})
