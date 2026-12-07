import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { randomBytes } from 'node:crypto'

function makeWritable(path) {
  const stat = lstatSync(path)
  if (stat.isSymbolicLink()) return
  chmodSync(path, stat.mode | (stat.isDirectory() ? 0o700 : 0o600))
  if (stat.isDirectory()) for (const name of readdirSync(path)) makeWritable(join(path, name))
}

// Only the initial seed copies mutable files. In particular a deleted content
// type must not reappear after restart or a package update.
export function prepareProject(bundleRoot, dataRoot) {
  if (!dataRoot) throw new Error('ACDE_APP_DATA is required; refusing to write into the installation')
  const seed = join(bundleRoot, 'backend/strapi-app')
  const target = join(resolve(dataRoot), 'strapi')
  mkdirSync(dataRoot, { recursive: true, mode: 0o700 })
  if (!existsSync(join(target, '.seeded'))) {
    if (existsSync(target)) throw new Error(`Unrecognized existing project: ${target}; refusing to overwrite it`)
    const staging = `${target}.initializing`
    rmSync(staging, { recursive: true, force: true })
    mkdirSync(staging, { mode: 0o700 })
    for (const name of ['src', 'database', 'public']) {
      cpSync(join(seed, name), join(staging, name), { recursive: true })
      makeWritable(join(staging, name))
    }
    mkdirSync(join(staging, '.tmp'), { recursive: true })
    const secret = () => randomBytes(32).toString('base64')
    const secrets = {
      APP_KEYS: `${secret()},${secret()},${secret()},${secret()}`,
      API_TOKEN_SALT: secret(), ADMIN_JWT_SECRET: secret(),
      TRANSFER_TOKEN_SALT: secret(), JWT_SECRET: secret(), ENCRYPTION_KEY: secret(),
    }
    writeFileSync(join(staging, '.env'), Object.entries(secrets).map(([key, value]) => `${key}=${JSON.stringify(value)}`).join('\n') + '\n', { mode: 0o600 })
    writeFileSync(join(staging, '.seeded'), 'strapi-5.64.0\n')
    renameSync(staging, target)
  }
  // These are release-owned files; user schemas, extensions, migrations,
  // uploads, database and secrets remain in the writable project untouched.
  for (const name of ['config', 'package.json', 'jsconfig.json', 'favicon.png']) {
    cpSync(join(seed, name), join(target, name), { recursive: true })
    makeWritable(join(target, name))
  }
  // Release-owned plugins (dopame-extras) ship with the package and must stay
  // current across updates and on data dirs seeded before they existed. User
  // schemas live in src/api and are never touched here.
  const seedPlugins = join(seed, 'src/plugins')
  if (existsSync(seedPlugins)) {
    for (const name of readdirSync(seedPlugins)) {
      const destination = join(target, 'src/plugins', name)
      rmSync(destination, { recursive: true, force: true })
      cpSync(join(seedPlugins, name), destination, { recursive: true })
      makeWritable(destination)
    }
  }
  for (const name of ['node_modules', 'build']) {
    const destination = join(target, name)
    rmSync(destination, { recursive: true, force: true })
    symlinkSync(join(seed, name), destination, 'dir')
  }
  const metadata = JSON.parse(readFileSync(join(target, 'package.json'), 'utf8'))
  if (metadata.dependencies['@strapi/strapi'] !== '5.64.0') throw new Error('Expected Strapi 5.64.0')
  return target
}
