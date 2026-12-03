# better-sqlite3 → bun:sqlite

实现：[compat/better-sqlite3/index.js](../compat/better-sqlite3/index.js)、[src/prepare-package.js](../src/prepare-package.js)。

`src/prepare-package.js` 在任何构建之前把兼容包复制为 `backend/strapi-app/node_modules/better-sqlite3`，并把 npm 安装的原生 better-sqlite3 12.11.1 保留为同目录的 `better-sqlite3-native`。acdev 1.2.3 原生构建器按原样复制 backend.files，因此随包 Bun 后端直接解析到兼容包；Node 准备阶段（Documentation 生成）中兼容包检测到非 Bun 环境即委托 `better-sqlite3-native`，原生驱动不变。`npm ci` 恢复原始布局，prepare 幂等重放。脚本通过 Knex 的模块解析器检查解析目标。Strapi 和 Knex 的 JS 文件保持原样。

兼容包在 Bun 下使用 `bun:sqlite`，实现当前 Knex 路径所需的 Database、prepare、all、run、reader、safeIntegers、defaultSafeIntegers、close 和 SqliteError。它默认开启外键，将 BLOB 转成 Buffer，并把 SQLite 扩展 errno 归一为主错误码；忽略 nativeBinding，因为 Bun 不加载该 Node 原生插件。

这是面向本项目依赖路径的接口子集，不声称完整兼容 better-sqlite3 全部 API。既有验收覆盖模型创建、数据保存、发布与草稿隔离以及重启持久化；没有因此推导出未测试接口也兼容。