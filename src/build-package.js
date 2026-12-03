import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

// acdev 2.0.4's CLI only builds static apps. Its runtime still accepts the
// official app backend manifest; assemble that package using the pinned Bun.
const root = resolve(import.meta.dir, '..')
const config = JSON.parse(readFileSync(resolve(root, 'acde.config.jsonc'), 'utf8'))
const output = resolve(root, '.acde')
rmSync(output, { recursive: true, force: true })
mkdirSync(resolve(output, 'backend'), { recursive: true })
for (const [entry, name] of [
  [config.backend.entry, 'server.js'],
  ['vendor/acdev-2.0.4/build/listen.ts', 'acde-listen.js'],
]) {
  const result = await Bun.build({ entrypoints: [resolve(root, entry)], target: 'bun', packages: 'external' })
  if (!result.success) throw new AggregateError(result.logs, `Could not bundle ${entry}`)
  if (result.outputs.length !== 1) throw new Error(`Expected one bundle for ${entry}`)
  await Bun.write(resolve(output, 'backend', name), result.outputs[0])
}
writeFileSync(resolve(output, 'backend/package.json'), '{"type":"module"}\n')
for (const [source, target] of [['LICENSE', 'acdev-LICENSE'], ['README.md', 'acdev-SOURCE.md']]) {
  writeFileSync(resolve(output, 'backend', target), readFileSync(resolve(root, 'vendor/acdev-2.0.4', source)))
}
const prefix = `/app/${config.id}/`
writeFileSync(resolve(output, 'package.json'), JSON.stringify({
  name: 'strapi-dopameos', version: '0.0.0', private: true,
  acde: {
    apiLevel: 1,
    apps: [{ id: config.id, label: config.label, icon: config.icon, entry: prefix,
      capabilities: config.capabilities,
      ...(config.actions && { actions: config.actions }),
      backend: { entry: `${prefix}backend/server.js`, port: config.backend.port, runtime: 'bun' },
    }],
    assets: { [`${prefix}backend/`]: ['backend'], [prefix]: ['web'] },
  },
}, null, 2) + '\n')
await import('./stage-backend.js')
