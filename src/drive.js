import net from 'node:net'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as Action from '../vendor/acdev-2.0.4/driver/action/index.ts'

// Official 2.0.4 hostwin dev.rs JSON-lines protocol. This is a client, not an
// injected DOM driver: snapshot/query/act/choose run inside the official runtime.
const op = process.argv[2]
if (!op) throw new Error('Usage: bun run ui <snapshot|query|act|choose|console|eval|action|quit> [JSON|-]')
const args = JSON.parse(process.argv[3] === '-' ? readFileSync(0, 'utf8') : process.argv[3] || '{}')
if (op === 'action') {
  if (typeof args.app !== 'string' || !args.app || typeof args.action !== 'string' || !args.action) {
    throw new Error('action requires {"app":"strapi","action":"name","args":{}}')
  }
  Action.args(args.args === undefined ? undefined : JSON.stringify(args.args))
}
const endpoint = process.env.ACDE_DEV || resolve('.acdev/dev.sock')
const socket = net.connect(endpoint)
const pending = new Map()
let nextId = 0
const abort = new AbortController()
const cancel = () => abort.abort()
// Like the official driver, actions have no response timeout: approval and
// progress may take time. SIGINT/SIGTERM use its cancellation handshake.
const timeout = setTimeout(() => socket.destroy(new Error(`Timed out connecting for ${op}`)), 30000)
function request(operation, body, update = () => {}, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const id = ++nextId
    const timer = timeoutMs === null ? undefined : setTimeout(() => {
      pending.delete(id)
      reject(new Error(`Timed out waiting for ${operation}`))
    }, timeoutMs)
    pending.set(id, { resolve, reject, update, timer })
    socket.write(JSON.stringify({ ...body, type: 'request', id, op: operation }) + '\n')
  })
}
socket.setEncoding('utf8')
socket.on('error', error => { console.error(error.message); process.exitCode = 1 })
socket.on('close', () => {
  clearTimeout(timeout)
  for (const item of pending.values()) {
    clearTimeout(item.timer)
    item.reject(new Error('Runtime socket closed before answering'))
  }
  pending.clear()
})
socket.on('connect', async () => {
  clearTimeout(timeout)
  try {
    if (op === 'quit') { socket.end(JSON.stringify({ type: 'quit' }) + '\n'); return }
    let result
    if (op === 'action') {
      process.once('SIGINT', cancel)
      process.once('SIGTERM', cancel)
      result = await Action.run({
        trace: { step: (_title, run) => run() },
        request: (body, update) => request('action', body, update, null),
      }, args.app, args.action, args.args, {
        signal: abort.signal,
        update: update => console.error(Action.updateLine(update)),
      })
      if (Action.failed(result)) process.exitCode = 1
    } else result = await request(op, args)
    console.log(JSON.stringify(result, null, 2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  } finally {
    process.removeListener('SIGINT', cancel)
    process.removeListener('SIGTERM', cancel)
    socket.end()
    // Cancellation can finish before the original request receives a reply.
    socket.destroy()
  }
})
let buffer = ''
socket.on('data', chunk => {
  buffer += chunk
  for (let index; (index = buffer.indexOf('\n')) !== -1;) {
    let message
    try { message = JSON.parse(buffer.slice(0, index)) }
    catch { socket.destroy(new Error('Runtime sent invalid JSON')); return }
    buffer = buffer.slice(index + 1)
    const item = pending.get(message.id)
    if (!item) continue
    if (message.type === 'update') { item.update(message.update); continue }
    if (message.type !== 'response') continue
    clearTimeout(item.timer)
    pending.delete(message.id)
    if (message.ok) item.resolve(message.result)
    else item.reject(new Error(message.error))
  }
})
