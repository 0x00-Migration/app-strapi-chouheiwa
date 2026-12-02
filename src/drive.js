import net from 'node:net'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Official 2.0.3 hostwin dev.rs JSON-lines protocol. This is a client, not an
// injected DOM driver: snapshot/query/act/choose run inside the official runtime.
const op = process.argv[2]
if (!op) throw new Error('Usage: bun run ui <snapshot|query|act|choose|console|eval|quit> [JSON|-]')
const args = JSON.parse(process.argv[3] === '-' ? readFileSync(0, 'utf8') : process.argv[3] || '{}')
const endpoint = process.env.ACDE_DEV || resolve('.acdev/dev.sock')
const socket = net.connect(endpoint)
const timeout = setTimeout(() => socket.destroy(new Error(`Timed out waiting for ${op}`)), 30000)
socket.setEncoding('utf8')
socket.on('error', error => { clearTimeout(timeout); console.error(error.message); process.exitCode = 1 })
socket.on('connect', () => {
  socket.write(JSON.stringify(op === 'quit' ? { type: 'quit' } : { ...args, type: 'request', id: 1, op }) + '\n')
  if (op === 'quit') { clearTimeout(timeout); socket.end() }
})
let buffer = ''
socket.on('data', chunk => {
  buffer += chunk
  for (let index; (index = buffer.indexOf('\n')) !== -1;) {
    const message = JSON.parse(buffer.slice(0, index))
    buffer = buffer.slice(index + 1)
    if (message.type !== 'response' || message.id !== 1) continue
    clearTimeout(timeout)
    socket.end()
    if (!message.ok) { console.error(message.error); process.exitCode = 1; return }
    console.log(JSON.stringify(message.result, null, 2))
  }
})
