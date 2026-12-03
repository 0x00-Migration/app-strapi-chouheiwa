import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { prepareProject } from './runtime/project.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const app = join(root, 'backend/strapi-app')

// acdev 1.2.3's native builder copies backend.files verbatim, so the Bun SQLite
// shim must already sit in node_modules before any build. The native driver is
// kept beside it as better-sqlite3-native for the Node documentation pass; the
// shim delegates to it outside Bun. npm ci restores the pristine layout.
const modules = join(app, 'node_modules')
const native = join(modules, 'better-sqlite3-native')
const driver = join(modules, 'better-sqlite3')
if (!existsSync(native)) {
  renameSync(driver, native)
  cpSync(join(root, 'compat/better-sqlite3'), driver, { recursive: true })
}
const appRequire = createRequire(join(app, 'package.json'))
const knexRequire = createRequire(appRequire.resolve('knex'))
if (knexRequire.resolve('better-sqlite3') !== appRequire.resolve('better-sqlite3')) {
  throw new Error('Knex does not resolve the packaged SQLite shim')
}
console.info('SQLite shim installed for Bun; native driver kept for Node')

const build = spawnSync('npm', ['run', 'build'], { cwd: app, stdio: 'inherit' })
if (build.error) throw build.error
if (build.status !== 0) process.exit(build.status || 1)

// The native builder copies the Admin build as generated, so the entry script
// and action handlers are staged into it here, before acdev build/dev runs.
const adminBuild = join(app, 'build')
const adminIndex = join(adminBuild, 'index.html')
const html = readFileSync(adminIndex, 'utf8')
if (!html.includes('/admin/dopame-entry.js')) {
  writeFileSync(adminIndex, html.replace('<head>', '<head>\n    <script src="/admin/dopame-entry.js"></script>'))
}
cpSync(join(root, 'src/runtime/admin-entry.js'), join(adminBuild, 'dopame-entry.js'))
cpSync(join(root, 'src/actions'), join(adminBuild, 'dopame-actions'), { recursive: true })
// libacde loads ES modules from package assets, not backend HTTP responses.
// The native builder copies the project's public/ into the package web assets,
// so stage the Admin build there; /admin/init and other API paths still go to
// Strapi. Keep the same files in the backend build for the served HTML.
const publicAdmin = join(root, 'public/admin')
rmSync(publicAdmin, { recursive: true, force: true })
cpSync(adminBuild, publicAdmin, { recursive: true })

// The documentation plugin generates specifications only outside production.
// Load an isolated Node instance, without listening or changing the seed DB.
const temporary = mkdtempSync(join(tmpdir(), 'strapi-package-'))
const previousCwd = process.cwd()
let strapi
try {
  const project = prepareProject(root, temporary)
  process.env.NODE_ENV = 'development'
  process.env.STRAPI_PUBLIC_URL = 'http://acde.local'
  process.env.STRAPI_TELEMETRY_DISABLED = 'true'
  process.chdir(project)
  const require = createRequire(join(project, 'package.json'))
  strapi = require('@strapi/strapi').createStrapi({ appDir: project, distDir: project, open: false })
  await strapi.load()
  // The Swagger HTML is rendered on the first request, so ask the official
  // controller to render it while preparing the package, without a listener.
  const ctx = { params: {}, url: '/documentation', method: 'OPTIONS' }
  await strapi.plugin('documentation').controller('documentation').index(ctx, async () => {})
  if (!existsSync(join(project, 'src/extensions/documentation/public/index.html'))) {
    throw new Error('Documentation plugin did not generate Swagger HTML')
  }
  cpSync(join(project, 'src/extensions/documentation'), join(app, 'src/extensions/documentation'), { recursive: true })
  console.info('Prepared documentation specification and Swagger HTML')
} finally {
  if (strapi) await strapi.destroy()
  process.chdir(previousCwd)
  rmSync(temporary, { recursive: true, force: true })
}