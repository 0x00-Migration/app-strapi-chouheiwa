import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { prepareProject } from './runtime/project.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const app = join(root, 'backend/strapi-app')
const build = spawnSync('npm', ['run', 'build'], { cwd: app, stdio: 'inherit' })
if (build.error) throw build.error
if (build.status !== 0) process.exit(build.status || 1)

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
