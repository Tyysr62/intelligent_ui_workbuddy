const zh: Record<string, string> = {
  loading: '正在加载交互卡片…',
  unavailable: '此交互区域无法显示',
  renderFailed: '交互区域渲染失败',
  raw: '查看原始内容',
  actionFailed: '无法计算，请检查输入后重试。',
  noData: '暂无数据',
}

const en: Record<string, string> = {
  loading: 'Loading interactive card…',
  unavailable: 'This interactive view cannot be displayed',
  renderFailed: 'Failed to render interactive view',
  raw: 'Show raw content',
  actionFailed: 'Check your inputs and try again.',
  noData: 'No data',
}

export function makeT(language: 'zh' | 'en' = 'zh'): (key: string) => string {
  const table = language === 'zh' ? zh : en
  return (key: string) => table[key] ?? en[key] ?? key
}
