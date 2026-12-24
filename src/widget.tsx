import React from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { makeT } from './i18n.ts'
import { ErrorBoundary } from './ErrorBoundary.tsx'
import { createWidgetBridge, type HostContextPayload, type SpecPayload } from './bridge.ts'
import { SpecBoard } from './SpecBoard.tsx'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function applyHostContext(context: HostContextPayload): void {
  const root = document.documentElement
  if (context.theme === 'dark' || context.theme === 'light') {
    root.dataset.theme = context.theme
    root.style.colorScheme = context.theme
  }
  if (isRecord(context.styles) && isRecord(context.styles.variables)) {
    for (const [name, value] of Object.entries(context.styles.variables)) {
      if (!/^--[A-Za-z0-9_-]+$/.test(name)) continue
      if (typeof value !== 'string' && typeof value !== 'number') continue
      const text = String(value)
      if (/[;}]|url\s*\(/i.test(text)) continue
      root.style.setProperty(name, text)
    }
  }
}

function detectLanguage(contextLocale?: string): 'zh' | 'en' {
  const raw = (contextLocale || (typeof navigator !== 'undefined' ? navigator.language : '') || 'zh').toLowerCase()
  return raw.startsWith('zh') ? 'zh' : 'en'
}

function postToHost(message: Record<string, unknown>): void {
  if (typeof window === 'undefined') return
  if (window.parent && window.parent !== window) {
    window.parent.postMessage(message, '*')
  } else {
    window.postMessage(message, location.origin)
  }
}

function main(): void {
  const container = document.getElementById('root')
  if (!container) throw new Error('Missing widget root')

  // Keep the latest snapshot even when the host replies before the first React commit.
  const root = createRoot(container)
  let lang = detectLanguage()
  let payload: SpecPayload | null = null

  function view() {
    const t = makeT(lang)
    if (!payload) {
      return (
        <div className="iui-root" style={{ padding: '8px 2px' }}>
          <span className="iui-muted">{t('loading')}</span>
        </div>
      )
    }
    return (
      <ErrorBoundary
        resetKey={payload.key}
        title={t('renderFailed')}
        raw={undefined}
        rawLabel={t('raw')}
      >
        <SpecBoard key={payload.key} specs={payload.specs} errors={payload.errors} t={t} />
      </ErrorBoundary>
    )
  }

  const bridge = createWidgetBridge({
    post: postToHost,
    onContext(context) {
      applyHostContext(context)
      if (typeof context.locale !== 'string') return
      const next = detectLanguage(context.locale)
      if (lang === next) return
      lang = next
      root.render(view())
    },
    onSpecs(next) {
      if (payload?.key === next.key && !payload.errors.length && !next.errors.length) return
      payload = next
      root.render(view())
    },
  })
  root.render(view())
  window.addEventListener('message', (event) => {
    bridge.receive(event.data)
  })

  bridge.start()
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', main, { once: true })
} else {
  main()
}
