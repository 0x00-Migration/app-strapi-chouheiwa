# backend.files staging

实现：[src/prepare-package.js](../src/prepare-package.js)、[src/build-package.js](../src/build-package.js)、[src/stage-backend.js](../src/stage-backend.js)、[acde.config.jsonc](../acde.config.jsonc)。

acdev 2.0.3 原生 CLI 的 [build.mjs](https://github.com/0x00-Community/acdev/blob/v2.0.3/scripts/cli/build.mjs#L76) 拒绝配置了 backend 的项目，但同版运行时仍实现 app manifest 的 backend.entry、port、runtime 和私有 socket 生命周期。根 `bun run build` 先构建 Admin 并在隔离临时项目生成官方 Documentation 规范与 Swagger HTML，再由项目构建器使用 Bun 打包后端并生成官方 manifest，执行 staging，最后通过 `acdev check .acde` 校验最终包。

运行时要求后端入口旁存在 acde-listen.js。其来源是 [vendor/acdev-2.0.3](../vendor/acdev-2.0.3/README.md) 中固定提交的三份官方原始文件，构建时重新打包；没有使用旧版生成文件或旧版运行时。这些官方源码单独保留 AGPL-3.0-only 许可证。

staging 以 backend.files 为清单复制配置、种子源码、依赖、Admin build、兼容包和入口文件；检查路径位于项目内部且文件存在。随后替换包内 SQLite 驱动、校验 Knex 解析、准备本地 Admin 静态资源。构建临时项目在 finally 中销毁，避免依赖现有开发数据库。

`src/stage-backend.js` 是本版本交付的必要步骤，CI 和本地都必须通过 `bun run build` 执行。未来 CLI 支持后端与 backend.files 后，需核对等价打包结果再移除此步骤。
