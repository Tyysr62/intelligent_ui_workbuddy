import bill from '../examples/bill-split.json' with { type: 'json' }
import evening from '../examples/study-plan.json' with { type: 'json' }
import { ProtocolError } from './validate.ts'

export const presets = { 'bill.v1': bill, 'evening.v1': evening }

export function expandPreset(args: Record<string, unknown>) {
  const name = args.preset
  if (name !== 'bill.v1' && name !== 'evening.v1') throw new ProtocolError('Unknown preset')
  if (Object.keys(args).some(key => key !== 'preset' && key !== 'state')) {
    throw new ProtocolError('Use only preset and state, or use spec for custom cards')
  }
  const template = presets[name]
  if (!('state' in args)) return template
  const state = args.state
  if (!state || typeof state !== 'object' || Array.isArray(state) ||
      Object.keys(state).length !== Object.keys(template.state).length ||
      !Object.keys(template.state).every(key => Object.hasOwn(state, key))) {
    throw new ProtocolError('Expected state keys: ' + Object.keys(template.state).join(', '))
  }
  if (name === 'bill.v1') {
    const { bill, people, tip } = state as Record<string, unknown>
    // Guard the maximum tip and the formatter's three-digit rounding step.
    if (typeof bill !== 'number' || bill < 0 || !Number.isFinite(bill * 1.3 * 1000) ||
        typeof people !== 'number' || !Number.isInteger(people) || people < 1 || people > 12 ||
        typeof tip !== 'number' || !Number.isInteger(tip) || tip < 0 || tip > 30) {
      throw new ProtocolError('Expected bill >= 0, integer people 1..12 and integer tip 0..30')
    }
  } else if (Object.values(state).some(value => typeof value !== 'boolean')) {
    throw new ProtocolError('Expected boolean study selections')
  }
  return { ...template, state }
}
