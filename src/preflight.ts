import { evalBoolean, evalExpression, evalNumber } from './expression.ts'
import { collectInitialState, ProtocolError } from './validate.ts'
import { planAction } from './actions.ts'
import type { UiNode, UiSpec } from './protocol.ts'

// Only evaluate the initial visible state. Hidden branches may depend on a later selection.
export function checkInitialView(spec: UiSpec): void {
  const state = collectInitialState([spec])

  function checkText(value: unknown) {
    if (typeof value !== 'string' || !value.includes('{{')) return
    let cursor = 0
    for (const match of value.matchAll(/{{([\s\S]*?)}}/g)) {
      const result = evalExpression(match[1], state)
      if (typeof result === 'number' && !Number.isFinite(result)) throw new ProtocolError('Non-finite result')
      cursor = match.index + match[0].length
    }
    if (value.includes('{{', cursor)) throw new ProtocolError('Unclosed expression')
  }

  function number(value: unknown, field: string) {
    const result = evalNumber(value, state, NaN)
    if (!Number.isFinite(result)) throw new ProtocolError(field + ' must be finite')
    return result
  }

  function visit(node: UiNode) {
    for (const field of ['label', 'unit', 'hint', 'text', 'title', 'subtitle', 'placeholder'] as const) {
      if (field in node) checkText(Reflect.get(node, field))
    }
    if ('bind' in node) {
      const current = state[node.bind]
      if (!Object.hasOwn(state, node.bind)) throw new ProtocolError('Missing binding ' + node.bind)
      if (node.type === 'slider' || node.type === 'number') {
        const slider = node.type === 'slider'
        const min = node.min === undefined ? (slider ? 0 : -Infinity) : number(node.min, 'min')
        const max = node.max === undefined ? (slider ? 100 : Infinity) : number(node.max, 'max')
        const step = number(node.step ?? 1, 'step')
        if (min >= max || step <= 0) throw new ProtocolError(node.bind + ' requires min < max and step > 0')
        if (typeof current !== 'number' || current < min || current > max) {
          throw new ProtocolError(node.bind + ' must be a number in range')
        }
        const ticks = (current - min) / step
        if (slider && (!Number.isFinite(ticks) || Math.abs(ticks - Math.round(ticks)) > 1e-7)) {
          throw new ProtocolError(node.bind + ' initial value does not match step')
        }
      } else if ('options' in node) {
        if (!node.options.some(item => item.value === String(current))) throw new ProtocolError(node.bind + ' is not an option')
        node.options.forEach(item => checkText(item.label))
      } else if (typeof current !== (node.type === 'input' ? 'string' : 'boolean')) {
        throw new ProtocolError('Incorrect type for ' + node.bind)
      }
    }
    switch (node.type) {
      case 'metric':
        checkText(node.value)
        break
      case 'progress':
        number(node.value, 'value')
        if (number(node.max ?? 100, 'max') <= 0) throw new ProtocolError('max must be positive')
        break
      case 'chart': {
        const min = node.min === undefined ? -Infinity : number(node.min, 'min')
        const max = node.max === undefined ? Infinity : number(node.max, 'max')
        if (min >= max) throw new ProtocolError('Chart requires min < max')
        node.labels.forEach(checkText)
        for (const series of node.series) {
          checkText(series.label)
          if (series.data.length !== node.labels.length) throw new ProtocolError('Chart labels and data must align')
          series.data.forEach(item => number(item, 'data'))
        }
        break
      }
      case 'table':
        node.columns.forEach(checkText)
        node.rows.forEach(row => row.forEach(checkText))
        break
      case 'checklist':
        for (const item of node.items) {
          checkText(item.text)
          checkText(item.detail)
          if (item.bind && typeof state[item.bind] !== 'boolean') throw new ProtocolError(item.bind + ' must be boolean')
          if (!item.bind) checkText(item.checked)
        }
        break
      case 'button':
        if (!node.action) throw new ProtocolError('Button requires an action')
        for (const [key, value] of Object.entries(planAction(node.action, state).updates)) {
          if (!Object.hasOwn(state, key) || typeof state[key] !== typeof value) {
            throw new ProtocolError('Invalid action target or value: ' + key)
          }
        }
        break
    }
  }

  function walk(nodes: UiNode[], path: string) {
    nodes.forEach((node, index) => {
      const here = path + '[' + index + ']'
      try {
        if (node.when !== undefined) {
          if (!node.when.includes('{{')) throw new ProtocolError('when requires {{expression}}')
          if (!evalBoolean(node.when, state)) return
        }
        visit(node)
      } catch (error) {
        throw new ProtocolError(here + ' (' + node.type + '): ' + (error instanceof Error ? error.message : String(error)))
      }
      if ('children' in node) walk(node.children, here + '.children')
    })
  }
  checkText(spec.title)
  walk(spec.elements, 'elements')
}
