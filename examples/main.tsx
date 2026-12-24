import React from 'react'
import { createRoot } from 'react-dom/client'
import '../src/styles.css'
import { makeT } from '../src/i18n.ts'
import { normalizeSpec } from '../src/validate.ts'
import { SpecBoard } from '../src/SpecBoard.tsx'
import billSplit from './bill-split.json'
import compare from './compare.json'
import studyPlan from './study-plan.json'

const EXAMPLES = [
  { key: 'bill-split', labelZh: '示例 1 · 账单分摊', labelEn: 'Example 1 · Bill split', file: 'bill-split.json', raw: billSplit },
  { key: 'compare', labelZh: '自动布局 · 方案对比', labelEn: 'Auto layout · Compare', file: 'compare.json', raw: compare },
  { key: 'study-plan', labelZh: '示例 2 · 学习计划', labelEn: 'Example 2 · Study plan', file: 'study-plan.json', raw: studyPlan },
]

const LIGHT_VARS: Record<string, string> = {
  '--color-bg-card': '#ffffff',
  '--color-bg-secondary': '#f6f7f9',
  '--color-bg-input': '#ffffff',
  '--color-bg-hover': 'rgba(0, 0, 0, 0.045)',
  '--color-text-primary': '#1f2328',
  '--color-text-secondary': '#5b6472',
  '--color-text-tertiary': '#8a93a0',
  '--color-border-default': '#e3e6eb',
  '--color-border-muted': '#edf0f3',
  '--color-accent-brand': '#2563eb',
  '--color-accent-brand-foreground': '#ffffff',
  '--color-focus-ring': '#2563eb',
  '--color-accent-green': '#18794e',
  '--color-accent-yellow': '#a16207',
  '--color-accent-red': '#c62828',
  '--color-accent-blue': '#2563eb',
  '--skin-radius': '10px',
}

const DARK_VARS: Record<string, string> = {
  ...LIGHT_VARS,
  '--color-bg-card': '#1b1f24',
  '--color-bg-secondary': '#252a31',
  '--color-bg-input': '#15191e',
  '--color-bg-hover': 'rgba(255, 255, 255, 0.07)',
  '--color-text-primary': '#e6eaef',
  '--color-text-secondary': '#a7b0bc',
  '--color-text-tertiary': '#7f8996',
  '--color-border-default': '#333b46',
  '--color-border-muted': '#2a313a',
}

function Preview(): React.ReactElement {
  const [language, setLanguage] = React.useState<'zh' | 'en'>('zh')
  const [theme, setTheme] = React.useState<'light' | 'dark'>('light')
  const t = React.useMemo(() => makeT(language), [language])
  const specs = React.useMemo(() => EXAMPLES.map((item) => normalizeSpec(item.raw)), [])

  React.useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
    const vars = theme === 'dark' ? DARK_VARS : LIGHT_VARS
    for (const [key, value] of Object.entries(vars)) {
      document.documentElement.style.setProperty(key, value)
    }
  }, [theme])

  return (
    <div className="preview-shell">
      <div className="preview-bar">
        <h1>Intelligent_UI · WorkBuddy 预览</h1>
        <button type="button" onClick={() => setLanguage(language === 'zh' ? 'en' : 'zh')}>
          {language === 'zh' ? '切换为英文按钮提示' : '切换为中文提示文案'}
        </button>
        <button type="button" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
          {theme === 'light' ? 'Dark' : 'Light'}
        </button>
      </div>
      <div className="preview-list">
        {EXAMPLES.map((sample, index) => (
          <section key={sample.key} className="preview-card" data-sample={sample.key}>
            <h2>{language === 'zh' ? sample.labelZh : sample.labelEn}</h2>
            <SpecBoard specs={[specs[index]!]} t={t} />
            <div className="preview-note">examples/{sample.file}</div>
          </section>
        ))}
      </div>
    </div>
  )
}

const root = document.getElementById('app')
if (root) createRoot(root).render(<Preview />)
