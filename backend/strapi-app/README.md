# Strapi application baseline

JavaScript application generated with `create-strapi-app@5.64.0`, matching
Strapi release 5.64.0 (upstream commit `a302b269a9e5579202caedb326aa54c7f777bd32`).
This directory is an independent npm project; use its `package-lock.json`.
The npm overrides pin the Strapi 5 release packages to 5.64.0, including Admin
and its transitive dependencies; otherwise permissive peer ranges can install
5.65.x alongside the intended baseline. Independently versioned design-system,
icons and other non-Strapi-5 packages keep their upstream versions.

## Run with Node.js

Use the verified Node.js 24.21.0 and npm 11.19.0 toolchain (engines allow Node.js 22–26). From this directory:

```sh
npm ci
cp .env.example .env
# Fill every empty secret in .env with independently generated values.
npm run build
npm run develop
```

Open `http://localhost:1337/admin` to register the first administrator.
Development mode retains the upstream Content-Type Builder, content manager,
watcher and restart behavior. `npm start` uses the built Admin for normal server
startup; use `npm run develop` when editing content types.

SQLite defaults to `.tmp/data.db`; local uploaded media lives in `public/uploads`.
Both are runtime data excluded from Git. Persist and back up both directories.
Keep `.env` private; `.env.example` documents the required configuration.

## API documentation

The official `@strapi/plugin-documentation@5.64.0` is explicitly enabled in
`config/plugins.js`. Manage API documentation in the Admin panel; its Swagger UI
is served at `/documentation` (also `/documentation/v1.0.0`). The plugin supplies
`swagger-ui-dist` transitively. API permissions retain upstream defaults: this
baseline does not grant public API access or configure a public find/Bearer flow.
Generated documentation under `src/extensions/documentation/documentation` is
created by the plugin on non-production startup or documentation regeneration.
Generated specifications and Swagger HTML are ignored by Git. For a production
package, generate documentation first in development and include these generated
directories; the plugin does not regenerate specifications on production startup.

## Integration boundary

The root project supplies the DopameOS wrapper in `src/server.js`, leaving Strapi
and Knex unchanged. The source application retains native `better-sqlite3` for
Node development and build-time documentation generation. During packaging,
`src/stage-backend.js` replaces only the shipped `node_modules/better-sqlite3`
directory with a relative link to the shipped `compat/better-sqlite3` package,
which implements the Knex driver surface with `bun:sqlite`. It then resolves the
driver from the packaged Knex entry and fails the build if that resolves anywhere
else. The compatibility files are copied unchanged from the SQLite module; the
native SQLite addon is absent from the finished package. Source npm dependencies
and their lockfile remain the independently runnable Node baseline.

The Bun backend has passed HTTP/API checks for first administrator registration,
three-field CTB creation and cluster reload, image upload through sharp, content
creation/publishing and persistence after restart, including a read-only package.
The final five-flow headless UI acceptance also passed; see the root README and
the external evidence-57 results for semantic navigation and persistence checks.
No API role permissions are granted by this wrapper. For later acceptance, grant
only `find` on the acceptance collection `migrationcheck` to Public, or use an
appropriately scoped Bearer token; do not enable all APIs or use a Full access
token. The planned fields are `title` (text), `body` (Markdown rich text) and
`cover` (single media); no acceptance schema or public permission is pre-seeded.

## Build the DopameOS package

From the repository root, with acdev 0.1.3 on PATH, Bun 1.4.5 and Node.js installed:

```sh
bun install --frozen-lockfile
npm ci --prefix backend/strapi-app
bun run check
bun run build
```

The build runs the upstream Admin build with Node, loads an isolated development
instance to generate the official documentation specifications and Swagger HTML,
runs `acdev build`, and copies every `backend.files` entry into `.acde` at its
original relative path. The temporary instance never listens and is removed.
`backend.files` includes the full application source, config, migrations, public
files, Admin build and node_modules (including templates and plugin assets).
Secrets and runtime databases are not packaged. Symlinks and executable modes
are preserved. The untrimmed Node baseline currently produces a large package.
The staging step also copies the built Admin to `web/admin`: libacde requires
ES modules to be local package assets, even when the page itself is served by
the backend. A small `/admin/dopame-entry.js` script runs before the upstream
Admin entry; it corrects acdev 0.1.3 retaining `/` in `location.pathname` after
following Strapi's `/admin` redirect. No upstream Admin JS is modified.

**acdev 0.1.3 limitation:** its CLI accepts `backend.files` but does not copy it;
the bundled schema/types also omit that field. `src/stage-backend.js` implements
the copy step using that declaration. Use `bun run build`, not a bare `acdev build`
as the final packaging step. Keep `acde.config.jsonc` in JSON-compatible syntax
for this small staging script. The runtime consumes the generated manifest as-is.
`bun run dev` builds and runs the completed `.acde` package, avoiding another build
of the source tree that would discard staged files. Stop it by running
`acdev stop` from `.acde`. The finished package requires Bun 1.4.5; the source
application above remains the Node entrypoint.

## Runtime directories and lifecycle

The acdev 0.1.3 Backend and Environment variables guides define `ACDE_APP_DATA`
as the writable backend data directory and `ACDE_APP_SOCKETS` as its private socket
directory. The wrapper requires both; it never guesses an XDG path or opens a TCP
fallback. The page entry `/` is served by Strapi and redirects to `/admin`; the
documentation page is `/documentation`. The site URL and allowed CORS origin are
`http://acde.local`, and the host setting is `127.0.0.1`.

On first launch, `$ACDE_APP_DATA/strapi` is initialized by atomic rename, with
writable copies of `src` (including API schemas and extensions), `database` and
`public`, plus `.tmp` and independently generated persistent secrets in `.env`.
Copies are made writable even when the installation is read-only. Later launches
never reseed those directories, including files the user deleted. Release-owned
config/package metadata are refreshed; `node_modules` and the prebuilt `build`
directory link to the installed package so plugin resolution retains its original
layout. User source, migrations, uploads, database and secrets stay in the data
directory. Back up that whole directory; schema upgrades require explicit migration
rather than automatically copying a new seed over it. Only one backend primary
should own an application's data directory at a time (the acdev runtime ensures it).

The wrapper explicitly runs development mode with the upstream `develop` function,
`watchAdmin: false` and `buildAdmin: false`; Content-Type Builder and the source
watcher remain enabled. `node:cluster` forks the same bundled entry with the
`strapi-worker` argument, retaining the upstream `reload → kill → killed → fork`
message sequence. The socket adapter adds exclusive worker ownership and delegates
to the official `acde-listen.js` preload, preserving its mapping and stale socket
cleanup. Children remain in the runtime's process group. The primary retires old
workers after their shutdown acknowledgement and handles SIGTERM/SIGINT, escalating
to SIGKILL for workers that do not stop before the runtime's three-second deadline.

For diagnosis of the built Bun wrapper, supply isolated data and socket
directories and run `bun --preload ./.acde/backend/acde-listen.js
./.acde/backend/server.js`; inspect it with `curl --unix-socket
"$ACDE_APP_SOCKETS/1337.sock" http://acde.local/admin/init`. Set those variables
in the environment first. For the runtime window use `bun run dev`, or after a
completed build, `acdev dev .acde --headless` for inspection without a window.
