# backend.files 与原生打包

实现：[src/prepare-package.js](../src/prepare-package.js)、[acde.config.jsonc](../acde.config.jsonc)。

acdev 1.2.3 原生 `acdev build` 直接支持应用后端：用 Bun 打包 backend.entry、生成官方 manifest、在后端入口旁生成官方 `acde-listen.js` preload，并按 backend.files 清单原样复制资源。2.0.4 时代的手写 manifest 构建器（src/build-package.js）与包内 staging（src/stage-backend.js）已移除；vendor 的 2.0.3/2.0.4 preload 源码一并移除，preload 完全由官方 CLI 生成。官方 tag v1.2.3 对应提交 `a232e29dee61f971d0408ff337aef6436e86ed31`；生成的 preload 为 AGPL-3.0-only，官方许可证与说明经 [vendor/acdev-1.2.3](../vendor/acdev-1.2.3/README.md) 随包分发。

由于原生构建器不做包内改写，两项适配前移到 prepare 阶段：SQLite 兼容包安装进源 node_modules（见 [01](01-bun-sqlite.md)），Admin 入口脚本与 action handlers 注入生成的 Admin build（见 [04](04-admin-entry.md)）。`bun run build` = prepare → `acdev build` → `acdev check .acde`；`bun run dev` = prepare → 官方 `acdev dev`（同一原生构建，另加热重载与会话注册）。

backend.files 仍声明配置、种子源码、依赖、Admin build 与入口文件；构建器警告后端体积（约 562 MB，主要来自 Strapi node_modules），这是随包完整 Strapi 的已知代价。构建临时项目在 finally 中销毁，避免依赖现有开发数据库。