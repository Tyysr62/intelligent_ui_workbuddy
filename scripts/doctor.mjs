// Offline smoke test against the installed-format files, without rebuilding them.
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
let stage = 'manifest'
let server
try {
  const manifest = JSON.parse(read('plugin/.codebuddy-plugin/plugin.json'))
  const entry = JSON.parse(read('.codebuddy-plugin/marketplace.json')).plugins.find(p => p.name === manifest.name)
  assert.equal(entry?.version, manifest.version, 'Marketplace version differs from plugin')
  assert.equal(manifest.version, JSON.parse(read('package.json')).version, 'Rebuild after updating versions')
  assert.ok(read('plugin/skills/intelligent-ui/SKILL.md').includes('show_ui'), 'Missing Skill')
  stage = 'stdio'
  server = spawn(process.execPath, ['plugin/server/server.mjs'], { cwd: root, stdio: ['pipe', 'pipe', 'ignore'] })
  const replies = createInterface({ input: server.stdout, crlfDelay: Infinity })[Symbol.asyncIterator]()
  let id = 0
  async function rpc(method, params = {}) {
    stage = method
    const timer = setTimeout(() => server.kill(), 8000)
    try {
      server.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) + '\n')
      const line = await replies.next()
      if (line.done) throw new Error('Server stopped or timed out')
      const message = JSON.parse(line.value)
      if (message.id !== id || message.error) throw new Error('Unexpected RPC reply')
      return message.result
    } finally {
      clearTimeout(timer)
    }
  }
  assert.equal((await rpc('initialize')).serverInfo.version, manifest.version, 'Stale server')
  server.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n')
  const { tools } = await rpc('tools/list')
  assert.deepEqual(tools.map(tool => tool.name), ['show_ui'])
  const uri = tools[0]._meta.ui.resourceUri
  const html = (await rpc('resources/read', { uri })).contents[0].text
  assert.ok(html.includes('id="root"') && html.includes('ui/initialize') && Buffer.byteLength(html) < 256 * 1024, 'Invalid widget')
  const fixtures = [
    ['bill.v1', { preset: 'bill.v1' }],
    ['evening.v1', { preset: 'evening.v1' }],
    ['compact', { spec: JSON.parse(read('examples/compare.json')) }],
    ['UiSpec', { spec: JSON.parse(read('examples/bill-split.json')) }],
  ]
  if (process.argv[2]) {
    stage = 'local JSON'
    const raw = JSON.parse(readFileSync(process.argv[2], 'utf8'))
    fixtures.push(['local JSON', raw])
  }
  for (const [name, args] of fixtures) {
    const response = await rpc('tools/call', { name: 'show_ui', arguments: args })
    stage = name
    if (response.isError || !response.structuredContent?.spec?.elements?.length) {
      throw new Error(response.content?.[0]?.text || 'Missing normalized card')
    }
    console.log('OK', name)
  }
  console.log('OK', manifest.version, '· stdio / show_ui / widget. For browser rendering run npm run verify:widget.')
} catch (error) {
  console.error('FAIL', stage, stage === 'local JSON' && error instanceof SyntaxError ? 'Invalid JSON' : error.message)
  process.exitCode = 1
} finally {
  server?.stdin.end()
  server?.kill()
}
