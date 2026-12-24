export const PROTOCOL_VERSION = 1

export const LIMITS = {
  blocks: 6,
  nodes: 160,
  depth: 10,
  string: 2000,
  stateKeys: 64,
  tableColumns: 8,
  tableRows: 60,
  chartPoints: 40,
  chartSeries: 4,
  options: 30,
  checklistItems: 40,
  expressionChars: 400,
} as const

export type Primitive = string | number | boolean
export type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'info'
export type TextSize = 'sm' | 'md' | 'lg'

export interface OptionItem {
  label: string
  value: string
}

export interface ChartSeries {
  label?: string
  data: Array<string | number | boolean>
}

export interface ChecklistItem {
  text: string
  detail?: string
  bind?: string
  checked?: boolean | string
  initial?: boolean
}

export interface ButtonAction {
  set?: Record<string, Primitive | string>
  toggle?: string | string[]
  reset?: boolean
}

export type Expr = string | number | boolean

type NodeBase = {
  when?: string
}

export type UiNode = NodeBase &
  (
    | { type: 'stack'; gap?: number; children: UiNode[] }
    | {
        type: 'row'
        gap?: number
        align?: 'start' | 'center' | 'end' | 'stretch'
        justify?: 'start' | 'center' | 'end' | 'between'
        wrap?: boolean
        children: UiNode[]
      }
    | { type: 'grid'; min?: number; cols?: number; gap?: number; children: UiNode[] }
    | { type: 'card'; title?: string; subtitle?: string; tone?: Tone; children: UiNode[] }
    | { type: 'heading'; text: string; level?: 1 | 2 | 3 | 4 }
    | { type: 'text'; text: string; tone?: Tone; size?: TextSize }
    | { type: 'metric'; label?: string; value: Expr; unit?: string; hint?: string; tone?: Tone; large?: boolean }
    | { type: 'badge'; text: string; tone?: Tone }
    | { type: 'progress'; value: Expr; max?: Expr; label?: string; showValue?: boolean; tone?: Tone }
    | { type: 'divider' }
    | { type: 'spacer'; size?: number }
    | { type: 'callout'; tone?: Tone; title?: string; text?: string }
    | { type: 'table'; columns: string[]; rows: Expr[][]; compact?: boolean }
    | {
        type: 'chart'
        kind: 'bar' | 'line'
        labels: Expr[]
        series: ChartSeries[]
        unit?: string
        height?: number
        min?: Expr
        max?: Expr
        showValues?: boolean
      }
    | { type: 'checklist'; items: ChecklistItem[] }
    | {
        type: 'slider'
        bind: string
        label?: string
        min?: Expr
        max?: Expr
        step?: Expr
        unit?: string
        initial?: number
        hint?: string
      }
    | {
        type: 'number'
        bind: string
        label?: string
        min?: Expr
        max?: Expr
        step?: Expr
        unit?: string
        initial?: number
        hint?: string
      }
    | {
        type: 'input'
        bind: string
        label?: string
        placeholder?: string
        initial?: string
        multiline?: boolean
        rows?: number
        hint?: string
      }
    | { type: 'select'; bind: string; label?: string; options: OptionItem[]; initial?: string; hint?: string }
    | { type: 'tabs'; bind: string; label?: string; options: OptionItem[]; initial?: string; hint?: string }
    | { type: 'switch'; bind: string; label?: string; initial?: boolean; hint?: string }
    | { type: 'checkbox'; bind: string; label?: string; initial?: boolean; hint?: string }
    | { type: 'button'; label: string; variant?: 'primary' | 'subtle'; action?: ButtonAction }
  )

export interface UiSpec {
  version: 1
  title?: string
  state: Record<string, Primitive>
  elements: UiNode[]
}
