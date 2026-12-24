import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'
import { createInterface } from 'node:readline'

const rootPluginManifest = JSON.parse(readFileSync('plugin/.codebuddy-plugin/plugin.json', 'utf8'))
const rootMarketplace = JSON.parse(readFileSync('.codebuddy-plugin/marketplace.json', 'utf8'))
const rootPkg = JSON.parse(readFileSync('package.json', 'utf8'))

test('plugin manifest is a standard WorkBuddy plugin (no Mod client or hook modules)', () => {
  assert.equal(rootPluginManifest.name, 'intelligent-ui-plugin')
  assert.equal(rootPluginManifest.version, rootPkg.version)
  assert.equal('client' in rootPluginManifest, false)
  assert.equal('hooks' in rootPluginManifest, false)
  assert.equal(existsSync('plugin/hooks'), false)

  const server = rootPluginManifest.mcpServers['intelligent-ui']
  assert.equal(server.command, 'node')
  assert.equal(server.type, 'stdio')
  assert.equal(server.defer_loading, false)
  assert.ok(server.args[0].includes('${CODEBUDDY_PLUGIN_ROOT}/server/server.mjs'))

  const entry = rootMarketplace.plugins.find((p: any) => p.name === rootPluginManifest.name)
  assert.ok(entry)
  assert.equal(entry.version, rootPkg.version)
  assert.equal(entry.source, './plugin')
})

test('build outputs exist and SKILL.md is generated', () => {
  assert.equal(existsSync('plugin/server/server.mjs'), true)
  assert.equal(existsSync('plugin/server/widget.html'), true)
  assert.equal(existsSync('plugin/skills/intelligent-ui/SKILL.md'), true)

  const html = readFileSync('plugin/server/widget.html', 'utf8')
  assert.ok(html.startsWith('<!doctype html>'))
  assert.ok(html.includes('<div id="root"></div>'))
  assert.equal(/<script[^>]+src=/.test(html), false, 'widget must inline all JS for sandbox CSP')
  assert.equal(/<link[^>]+href=/.test(html), false, 'widget must inline CSS without external links')

  const skill = readFileSync('plugin/skills/intelligent-ui/SKILL.md', 'utf8')
  assert.ok(skill.startsWith('---\nname: intelligent-ui\n'))
  assert.ok(skill.includes('show_ui'))
})

test('built MCP server speaks newline-delimited JSON-RPC over stdio end-to-end', async (t) => {
  const child = spawn(process.execPath, ['plugin/server/server.mjs'], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, CODEBUDDY_HOST_CAPABILITIES: 'mcp-apps.cards' },
  })
  t.after(() => {
    if (!child.killed) child.kill()
  })

  const pending = new Map<number, { resolve: (v: any) => void; timer: NodeJS.Timeout }>()
  const rl = createInterface({ input: child.stdout })
  rl.on('line', (line) => {
    if (!line.trim()) return
    const msg = JSON.parse(line)
    const entry = pending.get(msg.id)
    if (entry) {
      clearTimeout(entry.timer)
      pending.delete(msg.id)
      entry.resolve(msg)
    }
  })

  function call(id: number, method: string, params?: unknown): Promise<any> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('MCP stdio timeout on ' + method)), 8000)
      pending.set(id, { resolve, timer })
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, ...(params ? { params } : {}) }) + '\n')
    })
  }

  const init = await call(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {} })
  assert.equal(init.result.serverInfo.name, 'intelligent-ui')
  assert.equal(init.result.serverInfo.version, rootPkg.version)
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n')

  const tools = await call(2, 'tools/list')
  assert.equal(tools.result.tools[0].name, 'show_ui')

  const res = await call(3, 'resources/read', { uri: 'ui://intelligent-ui/widget' })
  const content = res.result.contents[0]
  assert.equal(content.mimeType, 'text/html;profile=mcp-app')
  assert.ok(content.text.length > 10000, 'widget html should contain bundled React app')

  const callRes = await call(4, 'tools/call', {
    name: 'show_ui',
    arguments: {
      spec: {
        title: '账单分摊',
        state: { bill: 200, people: 4, tip: 10 },
        elements: [
          { type: 'slider', bind: 'people', min: 1, max: 12, step: 1 },
          { type: 'metric', label: '每人', value: '{{round(bill * (1 + tip / 100) / people, 2)}}' },
        ],
      },
    },
  })
  assert.equal(callRes.result.isError, false)
  assert.equal(callRes.result.structuredContent.spec.title, '账单分摊')
  const preset = await call(5, 'tools/call', {
    name: 'show_ui', arguments: { preset: 'bill.v1' },
  })
  assert.equal(preset.result.isError, false)
  assert.deepEqual(preset.result.structuredContent.spec.state, { bill: 200, people: 4, tip: 10 })
  rl.close()
  child.kill()
})
