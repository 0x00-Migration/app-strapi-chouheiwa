import cluster from 'node:cluster'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { prepareProject } from './runtime/project.js'
import { installSocketAdapter } from './runtime/socket.js'

// In the source tree and in the 1.2.3 native package (backend/src/server.js,
// with backend.files keeping their relative paths) the seed strapi-app sits at
// bundleRoot/backend/strapi-app. Strapi stays external for its filesystem loaders.
const bundleRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const mode = process.argv[2]
process.env.NODE_ENV = 'development'
process.env.HOST = '127.0.0.1'
process.env.PORT ||= '1337'
process.env.STRAPI_PUBLIC_URL = 'http://acde.local'
process.env.STRAPI_TELEMETRY_DISABLED = 'true'
process.env.BROWSER = 'false'

if (cluster.isPrimary) {
  if (mode) throw new Error(`Unknown primary mode: ${mode}`)
  process.env.STRAPI_RUNTIME_PROJECT = prepareProject(bundleRoot, process.env.ACDE_APP_DATA)
  // node:cluster uses child_process.fork with this same bundled file and mode.
  // Inherit the runtime's process group; never create detached children.
  cluster.setupPrimary({ exec: process.argv[1], args: ['strapi-worker'] })
  let stopping = false
  const retired = new Set()
  const stop = (code = 0) => {
    if (stopping) return
    stopping = true
    for (const worker of Object.values(cluster.workers)) worker?.kill('SIGTERM')
    const deadline = setTimeout(() => {
      for (const worker of Object.values(cluster.workers)) worker?.kill('SIGKILL')
    }, 1800)
    const finish = () => {
      if (Object.keys(cluster.workers).length === 0) {
        clearTimeout(deadline)
        process.exit(code)
      }
    }
    cluster.on('exit', finish)
    finish()
  }
  process.on('SIGTERM', () => stop())
  process.on('SIGINT', () => stop())
  process.on('exit', () => {
    for (const worker of Object.values(cluster.workers)) worker?.kill('SIGKILL')
  })
  // Strapi sends killed only after its HTTP server, database and watcher close.
  // The upstream handler performs the replacement fork; retire the old worker
  // explicitly because destroy removes its process listeners.
  cluster.on('message', (worker, message) => {
    if (['started', 'reload', 'killed'].includes(message)) {
      console.info(`[runtime] worker ${worker.process.pid}: ${message}`)
    }
    if (message === 'killed') {
      retired.add(worker.id)
      worker.kill('SIGTERM')
    }
  })
  cluster.on('fork', worker => {
    if (stopping) worker.kill('SIGTERM')
  })
  cluster.on('exit', (worker, code, signal) => {
    console.info(`[runtime] worker ${worker.process.pid} exited (${code ?? signal})`)
    if (!stopping && !retired.delete(worker.id)) stop(code || 1)
  })
} else if (mode !== 'strapi-worker') {
  throw new Error('Unexpected cluster worker mode')
}

const project = process.env.STRAPI_RUNTIME_PROJECT
if (!project) throw new Error('Missing writable Strapi project')
process.chdir(project)
if (cluster.isWorker) installSocketAdapter()
const projectRequire = createRequire(join(project, 'package.json'))
const strapiDist = dirname(projectRequire.resolve('@strapi/strapi'))
// Pinned upstream CLI implementation, unchanged: reload -> kill -> killed -> fork.
const { develop } = projectRequire(join(strapiDist, 'src/node/develop.js'))
const { createLogger } = projectRequire(join(strapiDist, 'src/cli/utils/logger.js'))
await develop({
  cwd: project, logger: createLogger({ timestamp: false }),
  watchAdmin: false, buildAdmin: false, installDeps: false, open: false,
})
