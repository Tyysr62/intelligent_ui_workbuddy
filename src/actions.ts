import { LIMITS, type ButtonAction, type Primitive } from './protocol.ts'
import { evalDynamic, formatValue, truthy, type Scope } from './expression.ts'

interface PlannedAction {
  reset: boolean
  updates: Record<string, Primitive>
}

function toPrimitive(value: unknown): Primitive {
  if (typeof value === 'boolean' || typeof value === 'number') return value
  if (typeof value === 'string') return value
  return formatValue(value)
}

export function planAction(action: ButtonAction | undefined, state: Scope): PlannedAction {
  const updates: Record<string, Primitive> = {}
  if (!action) return { reset: false, updates }
  if (action.reset) return { reset: true, updates }
  const next: Record<string, unknown> = { ...state }
  if (action.set) {
    for (const [key, raw] of Object.entries(action.set)) {
      const value = toPrimitive(evalDynamic(raw, next))
      if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('Non-finite action value')
      if (typeof value === 'string' && value.length > LIMITS.string) throw new Error('Action value too long')
      updates[key] = value
      next[key] = value
    }
  }
  if (action.toggle) {
    const keys = Array.isArray(action.toggle) ? action.toggle : [action.toggle]
    for (const key of keys) {
      const value = !truthy(next[key])
      updates[key] = value
      next[key] = value
    }
  }
  return { reset: false, updates }
}
