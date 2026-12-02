# backend.files staging

实现：[src/prepare-package.js](../src/prepare-package.js)、[src/stage-backend.js](../src/stage-backend.js)、[acde.config.jsonc](../acde.config.jsonc)。

acdev 0.1.3 接受 backend.files 配置但原生构建未复制这些文件，直接执行 `acdev build` 会得到不完整的 Strapi 包。根 `bun run build` 先构建 Admin 并在隔离临时项目生成官方 Documentation 规范与 Swagger HTML，再执行 acdev build，最后运行 staging。

staging 以 backend.files 为清单复制配置、种子源码、依赖、Admin build、兼容包和入口文件；检查路径位于项目内部且文件存在。随后替换包内 SQLite 驱动、校验 Knex 解析、准备本地 Admin 静态资源。构建临时项目在 finally 中销毁，避免依赖现有开发数据库。

`src/stage-backend.js` 是本版本交付的必要步骤，CI 和本地都必须通过 `bun run build` 执行。现有最终包约 815 MB，主要包含 Strapi 依赖与 Admin 资源；大小是既有构建记录，不是本次轻量检查重新测量。未来 CLI 支持 backend.files 后，需核对等价打包结果再移除此步骤。
