# Official 2.0.3 backend preload

Unmodified sources from [acdev v2.0.3](https://github.com/0x00-Community/acdev/tree/560d27b74e312735d83e1cd940cbfd195ebb9aa7/npm/src): `build/listen.ts`, `session/channel.ts`, and `session/sockets.ts`.

These files are AGPL-3.0-only; the upstream LICENSE is included here. The project bundles them with Bun because the 2.0.3 native CLI does not package app backends. The 2.0.3 runtime explicitly requires `acde-listen.js` beside the backend entry. No 0.1.3 runtime or generated preload is used.
