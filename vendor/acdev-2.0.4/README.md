# Official 2.0.4 sources

Unmodified files from [acdev v2.0.4, commit d42926c72fef81f4c6f4de27723802eef11b9b28](https://github.com/0x00-Community/acdev/tree/d42926c72fef81f4c6f4de27723802eef11b9b28/npm/src): `build/listen.ts`, `session/channel.ts`, `session/sockets.ts`, and `driver/action/index.ts`.

These files are AGPL-3.0-only; the upstream LICENSE is included here. The backend preload is bundled with Bun because the 2.0.4 native CLI still rejects app backends. Its runtime requires `acde-listen.js` beside the backend entry. The semantic client imports the official action helper with Node 24's TypeScript support, retaining its call IDs, result validation, progress and cancellation protocol.

The earlier `vendor/acdev-2.0.3` sources remain available for rollback; the 2.0.4 build does not use them.
