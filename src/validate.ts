import {
  LIMITS,
  PROTOCOL_VERSION,
  type ButtonAction,
  type ChartSeries,
  type ChecklistItem,
  type Expr,
  type OptionItem,
  type Primitive,
  type TextSize,
  type Tone,
  type UiNode,
  type UiSpec,
} from './protocol.ts'

export class ProtocolError extends Error {}

type Obj = Record<string, unknown>

const BIND_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/
const TONES = new Set<Tone>(['neutral', 'good', 'warn', 'bad', 'info'])
const TEXT_SIZES = new Set<TextSize>(['sm', 'md', 'lg'])

function expectObject(value: unknown, path: string): Obj {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ProtocolError(path + ' must be an object')
  }
  return value as Obj
}

function textValue(value: unknown, path: string): string {
  if (typeof value !== 'string') throw new ProtocolError(path + ' must be a string')
  if (value.length > LIMITS.string) throw new ProtocolError(path + ' is too long')
  return value
}

function optText(value: unknown, path: string): string | undefined {
  if (value === undefined || value === null) return undefined
  return textValue(value, path)
}

function optNumber(value: unknown, path: string): number | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ProtocolError(path + ' must be a finite number')
  }
  return value
}

function optInt(value: unknown, path: string, min: number, max: number): number | undefined {
  const number = optNumber(value, path)
  if (number === undefined) return undefined
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new ProtocolError(path + ' must be an integer from ' + min + ' to ' + max)
  }
  return number
}

function optBool(value: unknown, path: string): boolean | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'boolean') throw new ProtocolError(path + ' must be a boolean')
  return value
}

function optTone(value: unknown, path: string): Tone | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string' || !TONES.has(value as Tone)) {
    throw new ProtocolError(path + ' must be neutral, good, warn, bad or info')
  }
  return value as Tone
}

function exprValue(value: unknown, path: string): Expr {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new ProtocolError(path + ' must be finite')
    return value
  }
  if (typeof value === 'boolean') return value
  if (typeof value === 'string') {
    return textValue(value, path)
  }
  throw new ProtocolError(path + ' must be a number, boolean or string expression')
}

function bindName(value: unknown, path: string): string {
  if (typeof value !== 'string' || value === '__proto__' || !BIND_NAME.test(value)) {
    throw new ProtocolError(path + ' must be a state key (letters, digits, underscore)')
  }
  return value
}

function whenValue(props: Obj, path: string): string | undefined {
  const when = optText(props.when, path + '.when')
  if (when !== undefined && when.length > LIMITS.expressionChars) {
    throw new ProtocolError(path + '.when is too long')
  }
  return when
}

function optionsValue(value: unknown, path: string): OptionItem[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > LIMITS.options) {
    throw new ProtocolError(path + ' must contain 1 to ' + LIMITS.options + ' options')
  }
  return value.map((item, index) => {
    const itemPath = path + '[' + index + ']'
    if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') {
      const label = String(item).slice(0, 200)
      if (!label) throw new ProtocolError(itemPath + ' must not be empty')
      return { label, value: label }
    }
    const record = expectObject(item, itemPath)
    const rawValue = record.value
    if (typeof rawValue !== 'string' && typeof rawValue !== 'number' && typeof rawValue !== 'boolean') {
      throw new ProtocolError(itemPath + '.value must be a string, number or boolean')
    }
    const optionValue = String(rawValue)
    if (!optionValue || optionValue.length > 200) throw new ProtocolError(itemPath + '.value is invalid')
    const label = optText(record.label, itemPath + '.label') ?? optionValue
    return { label, value: optionValue }
  })
}

function chartSeriesValue(props: Obj, path: string): ChartSeries[] {
  const rawSeries = props.series
  let series: Obj[]
  if (Array.isArray(rawSeries)) {
    series = rawSeries.map((item, index) => expectObject(item, path + '.series[' + index + ']'))
  } else if (Array.isArray(props.data)) {
    series = [{ data: props.data, ...(props.name !== undefined ? { label: props.name } : {}) }]
  } else {
    throw new ProtocolError(path + ' must provide series or data')
  }
  if (series.length < 1 || series.length > LIMITS.chartSeries) {
    throw new ProtocolError(path + '.series must contain 1 to ' + LIMITS.chartSeries + ' series')
  }
  return series.map((item, index) => {
    const itemPath = path + '.series[' + index + ']'
    const data = item.data
    if (!Array.isArray(data) || data.length < 1 || data.length > LIMITS.chartPoints) {
      throw new ProtocolError(itemPath + '.data must contain 1 to ' + LIMITS.chartPoints + ' values')
    }
    return {
      ...(optText(item.label, itemPath + '.label') !== undefined
        ? { label: optText(item.label, itemPath + '.label') }
        : {}),
      data: data.map((cell, cellIndex) => exprValue(cell, itemPath + '.data[' + cellIndex + ']')),
    }
  })
}

function actionValue(value: unknown, path: string): ButtonAction | undefined {
  if (value === undefined || value === null) return undefined
  const record = expectObject(value, path)
  const action: ButtonAction = {}
  if (record.set !== undefined) {
    const rawSet = expectObject(record.set, path + '.set')
    if (Object.keys(rawSet).length > LIMITS.stateKeys) throw new ProtocolError(path + '.set has too many keys')
    const set: Record<string, Primitive> = {}
    for (const [key, raw] of Object.entries(rawSet)) {
      bindName(key, path + '.set key')
      set[key] = exprValue(raw, path + '.set.' + key)
    }
    action.set = set
  }
  if (record.toggle !== undefined) {
    const rawToggle = Array.isArray(record.toggle) ? record.toggle : [record.toggle]
    if (rawToggle.length > 16) throw new ProtocolError(path + '.toggle has too many keys')
    action.toggle = rawToggle.map((key, index) => bindName(key, path + '.toggle[' + index + ']')) as
      | string
      | string[]
    if (!Array.isArray(record.toggle) && (action.toggle as string[]).length === 1) {
      action.toggle = (action.toggle as string[])[0]!
    }
  }
  if (record.reset !== undefined) action.reset = optBool(record.reset, path + '.reset')
  return Object.keys(action).length ? action : undefined
}

interface Counter {
  nodes: number
}

function normalizeNode(raw: unknown, path: string, depth: number, counter: Counter): UiNode {
  if (depth > LIMITS.depth) throw new ProtocolError(path + ' is nested too deeply')
  counter.nodes += 1
  if (counter.nodes > LIMITS.nodes) throw new ProtocolError(path + ': too many elements')

  const props = expectObject(raw, path)
  const type = props.type
  if (typeof type !== 'string') throw new ProtocolError(path + '.type must be a string')
  const when = whenValue(props, path)
  const base = when ? { when } : {}

  const childrenValue = (): UiNode[] => {
    const children = props.children
    if (!Array.isArray(children)) throw new ProtocolError(path + '.children must be an array')
    if (children.length > LIMITS.nodes) throw new ProtocolError(path + '.children has too many items')
    return children.map((child, index) =>
      normalizeNode(child, path + '.children[' + index + ']', depth + 1, counter),
    )
  }

  switch (type) {
    case 'stack':
      return {
        ...base,
        type,
        ...(optNumber(props.gap, path + '.gap') !== undefined ? { gap: optNumber(props.gap, path + '.gap') } : {}),
        children: childrenValue(),
      }
    case 'row': {
      const align = props.align
      if (align !== undefined && !['start', 'center', 'end', 'stretch'].includes(String(align))) {
        throw new ProtocolError(path + '.align is invalid')
      }
      const justify = props.justify
      if (justify !== undefined && !['start', 'center', 'end', 'between'].includes(String(justify))) {
        throw new ProtocolError(path + '.justify is invalid')
      }
      return {
        ...base,
        type,
        ...(optNumber(props.gap, path + '.gap') !== undefined ? { gap: optNumber(props.gap, path + '.gap') } : {}),
        ...(align !== undefined ? { align: align as 'start' | 'center' | 'end' | 'stretch' } : {}),
        ...(justify !== undefined ? { justify: justify as 'start' | 'center' | 'end' | 'between' } : {}),
        ...(optBool(props.wrap, path + '.wrap') !== undefined ? { wrap: optBool(props.wrap, path + '.wrap') } : {}),
        children: childrenValue(),
      }
    }
    case 'grid':
      return {
        ...base,
        type,
        ...(optNumber(props.min, path + '.min') !== undefined ? { min: optNumber(props.min, path + '.min') } : {}),
        ...(optInt(props.cols, path + '.cols', 1, 6) !== undefined
          ? { cols: optInt(props.cols, path + '.cols', 1, 6) }
          : {}),
        ...(optNumber(props.gap, path + '.gap') !== undefined ? { gap: optNumber(props.gap, path + '.gap') } : {}),
        children: childrenValue(),
      }
    case 'card':
      return {
        ...base,
        type,
        ...(optText(props.title, path + '.title') !== undefined ? { title: optText(props.title, path + '.title') } : {}),
        ...(optText(props.subtitle, path + '.subtitle') !== undefined
          ? { subtitle: optText(props.subtitle, path + '.subtitle') }
          : {}),
        ...(optTone(props.tone, path + '.tone') !== undefined ? { tone: optTone(props.tone, path + '.tone') } : {}),
        children: childrenValue(),
      }
    case 'heading': {
      const level = optInt(props.level, path + '.level', 1, 4) ?? 2
      return { ...base, type, text: textValue(props.text, path + '.text'), level: level as 1 | 2 | 3 | 4 }
    }
    case 'text': {
      const size = props.size
      if (size !== undefined && (typeof size !== 'string' || !TEXT_SIZES.has(size as TextSize))) {
        throw new ProtocolError(path + '.size must be sm, md or lg')
      }
      return {
        ...base,
        type,
        text: textValue(props.text, path + '.text'),
        ...(optTone(props.tone, path + '.tone') !== undefined ? { tone: optTone(props.tone, path + '.tone') } : {}),
        ...(size !== undefined ? { size: size as TextSize } : {}),
      }
    }
    case 'metric':
      return {
        ...base,
        type,
        ...(optText(props.label, path + '.label') !== undefined ? { label: optText(props.label, path + '.label') } : {}),
        value: exprValue(props.value, path + '.value'),
        ...(optText(props.unit, path + '.unit') !== undefined ? { unit: optText(props.unit, path + '.unit') } : {}),
        ...(optText(props.hint, path + '.hint') !== undefined ? { hint: optText(props.hint, path + '.hint') } : {}),
        ...(optTone(props.tone, path + '.tone') !== undefined ? { tone: optTone(props.tone, path + '.tone') } : {}),
        ...(optBool(props.large, path + '.large') !== undefined ? { large: optBool(props.large, path + '.large') } : {}),
      }
    case 'badge':
      return {
        ...base,
        type,
        text: textValue(props.text, path + '.text'),
        ...(optTone(props.tone, path + '.tone') !== undefined ? { tone: optTone(props.tone, path + '.tone') } : {}),
      }
    case 'progress':
      return {
        ...base,
        type,
        value: exprValue(props.value, path + '.value'),
        ...(props.max !== undefined ? { max: exprValue(props.max, path + '.max') } : {}),
        ...(optText(props.label, path + '.label') !== undefined ? { label: optText(props.label, path + '.label') } : {}),
        ...(optBool(props.showValue, path + '.showValue') !== undefined
          ? { showValue: optBool(props.showValue, path + '.showValue') }
          : {}),
        ...(optTone(props.tone, path + '.tone') !== undefined ? { tone: optTone(props.tone, path + '.tone') } : {}),
      }
    case 'divider':
      return { ...base, type }
    case 'spacer':
      return {
        ...base,
        type,
        ...(optNumber(props.size, path + '.size') !== undefined ? { size: optNumber(props.size, path + '.size') } : {}),
      }
    case 'callout':
      return {
        ...base,
        type,
        ...(optTone(props.tone, path + '.tone') !== undefined ? { tone: optTone(props.tone, path + '.tone') } : {}),
        ...(optText(props.title, path + '.title') !== undefined ? { title: optText(props.title, path + '.title') } : {}),
        ...(optText(props.text, path + '.text') !== undefined ? { text: optText(props.text, path + '.text') } : {}),
      }
    case 'table': {
      const columnsRaw = props.columns
      if (!Array.isArray(columnsRaw) || columnsRaw.length < 1 || columnsRaw.length > LIMITS.tableColumns) {
        throw new ProtocolError(path + '.columns must contain 1 to ' + LIMITS.tableColumns + ' columns')
      }
      const columns = columnsRaw.map((column, index) => textValue(column, path + '.columns[' + index + ']'))
      const rowsRaw = props.rows
      if (!Array.isArray(rowsRaw) || rowsRaw.length > LIMITS.tableRows) {
        throw new ProtocolError(path + '.rows must contain at most ' + LIMITS.tableRows + ' rows')
      }
      const rows = rowsRaw.map((row, rowIndex) => {
        const rowPath = path + '.rows[' + rowIndex + ']'
        if (!Array.isArray(row) || row.length !== columns.length) {
          throw new ProtocolError(rowPath + ' must have ' + columns.length + ' cells')
        }
        return row.map((cell, cellIndex) => exprValue(cell, rowPath + '[' + cellIndex + ']'))
      })
      return {
        ...base,
        type,
        columns,
        rows,
        ...(optBool(props.compact, path + '.compact') !== undefined
          ? { compact: optBool(props.compact, path + '.compact') }
          : {}),
      }
    }
    case 'chart': {
      const kind = props.kind === undefined ? 'bar' : props.kind
      if (kind !== 'bar' && kind !== 'line') throw new ProtocolError(path + '.kind must be bar or line')
      const labelsRaw = props.labels
      if (!Array.isArray(labelsRaw) || labelsRaw.length < 1 || labelsRaw.length > LIMITS.chartPoints) {
        throw new ProtocolError(path + '.labels must contain 1 to ' + LIMITS.chartPoints + ' labels')
      }
      const labels = labelsRaw.map((label, index) => exprValue(label, path + '.labels[' + index + ']'))
      return {
        ...base,
        type,
        kind,
        labels,
        series: chartSeriesValue(props, path),
        ...(optText(props.unit, path + '.unit') !== undefined ? { unit: optText(props.unit, path + '.unit') } : {}),
        ...(optInt(props.height, path + '.height', 80, 480) !== undefined
          ? { height: optInt(props.height, path + '.height', 80, 480) }
          : {}),
        ...(props.min !== undefined ? { min: exprValue(props.min, path + '.min') } : {}),
        ...(props.max !== undefined ? { max: exprValue(props.max, path + '.max') } : {}),
        ...(optBool(props.showValues, path + '.showValues') !== undefined
          ? { showValues: optBool(props.showValues, path + '.showValues') }
          : {}),
      }
    }
    case 'checklist': {
      const itemsRaw = props.items
      if (!Array.isArray(itemsRaw) || itemsRaw.length < 1 || itemsRaw.length > LIMITS.checklistItems) {
        throw new ProtocolError(path + '.items must contain 1 to ' + LIMITS.checklistItems + ' items')
      }
      const items: ChecklistItem[] = itemsRaw.map((item, index) => {
        const itemPath = path + '.items[' + index + ']'
        if (typeof item === 'string') return { text: textValue(item, itemPath) }
        const record = expectObject(item, itemPath)
        const bind = record.bind === undefined ? undefined : bindName(record.bind, itemPath + '.bind')
        const checked = record.checked
        if (checked !== undefined && typeof checked !== 'boolean' && typeof checked !== 'string') {
          throw new ProtocolError(itemPath + '.checked must be a boolean or expression')
        }
        const initial = optBool(record.initial, itemPath + '.initial')
        return {
          text: textValue(record.text, itemPath + '.text'),
          ...(optText(record.detail, itemPath + '.detail') !== undefined
            ? { detail: optText(record.detail, itemPath + '.detail') }
            : {}),
          ...(bind !== undefined ? { bind } : {}),
          ...(checked !== undefined ? { checked: checked as boolean | string } : {}),
          ...(initial !== undefined ? { initial } : {}),
        }
      })
      return { ...base, type, items }
    }
    case 'slider':
    case 'number': {
      const initial = optNumber(props.initial, path + '.initial')
      return {
        ...base,
        type,
        bind: bindName(props.bind, path + '.bind'),
        ...(optText(props.label, path + '.label') !== undefined ? { label: optText(props.label, path + '.label') } : {}),
        ...(props.min !== undefined ? { min: exprValue(props.min, path + '.min') } : {}),
        ...(props.max !== undefined ? { max: exprValue(props.max, path + '.max') } : {}),
        ...(props.step !== undefined ? { step: exprValue(props.step, path + '.step') } : {}),
        ...(optText(props.unit, path + '.unit') !== undefined ? { unit: optText(props.unit, path + '.unit') } : {}),
        ...(initial !== undefined ? { initial } : {}),
        ...(optText(props.hint, path + '.hint') !== undefined ? { hint: optText(props.hint, path + '.hint') } : {}),
      }
    }
    case 'input': {
      const rows = optInt(props.rows, path + '.rows', 2, 12)
      return {
        ...base,
        type,
        bind: bindName(props.bind, path + '.bind'),
        ...(optText(props.label, path + '.label') !== undefined ? { label: optText(props.label, path + '.label') } : {}),
        ...(optText(props.placeholder, path + '.placeholder') !== undefined
          ? { placeholder: optText(props.placeholder, path + '.placeholder') }
          : {}),
        ...(optText(props.initial, path + '.initial') !== undefined
          ? { initial: optText(props.initial, path + '.initial') }
          : {}),
        ...(optBool(props.multiline, path + '.multiline') !== undefined
          ? { multiline: optBool(props.multiline, path + '.multiline') }
          : {}),
        ...(rows !== undefined ? { rows } : {}),
        ...(optText(props.hint, path + '.hint') !== undefined ? { hint: optText(props.hint, path + '.hint') } : {}),
      }
    }
    case 'select':
    case 'tabs':
      return {
        ...base,
        type,
        bind: bindName(props.bind, path + '.bind'),
        options: optionsValue(props.options, path + '.options'),
        ...(optText(props.label, path + '.label') !== undefined ? { label: optText(props.label, path + '.label') } : {}),
        ...(optText(props.initial, path + '.initial') !== undefined
          ? { initial: optText(props.initial, path + '.initial') }
          : {}),
        ...(optText(props.hint, path + '.hint') !== undefined ? { hint: optText(props.hint, path + '.hint') } : {}),
      }
    case 'switch':
    case 'checkbox':
      return {
        ...base,
        type,
        bind: bindName(props.bind, path + '.bind'),
        ...(optText(props.label, path + '.label') !== undefined ? { label: optText(props.label, path + '.label') } : {}),
        ...(optBool(props.initial, path + '.initial') !== undefined
          ? { initial: optBool(props.initial, path + '.initial') }
          : {}),
        ...(optText(props.hint, path + '.hint') !== undefined ? { hint: optText(props.hint, path + '.hint') } : {}),
      }
    case 'button': {
      const variant = props.variant
      if (variant !== undefined && variant !== 'primary' && variant !== 'subtle') {
        throw new ProtocolError(path + '.variant must be primary or subtle')
      }
      const action = actionValue(props.action, path + '.action')
      return {
        ...base,
        type,
        label: textValue(props.label, path + '.label'),
        ...(variant !== undefined ? { variant: variant as 'primary' | 'subtle' } : {}),
        ...(action ? { action } : {}),
      }
    }
    default:
      throw new ProtocolError(path + ': unsupported element type "' + type + '"')
  }
}

function stateValue(value: unknown, path: string): Primitive {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new ProtocolError(path + ' must be finite')
    return value
  }
  if (typeof value === 'string') return value.length <= LIMITS.string ? value : textValue(value, path)
  throw new ProtocolError(path + ' must be a string, number or boolean')
}

// Compile the compact form into ordinary nodes before applying all UiSpec limits.
function autoLayout(record: Obj): unknown[] {
  const only = (obj: Obj, keys: string[], path: string) => {
    for (const key of Object.keys(obj)) {
      if (!keys.includes(key)) throw new ProtocolError(path + '.' + key + ' is not supported in compact mode')
    }
  }
  only(record, ['version', 'title', 'inputs', 'metrics', 'note'], 'spec')
  const inputs = Object.entries(expectObject(record.inputs, 'inputs'))
  const metrics = Object.entries(expectObject(record.metrics, 'metrics'))
  if (!inputs.length || inputs.length > LIMITS.stateKeys || !metrics.length ||
      inputs.length + metrics.length + 3 + Number(record.note !== undefined) > LIMITS.nodes) {
    throw new ProtocolError('Expected nonempty inputs and metrics within spec limits')
  }
  const controls = inputs.map(([bind, raw]) => {
    const path = 'inputs.' + bind
    if (['Math', 'PI', 'E', 'true', 'false', 'null'].includes(bind)) throw new ProtocolError(path + ' is reserved')
    const field = typeof raw === 'number' ? { initial: raw } : expectObject(raw, path)
    only(field, ['initial', 'label', 'min', 'max', 'step', 'unit'], path)
    for (const key of ['initial', 'min', 'max', 'step']) {
      if (key === 'initial' || key in field) {
        if (!Number.isFinite(field[key])) throw new ProtocolError(path + '.' + key + ' must be numeric')
      }
    }
    const slider = field.min !== undefined && field.max !== undefined
    return { label: bind, ...field, bind, type: slider ? 'slider' : 'number' }
  })
  const results = metrics.map(([label, value], index) => {
    if (!label.trim() || typeof value !== 'string' || !value.includes('{{')) {
      throw new ProtocolError('metrics.' + label + ' requires a label and {{expression}}')
    }
    return { type: 'metric', label, value, large: index === 0 }
  })
  return [
    { type: 'grid', min: 170, children: controls },
    { type: 'grid', min: 150, children: results },
    ...(record.note === undefined ? [] : [{ type: 'callout', text: textValue(record.note, 'note') }]),
    { type: 'button', label: '重置', variant: 'subtle', action: { reset: true } },
  ]
}

export function normalizeSpec(raw: unknown): UiSpec {
  const record = expectObject(raw, 'spec')
  const version = record.version === undefined ? PROTOCOL_VERSION : record.version
  if (version !== PROTOCOL_VERSION) throw new ProtocolError('Unsupported version: ' + String(version))
  const title = optText(record.title, 'title')
  const state: Record<string, Primitive> = {}
  if (record.state !== undefined) {
    const rawState = expectObject(record.state, 'state')
    const entries = Object.entries(rawState)
    if (entries.length > LIMITS.stateKeys) throw new ProtocolError('state has too many keys')
    for (const [key, value] of entries) {
      bindName(key, 'state key')
      state[key] = stateValue(value, 'state.' + key)
    }
  }
  const elementsRaw = 'inputs' in record || 'metrics' in record ? autoLayout(record) : record.elements
  if (!Array.isArray(elementsRaw) || elementsRaw.length < 1 || elementsRaw.length > LIMITS.nodes) {
    throw new ProtocolError('elements must contain 1 to ' + LIMITS.nodes + ' elements')
  }
  const counter: Counter = { nodes: 0 }
  const elements = elementsRaw.map((node, index) =>
    normalizeNode(node, 'elements[' + index + ']', 1, counter),
  )
  return { version: 1, ...(title !== undefined ? { title } : {}), state, elements }
}

function defaultForNode(node: UiNode): { key: string; value: Primitive } | undefined {
  switch (node.type) {
    case 'slider':
    case 'number':
      return { key: node.bind, value: node.initial ?? Math.max(
        typeof node.min === 'number' ? node.min : -Infinity,
        Math.min(0, typeof node.max === 'number' ? node.max : Infinity),
      ) }
    case 'input':
      return { key: node.bind, value: node.initial ?? '' }
    case 'select':
    case 'tabs':
      return { key: node.bind, value: node.initial ?? node.options[0]?.value ?? '' }
    case 'switch':
    case 'checkbox':
      return { key: node.bind, value: node.initial ?? false }
    default:
      return undefined
  }
}

function walkNodes(nodes: UiNode[], visit: (node: UiNode) => void): void {
  for (const node of nodes) {
    visit(node)
    switch (node.type) {
      case 'stack':
      case 'row':
      case 'grid':
      case 'card':
        walkNodes(node.children, visit)
        break
      case 'checklist':
        for (const item of node.items) {
          if (item.bind) visit({ type: 'checkbox', bind: item.bind, ...(item.initial !== undefined ? { initial: item.initial } : {}) })
        }
        break
      default:
        break
    }
  }
}

export function collectInitialState(specs: UiSpec[]): Record<string, Primitive> {
  const initial: Record<string, Primitive> = {}
  const add = (key: string, value: Primitive) => {
    if (Object.prototype.hasOwnProperty.call(initial, key)) return
    if (Object.keys(initial).length >= LIMITS.stateKeys) return
    initial[key] = value
  }
  for (const spec of specs) {
    for (const [key, value] of Object.entries(spec.state)) add(key, value)
    walkNodes(spec.elements, node => {
      const found = defaultForNode(node)
      if (found) add(found.key, found.value)
    })
  }
  return initial
}
