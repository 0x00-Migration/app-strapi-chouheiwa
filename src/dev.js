import { spawn } from 'node:child_process'
import { mkdirSync, existsSync, unlinkSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const endpoint = process.env.ACDE_DEV || resolve('.acdev/dev.sock')
mkdirSync(dirname(endpoint), { recursive: true, mode: 0o700 })
if (existsSync(endpoint)) throw new Error(`Socket already exists: ${endpoint}; stop its owner before restarting`)
const child = spawn('acdev', ['runtime', 'app', resolve('.acde')], {
  stdio: 'inherit', env: { ...process.env, ACDE_DEV: endpoint },
})
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal))
child.on('error', error => { console.error(error); process.exitCode = 1 })
child.on('exit', (code, signal) => {
  if (existsSync(endpoint)) unlinkSync(endpoint)
  process.exitCode = code ?? (signal ? 1 : 0)
})
