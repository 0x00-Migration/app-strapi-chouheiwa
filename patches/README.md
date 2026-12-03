# 适配索引

这里按主题记录迁移改动、对应源码及验证边界。上游保存在固定提交的 [Strapi 子模块](../upstream/strapi)，不在其中编辑文件，也不直接修改安装依赖中的 Strapi / Knex JavaScript。

本次适配由仓库自有启动层、兼容包和打包脚本实现，没有需要对上游源码执行 `git apply` 的差异。因此这里提供可审查的适配说明，不生成空补丁或伪造源码补丁。构建使用锁定的 npm 发布包；子模块用于溯源与许可证复核，不参与重新编译整个 Strapi monorepo。

| 主题 | 实现及原因 |
| --- | --- |
| [01 SQLite](01-bun-sqlite.md) | 用 Bun 内置 SQLite 满足 Knex 所需的 better-sqlite3 接口 |
| [02 可写项目](02-writable-project.md) | 将模型、上传、密钥和数据库移到应用数据目录 |
| [03 进程与通信](03-cluster-socket.md) | 保留 Strapi 重载流程，避免 cluster 共享监听句柄 |
| [04 Admin 入口](04-admin-entry.md) | 规范入口路径、适配 window.event、随包提供 Admin 资源 |
| [05 原生打包](05-backend-files.md) | acdev 1.2.3 原生 build 生成官方运行时包并复制 backend.files |
| [06 官方验收入口](06-runtime-driver.md) | 使用官方 1.2.3 dev / inspect / act / query / choose / action 命令 |

这些说明对应当前源码；五项 UI 验收及其限制见 [README](../README.md)。
