import React from 'react'
import type { Primitive, UiSpec } from './protocol.ts'
import { collectInitialState } from './validate.ts'
import { SpecView, type NodeContext } from './components.tsx'
import { ErrorBoundary, ErrorCard } from './ErrorBoundary.tsx'

interface SpecBoardProps {
  specs: UiSpec[]
  errors?: string[]
  t: (key: string) => string
}

export function SpecBoard({ specs, errors = [], t }: SpecBoardProps): React.ReactElement {
  const [overrides, setOverrides] = React.useState<Record<string, Primitive>>({})
  const rawSpecs = React.useMemo(() => specs.map(spec => JSON.stringify(spec)), [specs])
  const initial = React.useMemo(() => collectInitialState(specs), [specs])

  const setValue = React.useCallback((key: string, value: Primitive) => {
    setOverrides((prev) => ({ ...prev, [key]: value }))
  }, [])
  const reset = React.useCallback(() => {
    setOverrides({})
  }, [])

  const state: Record<string, unknown> = { ...initial, ...overrides }
  const context: NodeContext = { state, setValue, reset, t }

  return (
    <div className="iui-root iui-widget-root" data-intelligent-ui="widget">
      {errors.map((message, index) => (
        <ErrorCard key={'err-' + index} title={t('unavailable')} detail={message} rawLabel={t('raw')} />
      ))}
      {specs.map((spec, index) => {
        const raw = rawSpecs[index]
        return (
          <ErrorBoundary
            key={index + ':' + spec.title}
            resetKey={raw}
            title={t('renderFailed')}
            raw={raw}
            rawLabel={t('raw')}
          >
            <SpecView spec={spec} ctx={context} />
          </ErrorBoundary>
        )
      })}
    </div>
  )
}
