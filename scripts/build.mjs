import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
process.chdir(root)

const rootPkg = JSON.parse(readFileSync('package.json', 'utf8'))
const pluginManifestPath = 'plugin/.codebuddy-plugin/plugin.json'
const marketplaceManifestPath = '.codebuddy-plugin/marketplace.json'
const pluginManifest = JSON.parse(readFileSync(pluginManifestPath, 'utf8'))
const marketplace = JSON.parse(readFileSync(marketplaceManifestPath, 'utf8'))

if (pluginManifest.version !== rootPkg.version) {
  throw new Error(`Version mismatch: package.json=${rootPkg.version}, plugin.json=${pluginManifest.version}`)
}
const marketEntry = marketplace.plugins?.find((p) => p && p.name === pluginManifest.name)
if (!marketEntry || marketEntry.version !== rootPkg.version || marketEntry.source !== './plugin') {
  throw new Error('marketplace.json must list this plugin with matching version and source "./plugin"')
}

mkdirSync('plugin/server', { recursive: true })
mkdirSync('plugin/skills/intelligent-ui', { recursive: true })

// 1. Zero-dependency MCP stdio server (pure Node built-ins).
const serverBuild = await build({
  entryPoints: ['src/server.ts'],
  write: false,
  minify: true,
  charset: 'utf8',
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: ['node18'],
  legalComments: 'none',
  logLevel: 'warning',
})

// 2. Self-contained single-file MCP Apps widget (React bundled inline, no externals).
const widgetBuild = await build({
  entryPoints: ['src/widget.tsx'],
  bundle: true,
  write: false,
  outfile: 'widget.js',
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  jsx: 'transform',
  jsxFactory: 'React.createElement',
  jsxFragment: 'React.Fragment',
  minify: true,
  legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"' },
})

const widgetCss = widgetBuild.outputFiles.find(file => file.path.endsWith('.css')).text
if (/<\/style/i.test(widgetCss)) throw new Error('Unsafe inline stylesheet')
const widgetJs = widgetBuild.outputFiles.find(file => file.path.endsWith('.js')).text
  .replace(/<\/script/gi, '<\\/script')
  .replace(/<!--/g, '<\\!--')

const widgetHtml = [
  '<!doctype html>',
  '<html lang="zh-CN" class="iui-page">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  '<title>Intelligent_UI &middot; WorkBuddy</title>',
  `<style>${widgetCss}</style>`,
  '</head>',
  '<body>',
  '<div id="root"></div>',
  `<script>${widgetJs}</script>`,
  '</body>',
  '</html>',
].join('')

// 3. SKILL.md generated from the single-source prompt rules.
const { buildSkillMarkdown } = await import('../src/prompt.ts')
const skill = buildSkillMarkdown()
if (Buffer.byteLength(widgetHtml) >= 256 * 1024) throw new Error('Widget exceeds the inline size budget')
writeFileSync('plugin/server/server.mjs', serverBuild.outputFiles[0].contents)
writeFileSync('plugin/server/widget.html', widgetHtml, 'utf8')
writeFileSync('plugin/skills/intelligent-ui/SKILL.md', skill, 'utf8')

const widgetKb = (Buffer.byteLength(widgetHtml, 'utf8') / 1024).toFixed(1)
console.log(`Built MCP server -> plugin/server/server.mjs`)
console.log(`Built single-file widget -> plugin/server/widget.html (${widgetKb} KB)`)
console.log(`Generated Skill -> plugin/skills/intelligent-ui/SKILL.md`)
