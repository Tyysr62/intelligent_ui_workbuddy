import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createZipBuffer } from './zip.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
process.chdir(root)

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const releaseDir = resolve('release')
const stagingDir = join(releaseDir, 'marketplace')

if (existsSync(stagingDir)) rmSync(stagingDir, { recursive: true, force: true })
// Stage exactly the same files as the archive, including the offline user's guide.
const files = [
  '.codebuddy-plugin/marketplace.json',
  'plugin/.codebuddy-plugin/plugin.json',
  'plugin/skills/intelligent-ui/SKILL.md',
  'plugin/server/server.mjs',
  'plugin/server/widget.html',
  'README.md',
]

const entries = files.map((name) => {
  const source = name === 'README.md' ? 'plugin/README.md' : name
  const target = join(stagingDir, name)
  mkdirSync(dirname(target), { recursive: true })
  cpSync(source, target)
  return { name, data: readFileSync(target) }
})

mkdirSync(releaseDir, { recursive: true })
const zipName = `intelligent-ui-plugin-${pkg.version}.zip`
const zipPath = join(releaseDir, zipName)
writeFileSync(zipPath, createZipBuffer(entries))

console.log(`Staging marketplace directory: ${stagingDir}`)
console.log(`Release ZIP archive: ${zipPath}`)
console.log(`Marketplace name: ${JSON.parse(readFileSync('.codebuddy-plugin/marketplace.json', 'utf8')).name}`)
