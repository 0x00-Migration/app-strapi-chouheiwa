import { cpSync, existsSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, isAbsolute, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// acdev 2.0.4's native builder rejects backends. The project builder uses this
// declaration as the single source of truth for the runtime package contents.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const config = JSON.parse(readFileSync(resolve(root, 'acde.config.jsonc'), 'utf8'))
const output = resolve(root, '.acde')
if (!existsSync(resolve(output, 'backend/server.js'))) throw new Error('Run acdev build first')
for (const name of config.backend.files) {
  if (isAbsolute(name) || relative(root, resolve(root, name)).startsWith('..')) {
    throw new Error(`backend.files must stay inside the project: ${name}`)
  }
  const source = resolve(root, name)
  if (!existsSync(source)) throw new Error(`Missing backend.files input: ${name}`)
  if (!realpathSync(source).startsWith(`${root}/`)) throw new Error(`External backend.files input: ${name}`)
  rmSync(resolve(output, name), { recursive: true, force: true })
  cpSync(source, resolve(output, name), { recursive: true, verbatimSymlinks: true, preserveTimestamps: true })
}
// Keep npm's native Node baseline for Admin/documentation preparation. Only the
// shipped Bun package substitutes the driver, with a relative in-package link.
const modules = resolve(output, 'backend/strapi-app/node_modules')
const driver = resolve(modules, 'better-sqlite3')
const compatibility = resolve(output, 'compat/better-sqlite3')
rmSync(driver, { recursive: true, force: true })
symlinkSync(relative(modules, compatibility), driver, 'dir')
const appRequire = createRequire(resolve(output, 'backend/strapi-app/package.json'))
const knexRequire = createRequire(appRequire.resolve('knex'))
const actual = realpathSync(knexRequire.resolve('better-sqlite3'))
if (actual !== realpathSync(resolve(compatibility, 'index.js'))) {
  throw new Error(`Knex resolved an unexpected SQLite driver: ${actual}`)
}
console.info(`Packaged Knex SQLite driver: ${relative(output, actual)}`)
// libacde loads ES modules from package assets, not backend HTTP responses.
// Keep /admin assets local while /admin/init and other API paths go to Strapi.
const adminAssets = resolve(output, 'web/admin')
const adminBuild = resolve(output, 'backend/strapi-app/build')
const adminIndex = resolve(adminBuild, 'index.html')
writeFileSync(adminIndex, readFileSync(adminIndex, 'utf8').replace('<head>', '<head>\n    <script src="/admin/dopame-entry.js"></script>'))
cpSync(resolve(output, 'src/runtime/admin-entry.js'), resolve(adminBuild, 'dopame-entry.js'))
cpSync(resolve(output, 'src/actions'), resolve(adminBuild, 'dopame-actions'), { recursive: true, verbatimSymlinks: true })
rmSync(adminAssets, { recursive: true, force: true })
cpSync(adminBuild, adminAssets, { recursive: true, verbatimSymlinks: true })
console.info(`Staged ${config.backend.files.length} backend.files entries (acdev 2.0.4 runtime package)`)
