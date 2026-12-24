import React from 'react'
import type { Primitive, Tone, UiNode, UiSpec } from './protocol.ts'
import { evalBoolean, evalDynamic, evalNumber, evalText, formatNumber, formatValue } from './expression.ts'
import { planAction } from './actions.ts'

export interface NodeContext {
  state: Record<string, unknown>
  setValue: (key: string, value: Primitive) => void
  reset: () => void
  t: (key: string) => string
}

function toneClass(tone?: Tone): string {
  return tone && tone !== 'neutral' ? ' iui-tone-' + tone : ''
}

function sizeClass(size?: string): string {
  return size === 'sm' ? ' iui-text-sm' : size === 'lg' ? ' iui-text-lg' : ''
}

function readNumber(state: Record<string, unknown>, key: string, fallback: number): number {
  const value = state[key]
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'boolean') return value ? 1 : 0
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return fallback
}

function formatResolved(value: unknown): string {
  return typeof value === 'number' ? formatNumber(value) : formatValue(value)
}

function clampNumber(value: number, min?: number, max?: number): number {
  let next = value
  if (min !== undefined && next < min) next = min
  if (max !== undefined && next > max) next = max
  return next
}

function SliderNode({ node, ctx }: { node: Extract<UiNode, { type: 'slider' }>; ctx: NodeContext }): React.ReactElement {
  const min = evalNumber(node.min ?? 0, ctx.state, 0)
  const rawMax = evalNumber(node.max ?? 100, ctx.state, 100)
  const max = rawMax > min ? rawMax : min + 1
  const rawStep = evalNumber(node.step ?? 1, ctx.state, 1)
  const step = rawStep > 0 ? rawStep : 1
  const fallback = clampNumber(node.initial ?? min, min, max)
  const current = clampNumber(readNumber(ctx.state, node.bind, fallback), min, max)
  const label = evalText(node.label, ctx.state)
  const unit = evalText(node.unit, ctx.state)
  const hint = evalText(node.hint, ctx.state)
  return (
    <div className="iui-field">
      <div className="iui-field-head">
        <span className="iui-label">{label || node.bind}</span>
        <span className="iui-readout">{formatNumber(current) + (unit ? ' ' + unit : '')}</span>
      </div>
      <input
        type="range"
        className="iui-range"
        aria-label={label || node.bind}
        min={min}
        max={max}
        step={step}
        value={current}
        onChange={(event) => ctx.setValue(node.bind, Number(event.target.value))}
      />
      {hint ? <span className="iui-hint">{hint}</span> : null}
    </div>
  )
}

function NumberNode({ node, ctx }: { node: Extract<UiNode, { type: 'number' }>; ctx: NodeContext }): React.ReactElement {
  const min = node.min !== undefined ? evalNumber(node.min, ctx.state) : undefined
  const max = node.max !== undefined ? evalNumber(node.max, ctx.state) : undefined
  const step = node.step !== undefined ? evalNumber(node.step, ctx.state) : undefined
  const fallback = clampNumber(node.initial ?? min ?? 0, min, max)
  const current = readNumber(ctx.state, node.bind, fallback)
  const [draft, setDraft] = React.useState<string | null>(null)
  const label = evalText(node.label, ctx.state)
  const unit = evalText(node.unit, ctx.state)
  const hint = evalText(node.hint, ctx.state)
  React.useEffect(() => {
    setDraft(null)
  }, [node.bind])
  const commit = (value: string) => {
    const parsed = Number(value)
    const safe = Number.isFinite(parsed) && value.trim() !== '' ? parsed : current
    ctx.setValue(node.bind, clampNumber(safe, min, max))
    setDraft(null)
  }
  return (
    <label className="iui-field">
      <span className="iui-label">{label || node.bind}</span>
      <span className="iui-input-wrap">
        <input
          type="number"
          className="iui-input"
          aria-label={label || node.bind}
          inputMode="decimal"
          value={draft ?? formatNumber(current)}
          min={min}
          max={max}
          step={step}
          onChange={(event) => {
            const raw = event.target.value
            setDraft(raw)
            const parsed = Number(raw)
            if (raw.trim() !== '' && Number.isFinite(parsed)) {
              ctx.setValue(node.bind, clampNumber(parsed, min, max))
            }
          }}
          onBlur={(event) => commit(event.target.value)}
        />
        {unit ? <span className="iui-input-unit">{unit}</span> : null}
      </span>
      {hint ? <span className="iui-hint">{hint}</span> : null}
    </label>
  )
}

function InputNode({ node, ctx }: { node: Extract<UiNode, { type: 'input' }>; ctx: NodeContext }): React.ReactElement {
  const label = evalText(node.label, ctx.state)
  const placeholder = evalText(node.placeholder, ctx.state)
  const hint = evalText(node.hint, ctx.state)
  const value = formatValue(ctx.state[node.bind] ?? node.initial ?? '')
  const onChange = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    ctx.setValue(node.bind, event.target.value)
  return (
    <label className="iui-field">
      <span className="iui-label">{label || node.bind}</span>
      {node.multiline ? (
        <textarea
          className="iui-input"
          aria-label={label || node.bind}
          placeholder={placeholder}
          rows={node.rows ?? 3}
          value={value}
          onChange={onChange}
        />
      ) : (
        <input
          type="text"
          className="iui-input"
          aria-label={label || node.bind}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
        />
      )}
      {hint ? <span className="iui-hint">{hint}</span> : null}
    </label>
  )
}

function SelectNode({ node, ctx }: { node: Extract<UiNode, { type: 'select' }>; ctx: NodeContext }): React.ReactElement {
  const label = evalText(node.label, ctx.state)
  const hint = evalText(node.hint, ctx.state)
  const raw = ctx.state[node.bind]
  const found = node.options.find((option) => option.value === String(raw ?? ''))
  const value = found ? found.value : node.initial ?? node.options[0]?.value ?? ''
  return (
    <label className="iui-field">
      <span className="iui-label">{label || node.bind}</span>
      <select
        className="iui-select"
        aria-label={label || node.bind}
        value={value}
        onChange={(event) => ctx.setValue(node.bind, event.target.value)}
      >
        {node.options.map((option) => (
          <option key={option.value} value={option.value}>
            {evalText(option.label, ctx.state)}
          </option>
        ))}
      </select>
      {hint ? <span className="iui-hint">{hint}</span> : null}
    </label>
  )
}

function TabsNode({ node, ctx }: { node: Extract<UiNode, { type: 'tabs' }>; ctx: NodeContext }): React.ReactElement {
  const label = evalText(node.label, ctx.state)
  const hint = evalText(node.hint, ctx.state)
  const raw = ctx.state[node.bind]
  const found = node.options.find((option) => option.value === String(raw ?? ''))
  const value = found ? found.value : node.initial ?? node.options[0]?.value ?? ''
  return (
    <div className="iui-field" role="group" aria-label={label || node.bind}>
      {label ? <span className="iui-label">{label}</span> : null}
      <div className="iui-tabs">
        {node.options.map((option) => (
          <button
            key={option.value}
            type="button"
            className={'iui-tab' + (option.value === value ? ' iui-active' : '')}
            aria-pressed={option.value === value}
            onClick={() => ctx.setValue(node.bind, option.value)}
          >
            {evalText(option.label, ctx.state)}
          </button>
        ))}
      </div>
      {hint ? <span className="iui-hint">{hint}</span> : null}
    </div>
  )
}

function SwitchNode({ node, ctx }: { node: Extract<UiNode, { type: 'switch' }>; ctx: NodeContext }): React.ReactElement {
  const label = evalText(node.label, ctx.state)
  const hint = evalText(node.hint, ctx.state)
  const checked = Boolean(ctx.state[node.bind] ?? node.initial ?? false)
  return (
    <div className="iui-field">
      <label className="iui-switch">
        <input
          type="checkbox"
          className="iui-switch-input"
          aria-label={label || node.bind}
          checked={checked}
          onChange={(event) => ctx.setValue(node.bind, event.target.checked)}
        />
        <span>{label || node.bind}</span>
      </label>
      {hint ? <span className="iui-hint">{hint}</span> : null}
    </div>
  )
}

function CheckboxNode({ node, ctx }: { node: Extract<UiNode, { type: 'checkbox' }>; ctx: NodeContext }): React.ReactElement {
  const label = evalText(node.label, ctx.state)
  const hint = evalText(node.hint, ctx.state)
  const checked = Boolean(ctx.state[node.bind] ?? node.initial ?? false)
  return (
    <div className="iui-field">
      <label className="iui-check">
        <input
          type="checkbox"
          aria-label={label || node.bind}
          checked={checked}
          onChange={(event) => ctx.setValue(node.bind, event.target.checked)}
        />
        <span>{label || node.bind}</span>
      </label>
      {hint ? <span className="iui-hint">{hint}</span> : null}
    </div>
  )
}

function ButtonNode({ node, ctx }: { node: Extract<UiNode, { type: 'button' }>; ctx: NodeContext }): React.ReactElement {
  const [failed, setFailed] = React.useState(false)
  const label = evalText(node.label, ctx.state) || 'Button'
  function applyAction() {
    try {
      const plan = planAction(node.action, ctx.state)
      setFailed(false)
      if (plan.reset) ctx.reset()
      else for (const [key, value] of Object.entries(plan.updates)) ctx.setValue(key, value)
    } catch {
      setFailed(true)
    }
  }
  return (
    <>
      <button
        type="button"
        className={'iui-btn' + (node.variant === 'primary' ? ' iui-btn-primary' : node.variant === 'subtle' ? ' iui-btn-subtle' : '')}
        onClick={applyAction}
      >
        {label}
      </button>
      {failed && <span role="alert">{ctx.t('actionFailed')}</span>}
    </>
  )
}

function ChartNode({ node, ctx }: { node: Extract<UiNode, { type: 'chart' }>; ctx: NodeContext }): React.ReactElement {
  const labels = node.labels.map((label) => evalText(label, ctx.state))
  const series = node.series.map((item) => ({
    label: evalText(item.label, ctx.state),
    values: labels.map((_, index) => {
      const raw = evalDynamic(item.data[index] ?? 0, ctx.state)
      const number = typeof raw === 'number' ? raw : Number(raw)
      return Number.isFinite(number) ? number : 0
    }),
  }))
  const all = series.flatMap((item) => item.values)
  const minProp = node.min !== undefined ? evalNumber(node.min, ctx.state) : undefined
  const maxProp = node.max !== undefined ? evalNumber(node.max, ctx.state) : undefined
  let min = minProp ?? Math.min(0, ...(all.length ? all : [0]))
  let max = maxProp ?? Math.max(0, ...(all.length ? all : [0]))
  if (max <= min) max = min + 1
  const width = 640
  const height = node.height ?? 160
  const padLeft = 46
  const padRight = 14
  const padTop = 16
  const padBottom = 26
  const plotW = width - padLeft - padRight
  const plotH = height - padTop - padBottom
  const count = Math.max(1, labels.length)
  const band = plotW / count
  const xAt = (index: number) => padLeft + band * (index + 0.5)
  const yAt = (value: number) => padTop + plotH * (1 - (value - min) / (max - min))
  const zero = yAt(clampNumber(0, min, max))
  const unit = evalText(node.unit, ctx.state)
  const ticks = [0, 1, 2, 3]
  const labelStep = Math.ceil(count / 8)
  const showLegend = series.length > 1 || series.some((item) => item.label)
  const showValues = node.showValues === true && count * series.length <= 24
  const chartLabel = labels.join(', ')

  const marks: React.ReactNode[] = []
  if (node.kind === 'bar') {
    const inner = band * 0.74
    const barWidth = inner / series.length
    series.forEach((item, seriesIndex) => {
      item.values.forEach((value, index) => {
        const x = padLeft + band * index + band * 0.13 + seriesIndex * barWidth
        const top = Math.min(yAt(value), zero)
        const barHeight = Math.max(1, Math.abs(yAt(value) - zero))
        marks.push(
          <rect
            key={'bar-' + seriesIndex + '-' + index}
            x={x}
            y={top}
            width={Math.max(1, barWidth - 2)}
            height={barHeight}
            rx={2}
            className={'iui-series-' + (seriesIndex % 4) + ' iui-bar'}
          />,
        )
        if (showValues) {
          marks.push(
            <text
              key={'val-' + seriesIndex + '-' + index}
              x={x + Math.max(1, barWidth - 2) / 2}
              y={Math.max(10, top - 4)}
              textAnchor="middle"
              className="iui-chart-value"
            >
              {formatNumber(value)}
            </text>,
          )
        }
      })
    })
  } else {
    series.forEach((item, seriesIndex) => {
      const points = item.values.map((value, index) => xAt(index) + ',' + yAt(value)).join(' ')
      marks.push(
        <polyline
          key={'line-' + seriesIndex}
          points={points}
          fill="none"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          className={'iui-series-' + (seriesIndex % 4) + ' iui-line'}
        />,
      )
      item.values.forEach((value, index) => {
        marks.push(
          <circle
            key={'dot-' + seriesIndex + '-' + index}
            cx={xAt(index)}
            cy={yAt(value)}
            r={3}
            className={'iui-series-' + (seriesIndex % 4) + ' iui-dot'}
          />,
        )
        if (showValues) {
          marks.push(
            <text
              key={'val-' + seriesIndex + '-' + index}
              x={xAt(index)}
              y={Math.max(10, yAt(value) - 7)}
              textAnchor="middle"
              className="iui-chart-value"
            >
              {formatNumber(value)}
            </text>,
          )
        }
      })
    })
  }

  return (
    <div className="iui-chart-wrap">
      <svg
        className="iui-chart"
        viewBox={'0 0 ' + width + ' ' + height}
        role="img"
        aria-label={chartLabel ? 'Chart: ' + chartLabel : 'Chart'}
      >
        {ticks.map((tick) => {
          const value = min + ((max - min) * tick) / 3
          const y = yAt(value)
          return (
            <g key={'tick-' + tick}>
              <line x1={padLeft} x2={width - padRight} y1={y} y2={y} className="iui-chart-grid" />
              <text x={padLeft - 6} y={y + 4} textAnchor="end" className="iui-chart-label">
                {formatNumber(Math.round(value * 100) / 100)}
              </text>
            </g>
          )
        })}
        <line x1={padLeft} x2={padLeft} y1={padTop} y2={height - padBottom} className="iui-chart-axis" />
        <line
          x1={padLeft}
          x2={width - padRight}
          y1={height - padBottom}
          y2={height - padBottom}
          className="iui-chart-axis"
        />
        {marks}
        {labels.map((label, index) =>
          index % labelStep === 0 ? (
            <text
              key={'label-' + index}
              x={xAt(index)}
              y={height - 8}
              textAnchor="middle"
              className="iui-chart-label"
            >
              {label}
            </text>
          ) : null,
        )}
      </svg>
      {showLegend ? (
        <div className="iui-chart-legend">
          {series.map((item, index) => (
            <span key={index}>
              <span className={'iui-chart-swatch iui-series-' + (index % 4) + ' iui-swatch'} />
              {item.label || 'Series ' + (index + 1)}
            </span>
          ))}
          {unit ? <span>{unit}</span> : null}
        </div>
      ) : null}
    </div>
  )
}

function TableNode({ node, ctx }: { node: Extract<UiNode, { type: 'table' }>; ctx: NodeContext }): React.ReactElement {
  const header = node.columns.map((column, index) => (
    <th key={index}>{evalText(column, ctx.state)}</th>
  ))
  return (
    <div className="iui-table-wrap">
      {node.rows.length === 0 ? (
        <div className="iui-hint" style={{ padding: 10 }}>
          {ctx.t('noData')}
        </div>
      ) : (
        <table className={'iui-table' + (node.compact ? ' iui-compact' : '')}>
          <thead>
            <tr>{header}</tr>
          </thead>
          <tbody>
            {node.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => {
                  const resolved = evalDynamic(cell, ctx.state)
                  const numeric = typeof resolved === 'number' && Number.isFinite(resolved)
                  return (
                    <td key={cellIndex} className={numeric ? 'iui-num' : undefined}>
                      {numeric ? formatNumber(resolved) : formatValue(resolved)}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function ChecklistNode({ node, ctx }: { node: Extract<UiNode, { type: 'checklist' }>; ctx: NodeContext }): React.ReactElement {
  return (
    <ul className="iui-checklist">
      {node.items.map((item, index) => {
        const text = evalText(item.text, ctx.state)
        const detail = evalText(item.detail, ctx.state)
        const interactive = Boolean(item.bind)
        const checked = interactive
          ? Boolean(ctx.state[item.bind!] ?? item.initial ?? false)
          : evalBoolean(item.checked ?? item.initial ?? false, ctx.state)
        return (
          <li key={index}>
            <label className="iui-check" style={{ width: '100%' }}>
              <input
                type="checkbox"
                checked={checked}
                aria-label={text}
                readOnly={!interactive}
                onChange={
                  interactive && item.bind
                    ? (event) => ctx.setValue(item.bind!, event.target.checked)
                    : undefined
                }
              />
              <span className="iui-check-body">
                <span className={'iui-checklist-text' + (checked ? ' iui-done' : '')}>{text}</span>
                {detail ? <span className="iui-check-detail">{detail}</span> : null}
              </span>
            </label>
          </li>
        )
      })}
    </ul>
  )
}

function NodeView({ node, ctx }: { node: UiNode; ctx: NodeContext }): React.ReactElement | null {
  if (node.when !== undefined && !evalBoolean(node.when, ctx.state)) return null
  switch (node.type) {
    case 'stack':
      return (
        <div className="iui-stack" style={{ gap: node.gap ?? 10 }}>
          {node.children.map((child, index) => (
            <NodeView key={index} node={child} ctx={ctx} />
          ))}
        </div>
      )
    case 'row': {
      const align = node.align === 'start' ? 'flex-start' : node.align === 'end' ? 'flex-end' : node.align
      const justify =
        node.justify === 'start'
          ? 'flex-start'
          : node.justify === 'end'
            ? 'flex-end'
            : node.justify === 'between'
              ? 'space-between'
              : node.justify
      return (
        <div
          className={'iui-row' + (node.wrap === false ? '' : ' iui-wrap')}
          style={{ gap: node.gap ?? 8, alignItems: align, justifyContent: justify }}
        >
          {node.children.map((child, index) => (
            <NodeView key={index} node={child} ctx={ctx} />
          ))}
        </div>
      )
    }
    case 'grid': {
      const min = Math.max(60, Math.min(400, node.min ?? 120))
      const columns = node.cols
        ? 'repeat(' + node.cols + ', minmax(0, 1fr))'
        : 'repeat(auto-fit, minmax(min(100%, ' + min + 'px), 1fr))'
      return (
        <div className="iui-grid" style={{ gap: node.gap ?? 10, gridTemplateColumns: columns }}>
          {node.children.map((child, index) => (
            <NodeView key={index} node={child} ctx={ctx} />
          ))}
        </div>
      )
    }
    case 'card':
      return (
        <div className="iui-card">
          {node.title || node.subtitle ? (
            <div className="iui-card-head">
              {node.title ? <div className="iui-card-title">{evalText(node.title, ctx.state)}</div> : null}
              {node.subtitle ? (
                <div className="iui-card-subtitle">{evalText(node.subtitle, ctx.state)}</div>
              ) : null}
            </div>
          ) : null}
          <div className="iui-stack" style={{ gap: 8 }}>
            {node.children.map((child, index) => (
              <NodeView key={index} node={child} ctx={ctx} />
            ))}
          </div>
        </div>
      )
    case 'heading':
      return (
        <div className={'iui-heading iui-heading-' + (node.level ?? 2)}>
          {evalText(node.text, ctx.state)}
        </div>
      )
    case 'text':
      return (
        <p className={'iui-text' + toneClass(node.tone) + sizeClass(node.size)}>
          {evalText(node.text, ctx.state)}
        </p>
      )
    case 'metric': {
      const resolved = evalDynamic(node.value, ctx.state)
      const display = formatResolved(resolved)
      const unit = evalText(node.unit, ctx.state)
      const hint = evalText(node.hint, ctx.state)
      const label = evalText(node.label, ctx.state)
      return (
        <div className={'iui-metric' + (node.large ? ' iui-metric-large' : '')}>
          {label ? <div className="iui-metric-label">{label}</div> : null}
          <div className={'iui-metric-value' + toneClass(node.tone)}>
            {display}
            {unit ? <span className="iui-metric-unit">{unit}</span> : null}
          </div>
          {hint ? <div className="iui-metric-hint">{hint}</div> : null}
        </div>
      )
    }
    case 'badge':
      return (
        <span className={'iui-badge' + toneClass(node.tone)}>{evalText(node.text, ctx.state)}</span>
      )
    case 'progress': {
      const max = Math.max(1e-9, evalNumber(node.max ?? 100, ctx.state, 100))
      const value = evalNumber(node.value, ctx.state, 0)
      const percent = Math.max(0, Math.min(100, (value / max) * 100))
      const label = evalText(node.label, ctx.state)
      return (
        <div className="iui-progress">
          {label || node.showValue !== false ? (
            <div className="iui-progress-head">
              <span>{label}</span>
              {node.showValue !== false ? (
                <span className="iui-readout">
                  {formatNumber(value) + ' / ' + formatNumber(max)}
                </span>
              ) : null}
            </div>
          ) : null}
          <div
            className="iui-progress-track"
            role="progressbar"
            aria-label={label || 'Progress'}
            aria-valuemin={0}
            aria-valuemax={max}
            aria-valuenow={Math.max(0, Math.min(max, value))}
          >
            <div
              className={'iui-progress-fill' + toneClass(node.tone)}
              style={{ width: percent + '%' }}
            />
          </div>
        </div>
      )
    }
    case 'divider':
      return <hr className="iui-divider" />
    case 'spacer':
      return <div style={{ height: Math.max(0, Math.min(64, node.size ?? 8)) }} aria-hidden="true" />
    case 'callout': {
      const title = evalText(node.title, ctx.state)
      const text = evalText(node.text, ctx.state)
      return (
        <div className={'iui-callout' + toneClass(node.tone)} role={node.tone === 'bad' ? 'alert' : undefined}>
          {title ? <div className="iui-callout-title">{title}</div> : null}
          {text ? <div>{text}</div> : null}
        </div>
      )
    }
    case 'table':
      return <TableNode node={node} ctx={ctx} />
    case 'chart':
      return <ChartNode node={node} ctx={ctx} />
    case 'checklist':
      return <ChecklistNode node={node} ctx={ctx} />
    case 'slider':
      return <SliderNode node={node} ctx={ctx} />
    case 'number':
      return <NumberNode node={node} ctx={ctx} />
    case 'input':
      return <InputNode node={node} ctx={ctx} />
    case 'select':
      return <SelectNode node={node} ctx={ctx} />
    case 'tabs':
      return <TabsNode node={node} ctx={ctx} />
    case 'switch':
      return <SwitchNode node={node} ctx={ctx} />
    case 'checkbox':
      return <CheckboxNode node={node} ctx={ctx} />
    case 'button':
      return <ButtonNode node={node} ctx={ctx} />
  }
}

export function SpecView({ spec, ctx }: { spec: UiSpec; ctx: NodeContext }): React.ReactElement {
  const title = evalText(spec.title, ctx.state)
  return (
    <div className="iui-block">
      {title ? <div className="iui-block-title">{title}</div> : null}
      <div className="iui-stack" style={{ gap: 10 }}>
        {spec.elements.map((node, index) => (
          <NodeView key={index} node={node} ctx={ctx} />
        ))}
      </div>
    </div>
  )
}
