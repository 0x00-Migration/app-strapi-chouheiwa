import net from 'node:net'
import http from 'node:http'
import https from 'node:https'
import tls from 'node:tls'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

// The acdev preload normally maps numeric ports. Cluster must not retain a
// shared listening handle across Strapi's destroy/fork cycle, so give this
// worker exclusive ownership of the same documented private socket.
export function installSocketAdapter() {
  const directory = process.env.ACDE_APP_SOCKETS
  if (!directory) throw new Error('ACDE_APP_SOCKETS is required; TCP fallback is disabled')
  if (!globalThis[Symbol.for('acde.listen')]) {
    throw new Error('Load the packaged acde-listen.js preload before starting the backend')
  }
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const socket = join(resolve(directory), `${process.env.PORT || '1337'}.sock`)
  if (Buffer.byteLength(socket) > 103) throw new Error(`Unix socket path is too long: ${socket}`)
  for (const Server of [net.Server, http.Server, https.Server, tls.Server]) {
    if (!Object.hasOwn(Server.prototype, 'listen')) continue
    const original = Server.prototype.listen
    Server.prototype.listen = function (...args) {
      const options = args[0]
      const port = typeof options === 'object' && options !== null ? options.port : options
      if (String(port) === String(process.env.PORT || '1337')) {
        const callback = args.findLast(value => typeof value === 'function')
        const mapped = typeof options === 'object' ? { ...options } : { port: Number(port), host: '127.0.0.1' }
        const backlog = args.slice(1).find(value => typeof value === 'number')
        if (backlog !== undefined) mapped.backlog = backlog
        // Keep acdev's own socket mapping, stale-socket cleanup, address facade
        // and runtime announcements. Only cluster handle ownership changes.
        return original.call(this, { ...mapped, exclusive: true }, ...(callback ? [callback] : []))
      }
      return original.apply(this, args)
    }
  }
  return socket
}
