// End-to-end browser check of the built MCP Apps widget using WorkBuddy's guest bootstrap contract.
import { createServer } from 'node:http'
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes } from 'node:crypto'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const widgetHtml = readFileSync(join(root, 'plugin/server/widget.html'), 'utf8')
const billSpec = JSON.parse(readFileSync(join(root, 'examples/bill-split.json'), 'utf8'))

function loadPlaywright() {
  const require = createRequire(import.meta.url)
  const candidates = [
    process.env.PLAYWRIGHT_CORE_PATH,
    'playwright-core',
    process.env.LOCALAPPDATA
      ? join(process.env.LOCALAPPDATA, 'Programs/CodeBuddy CN/resources/app/node_modules/playwright-core')
      : '',
  ].filter(Boolean)
  for (const candidate of candidates) {
    try {
      return require(candidate)
    } catch {}
  }
  throw new Error('playwright-core not found. Set PLAYWRIGHT_CORE_PATH or install playwright-core.')
}

function findWorkBuddyAsar() {
  if (process.env.WORKBUDDY_ASAR_PATH) return process.env.WORKBUDDY_ASAR_PATH
  if (!process.env.LOCALAPPDATA) return null
  const versionsDir = join(process.env.LOCALAPPDATA, 'Programs/WorkBuddy/versions')
  if (!existsSync(versionsDir)) return null
  const versions = readdirSync(versionsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .reverse()
  for (const version of versions) {
    const candidate = join(versionsDir, version, 'resources/app.asar')
    if (existsSync(candidate)) return candidate
  }
  return null
}

function readMainScriptFromAsar(asarPath, fileName) {
  if (!asarPath || !existsSync(asarPath)) return null
  const fd = openSync(asarPath, 'r')
  try {
    const prefix = Buffer.alloc(16)
    readSync(fd, prefix, 0, 16, 0)
    const headerSize = prefix.readUInt32LE(4)
    const jsonSize = prefix.readUInt32LE(12)
    const jsonBuf = Buffer.alloc(jsonSize)
    readSync(fd, jsonBuf, 0, jsonSize, 16)
    const header = JSON.parse(jsonBuf.toString('utf8'))
    const entry = header.files?.main?.files?.[fileName]
    if (!entry) return null
    const buf = Buffer.alloc(entry.size)
    readSync(fd, buf, 0, entry.size, 8 + headerSize + Number(entry.offset))
    return buf.toString('utf8')
  } finally {
    closeSync(fd)
  }
}

const hostJs = readMainScriptFromAsar(findWorkBuddyAsar(), 'app-server-mcp-apps-host.js')
let bootstrapSrc = ''
let measureSrc = ''
if (hostJs) {
  const startMeasure = hostJs.indexOf('function measureSandboxContentHeight(')
  const startInstall = hostJs.indexOf('function installMcpAppDocument(')
  const endInstall = hostJs.indexOf('function buildMcpAppDocument(')
  if (startMeasure >= 0 && startInstall > startMeasure && endInstall > startInstall) {
    measureSrc = hostJs.slice(startMeasure, startInstall).trim()
    bootstrapSrc = hostJs.slice(startInstall, endInstall).trim()
  }
}

const CAPABILITY = randomBytes(32).toString('hex')

function buildInjectedHtml(html) {
  if (bootstrapSrc && measureSrc) {
    const json = JSON.stringify({ capability: CAPABILITY, theme: 'light' }).replace(/</g, '\\u003c')
    return html.replace(
      /<!doctype\s+html>/i,
      `<!doctype html><script>(${bootstrapSrc})(${json},${measureSrc});</script>`,
    )
  }
  // Simulate the host handshake and resize events when desktop assets are unavailable.
  return html.replace(/<!doctype\s+html>/i, `<!doctype html><script>
    let originAccepted
    window.addEventListener('message', event => {
      if (event.source !== parent) return
      if (event.data?.type === '__mcp_app_init') {
        originAccepted = event.origin
        const capability = event.data.capability
        parent.postMessage({ type: '__mcp_app_ack', capability }, originAccepted)
        const observe = () => new ResizeObserver(() => {
          const height = Math.ceil(document.body.getBoundingClientRect().height)
          parent.postMessage({ type: '__mcp_app_auto_size', capability, height }, originAccepted)
        }).observe(document.body)
        if (document.body) observe()
        else document.addEventListener('DOMContentLoaded', observe, { once: true })
        return
      }
      if (event.origin !== originAccepted) event.stopImmediatePropagation()
    }, true)
    parent.postMessage({ type: '__mcp_app_hello' }, '*')
  </script>`)

}

const guestServer = createServer((req, res) => {
  const u = new URL(req.url ?? '/', 'http://127.0.0.1')
  if (!u.pathname.endsWith('/app.html') || u.searchParams.get('cap') !== CAPABILITY) {
    res.writeHead(404).end('Not Found')
    return
  }
  res.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    'content-security-policy':
      "default-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: data:; style-src 'self' 'unsafe-inline' blob: data:; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; sandbox allow-scripts allow-same-origin allow-forms",
  })
  res.end(buildInjectedHtml(widgetHtml))
})

await new Promise((resolveListen) => guestServer.listen(0, '127.0.0.1', resolveListen))
const portB = guestServer.address().port

function buildHarnessHtml() {
  return `<!doctype html><html><body style="margin:0;padding:16px;background:#f3f4f6;font-family:sans-serif">
<div style="max-width:640px;margin:0 auto"><iframe id="f" src="http://127.0.0.1:${portB}/mcp-apps/test-instance/app.html?cap=${CAPABILITY}" style="width:100%;height:480px;border:1px solid #ddd;border-radius:10px;background:#fff"></iframe></div>
<script>
const iframe = document.getElementById('f');
const expectedOrigin = 'http://127.0.0.1:${portB}';
const capability = '${CAPABILITY}';
let authed = false, hellod = false;
const queue = [];
window.__guestInitialized = false;
window.__lastAutoHeight = 0;

function postRaw(obj) { iframe.contentWindow.postMessage(obj, expectedOrigin); }
function handleFromGuest(d) {
  if (d.method === 'ui/initialize') {
    postRaw({ jsonrpc: '2.0', id: d.id, result: {
      protocolVersion: '2026-01-26',
      hostCapabilities: {},
      hostInfo: { name: 'workbuddy-sim', version: '1.0.0' },
      hostContext: { theme: 'light', locale: 'zh-CN', displayMode: 'inline', styles: { variables: {} } }
    }});
    return;
  }
  if (d.method === 'ui/notifications/initialized') {
    window.__guestInitialized = true;
    const spec = ${JSON.stringify(billSpec)};
    postRaw({ jsonrpc: '2.0', method: 'ui/notifications/tool-input', params: { arguments: { preset: 'bill.v1', state: spec.state } } });
    window.__deliverResult = () => postRaw({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { content: [{ type: 'text', text: '卡片已生成' }], structuredContent: { spec } } });
  }
}
window.addEventListener('message', (e) => {
  if (e.source !== iframe.contentWindow || e.origin !== expectedOrigin) return;
  const d = e.data;
  if (d && d.type === '__mcp_app_hello') { hellod = true; postRaw({ type: '__mcp_app_init', capability }); return; }
  if (d && d.type === '__mcp_app_ack') {
    if (!hellod || d.capability !== capability) return;
    authed = true;
    for (const m of queue.splice(0)) handleFromGuest(m);
    return;
  }
  if (d && d.type === '__mcp_app_auto_size') { if (authed && d.capability === capability) window.__lastAutoHeight = d.height; return; }
  if (!d || d.jsonrpc !== '2.0') return;
  if (!authed) { if (queue.length < 32) queue.push(d); return; }
  handleFromGuest(d);
});
window.__setTheme = (theme) => {
  postRaw({ jsonrpc: '2.0', method: 'ui/notifications/host-context-changed', params: { theme } });
};
</script></body></html>`
}

const hostServer = createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  res.end(buildHarnessHtml())
})
await new Promise((resolveListen) => hostServer.listen(0, '127.0.0.1', resolveListen))
const portA = hostServer.address().port

const { chromium } = loadPlaywright()
const browserPaths = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
]
const executablePath = process.env.CHROMIUM_PATH || browserPaths.find((p) => existsSync(p))
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  headless: true,
  args: ['--no-sandbox', '--disable-gpu'],
})

let failed = false
try {
  const page = await browser.newPage({ viewport: { width: 720, height: 620 } })
  const pageErrors = []
  const consoleErrors = []
  page.on('pageerror', (e) => pageErrors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text())
  })

  await page.goto(`http://127.0.0.1:${portA}/`)
  await page.waitForFunction(() => window.__guestInitialized === true, null, { timeout: 10000 })

  const frame = page.frames().find((f) => f.url().startsWith(`http://127.0.0.1:${portB}/mcp-apps/`))
  if (!frame) throw new Error('Widget iframe not mounted on isolated origin')
  await frame.waitForSelector('.iui-root .iui-block', { timeout: 5000 })

  const title = (await frame.locator('.iui-block-title').first().textContent())?.trim()
  if (title !== billSpec.title) throw new Error(`Unexpected card title: ${title}`)
  console.log('Title:', title)

  const metric = frame.locator('.iui-metric-large .iui-metric-value').first()
  const metricNum = (s) => (s || '').replace(/[^0-9.\-]/g, '')
  const initialText = (await metric.textContent())?.trim()
  console.log('Initial per-person metric:', initialText)
  if (metricNum(initialText) !== '55') throw new Error(`Expected initial 55, got ${initialText}`)

  await frame.locator('input[type="range"]').first().evaluate((el) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(el, '5')
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  })

  const deadline = Date.now() + 3000
  let afterText = ''
  while (Date.now() < deadline) {
    afterText = (await metric.textContent())?.trim() ?? ''
    if (metricNum(afterText) === '44') break
    await new Promise((r) => setTimeout(r, 80))
  }
  console.log('After changing people to 5:', afterText)
  if (metricNum(afterText) !== '44') throw new Error(`Expected 44 after slider change, got ${afterText}`)

  // The same authoritative result must preserve edits made after tool-input.
  await page.evaluate(() => { window.__deliverResult(); window.__setTheme('dark') })
  await frame.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
  await frame.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  if (metricNum(await metric.textContent()) !== '44') throw new Error('Tool result reset the slider')
  await frame.getByRole('button', { name: '重置' }).click()
  const resetDeadline = Date.now() + 3000
  let resetText = ''
  while (Date.now() < resetDeadline) {
    resetText = (await metric.textContent())?.trim() ?? ''
    if (metricNum(resetText) === '55') break
    await new Promise((r) => setTimeout(r, 80))
  }
  console.log('After reset:', resetText)
  if (metricNum(resetText) !== '55') throw new Error(`Expected 55 after reset, got ${resetText}`)

  const themeAttr = await frame.evaluate(() => document.documentElement.dataset.theme)
  if (themeAttr !== 'dark') throw new Error(`Expected dark theme, got ${themeAttr}`)
  console.log('Theme after host-context-changed(dark):', themeAttr)

  await page.waitForFunction(() => window.__lastAutoHeight > 50, null, { timeout: 3000 })
  const autoHeight = await page.evaluate(() => window.__lastAutoHeight)
  if (!(autoHeight > 50)) throw new Error(`Expected auto-size height > 50, got ${autoHeight}`)
  console.log(bootstrapSrc && measureSrc ? 'WorkBuddy bootstrap height:' : 'Simulated host height:', autoHeight)

  // Deliver a result synchronously after the widget's DOMContentLoaded listener,
  // before React can run passive effects. A lost first payload leaves the card loading.
  const early = await browser.newPage()
  early.on('pageerror', error => pageErrors.push(String(error)))
  await early.setContent('<iframe></iframe>')
  await early.locator('iframe').evaluate((frame, html) => { frame.srcdoc = html },
    widgetHtml + `<script>
      document.addEventListener('DOMContentLoaded', () => {
        window.dispatchEvent(new MessageEvent('message', { data: {
          jsonrpc: '2.0', method: 'ui/notifications/tool-result',
          params: { structuredContent: { spec: ${JSON.stringify(billSpec)} } }
        }}))
      })
    </script>`)
  await early.frameLocator('iframe').getByText(billSpec.title, { exact: true }).waitFor({ timeout: 3000 })
  const compare = JSON.parse(readFileSync(join(root, 'examples/compare.json'), 'utf8'))
  const compact = early.frameLocator('iframe')
  await early.locator('iframe').evaluate((el, spec) => {
    el.contentWindow.postMessage({
      jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { structuredContent: { spec } },
    }, '*')
  }, compare)
  await compact.getByText(compare.title, { exact: true }).waitFor({ timeout: 3000 })
  for (const width of [320, 740]) {
    await early.locator('iframe').evaluate((el, px) => { el.width = String(px) }, width)
    const columns = await compact.locator('.iui-grid').evaluateAll(grids => grids.map(grid => {
      if (grid.ownerDocument.documentElement.scrollWidth > grid.ownerDocument.documentElement.clientWidth) {
        throw new Error('Horizontal overflow')
      }
      return getComputedStyle(grid).gridTemplateColumns.split(' ').filter(size => size !== '0px').length
    }))
    if (columns.length !== 2 || columns.some(count => count !== (width === 320 ? 1 : 2))) {
      throw new Error('Incorrect column count at ' + width + ': ' + columns)
    }
    const range = compact.locator('input[type=range]')
    for (const [value, hint] of [[8, '按次更省'], [10, '两者同价'], [11, '包月更省']]) {
      await range.evaluate((input, n) => {
        Object.getOwnPropertyDescriptor(input.ownerDocument.defaultView.HTMLInputElement.prototype, 'value').set.call(input, n)
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }, value)
      await compact.getByText(hint, { exact: false }).waitFor({ timeout: 2500 })
    }
    await compact.getByRole('button', { name: '重置' }).click()
    await compact.getByText('按次更省', { exact: false }).waitFor({ timeout: 2500 })
    console.log('Compact layout and threshold transitions OK:', width)
  }
  await early.close()
  console.log('Early tool result rendered without retry.')

  if (pageErrors.length + consoleErrors.length > 0) {
    throw new Error('Browser errors detected:\n' + [...pageErrors, ...consoleErrors].join('\n'))
  }

  mkdirSync(join(root, 'release'), { recursive: true })
  await page.screenshot({ path: join(root, 'release/widget-preview-check.png') })
  console.log('E2E widget verification PASSED (zero console/page errors).')
} catch (error) {
  failed = true
  console.error('E2E widget verification FAILED:', error)
} finally {
  await browser.close()
  guestServer.close()
  hostServer.close()
}

process.exit(failed ? 1 : 0)
