# Strapi for Dopame OS

将 Strapi 5.64.0 的本地内容管理、模型编辑、媒体上传与 API 文档迁移到 Dopame OS。审核结构遵循 [Star Hunter 选手指南](https://0x00.community/zh-CN/events/star-hunter/guide/)。

## 原项目

- 地址：[strapi/strapi](https://github.com/strapi/strapi)。原作者及署名：Copyright (c) 2015-present Strapi Solutions SAS。
- 版本：Release 5.64.0；[固定提交 a302b269a9e5579202caedb326aa54c7f777bd32](https://github.com/strapi/strapi/commit/a302b269a9e5579202caedb326aa54c7f777bd32)。[upstream/strapi](upstream/strapi) 是指向该提交的 git submodule，采用 detached HEAD，不跟随分支升级。
- 许可证：根 [LICENSE](LICENSE) 原样保留上游版权声明、Community Edition 的 MIT Expat 条款和 Enterprise Edition 例外；另保留 [企业版许可证](LICENSE.strapi-enterprise)。各组件和依赖仍遵循自身许可证，不将全部 Strapi 代码统一描述成 MIT。本迁移没有启用企业付费能力或新增云服务依赖。
- 构建使用 `backend/strapi-app/package-lock.json` 锁定的 npm 发布包；子模块供源码、版本和许可证复核，不用它重编译整个上游仓库。

## 改了什么

| 适配 | 原因与说明 |
| --- | --- |
| better-sqlite3 → bun:sqlite | 随包 Bun 使用自有兼容包，Node 构建保留原生驱动；见 [01](patches/01-bun-sqlite.md) |
| 可写项目根和数据目录 | 让模型编辑、上传、数据库与密钥写入 ACDE_APP_DATA；见 [02](patches/02-writable-project.md) |
| cluster / socket | 保留 Strapi 模型重载，避免共享监听句柄阻塞 worker 替换；见 [03](patches/03-cluster-socket.md) |
| Admin 入口与 window.event | 处理根路径重定向、React 事件赋值和包内静态资源；见 [04](patches/04-admin-entry.md) |
| backend.files staging | 补齐 acdev 0.1.3 的随包文件复制；见 [05](patches/05-backend-files.md) |

[patches/](patches/README.md) 按主题提供实现位置、原因和验证边界。没有直接修改上游 Strapi / Knex JS，也没有需要应用到上游源码的 diff；实际适配在 `src/`、`compat/` 和项目配置中。打包时只调整生成的 Admin HTML、资源与驱动链接，不制作无意义源码补丁。

## 构建与运行

需要 Linux 上可用的 acdev 0.1.3、Bun 1.4 或更新版本（本项目声明 `bun@1.4.5`），以及 Node.js 24.21.0、npm 11.19.0（后端 engines 允许 Node.js 22–26，但交付锁文件以此工具链验证）；原生 better-sqlite3 构建还需平台对应的编译工具。acdev 应位于 PATH。在本仓库根执行：

```sh
git submodule update --init --recursive
npm ci --prefix backend/strapi-app
bun install --frozen-lockfile
bun run check
bun run build
acdev dev .acde
```

`bun run build` 依次执行 `node src/prepare-package.js`、`acdev build`、`node src/stage-backend.js`。第一步构建 Admin，并在隔离临时项目中生成官方 Documentation 规范和 Swagger 页面；最后一步复制 `backend.files` 声明的文件、替换包内 SQLite 驱动并准备 Admin 静态资源。**acdev 0.1.3 原生忽略 backend.files 的文件复制，src/stage-backend.js 是必要步骤**；仅运行 `acdev build` 不能得到完整交付包。

最终包位于 `.acde/`，既有构建约 **815 MB**，大小随依赖和产物变化。`bun run dev` 会先完整构建再启动；已有包可直接执行上述 `acdev dev .acde`。不要将 `.acde/`、node_modules、密钥或数据库提交到源码仓库。

[CI](.github/workflows/check.yml) 固定 Node.js 24.21.0 与 npm 11.19.0，以匹配本地锁文件解析行为；runner 默认工具链曾把可选 date-fns peer 判为锁文件缺项，因此不依赖 runner 的默认 npm。CI 保留原有 acdev 0.1.3、Bun setup 配置和固定 action SHA，顺序执行上述 npm 安装、Bun 锁文件安装、check 和完整 build，并上传 `.acde/` 到该次运行的 Artifacts。现有 setup-bun 未额外固定 bun-version；本次不改变它的版本选择行为。

## 服务

- 随包：Strapi 5.64.0 及其同版 Documentation、Users & Permissions 等依赖，通过 Bun 运行；SQLite 来自该 Bun 运行时的 `bun:sqlite`，无独立数据库守护进程，也不额外固定一个 SQLite 服务版本。
- 通信：配置的逻辑端口是 1337，acdev preload 将监听映射到 AF_UNIX `$ACDE_APP_SOCKETS/1337.sock`。cluster worker 独占该监听句柄；缺少运行时 socket 环境时拒绝启动，不退回公开 TCP。页面在 `http://acde.local` 访问 Admin 与同源 API，ES 模块和 Admin 静态资源从安装包加载。
- 持久化：可写项目为 `$ACDE_APP_DATA/strapi`，默认数据库在 `.tmp/data.db`，上传在 `public/uploads`，模型在 `src/api`。首次运行生成密钥，不要求把开发机 `.env` 交付给使用者。
- 现场安装服务：无。无需另装 PostgreSQL、MySQL 或 Redis。上游配置模板中的其他数据库选项不代表本迁移已验证外部数据库连接。
- 为支持 Content-Type Builder，后端保留 development 模式；关闭运行时 Admin 编译、依赖安装、遥测和自动打开浏览器。

## 核心功能怎么验

以下是 2026-12-03 最终包真实 UI 验收的复现步骤，使用全新的隔离应用数据，避免在已有内容库中混入测试模型。已完成 npm ci、bun run check、bun run build，并在全新 XDG_DATA_HOME / ACDE_STORAGE 下执行 acdev headless 验收，五项均为 PASS。

1. **首次管理员注册**：启动包，在首次注册页填写管理员信息并提交 → 进入已登录的 Strapi Home。证据：`01-home.png`、`01-home.txt`。
2. **内容模型创建**：进入 Content-Type Builder，新建集合类型 `migrationcheck`，依次添加 `title`（Text）、`body`（Rich Text / Markdown）、`cover`（Single media），保存 → 模型出现，真实 cluster reload 后页面恢复且三字段保留。证据：`06-schema.png`、`02-after-reload.txt`。
3. **内容和媒体**：Content Manager 新建 title 为 `MC-V1`、body 为 `Version 1 body` 的记录，通过文件选择器上传 PNG 至 cover，保存并发布；另建 `MC-DRAFT` 只保存 → 列表同时显示已发布和草稿，媒体关联存在。证据：`03-published-and-draft.png`、`03-upload.txt`。
4. **权限和 API 文档**：Settings → Users & Permissions → Roles → Public，只启用 `migrationcheck.find` 并保存；Documentation 打开 Swagger，展开 `GET /migrationchecks`，点击 Try it out → Execute → HTTP 200，仅返回 MC-V1，草稿不出现。证据：`04-public-find-only.png`、`04-get-v1.png`、`04-get-v1-dom.txt`。入口适配已修复侧栏零高度布局；通过 inspect 找到 Roles 链接并用 act click 进入，禁止用 location.assign 绕过导航。最终验收通过直接点击进入 Roles，打开模型对话框后控制台无 DialogTitle 错误。
5. **草稿与发布隔离**：将已发布记录改为 `MC-V2` / `Version 2 body`，只 Save → Admin 显示 Modified，Swagger 再次 Execute 仍读到 MC-V1；再 Publish → API 返回 MC-V2，MC-DRAFT 仍不出现。证据：`05-modified.png`、`05-get-modified-dom.txt`、`05-get-published-dom.txt`。

另已执行完整停止与重启（Swagger 返回 Admin 也通过停止/重启完成，没有使用脚本跳转）：重新登录后仍看到 V2、草稿和 96×96 PNG；最终清理检查无剩余 worker、session 进程和 socket，隔离测试数据已移除；密钥文件只比较 inode、mtime、大小和权限，重启前后相同，未读取内容。证据：`06-persisted-list.png`、`06-persisted-v2.txt`、`99-final-process-socket-check.json`。

本次最终审核证据保存在 `/home/chouheiwa/.orca/bots/dopameos/.kimi-code/evidence-57/`；此前 Item #56 记录仅作历史参考，汇总为 `08-results.json`。这些文件未打包或入库；上述文件名供审核者在该证据集内定位，不是仓库相对链接。已记录的非阻断现象包括上游 React Router、useRBAC 和 styled-components 警告、可选 preview/AI localization 端点 404 和外部 GitHub release 请求 CORS 错误。

## 新功能

没有新增原项目之外的产品功能。SQLite 兼容层、运行目录、重载通信和资源 staging 都是迁移适配；使用上游已有的内容管理、媒体、文档与发布能力。

## 总管

**总管能操作（UI 证据）**：既有验收通过语义树识别 navigation、link、form、textbox、button、tab 等角色和名字，包括 Content Manager、Content-Type Builder、Documentation、title、Save、Publish、draft / published。入口适配已修复侧栏零高度隐藏布局，并为对话框关联真实标题、移除无效描述引用；本次已使用 inspect / act / query / choose 的语义操作验证 Roles 可直接点击，且模型对话框无 DialogTitle 错误；只读 eval 仅提取 Swagger 已显示的响应及图片尺寸，不用于业务操作或导航。Markdown 编辑器仍按上游提供的 Editor 名称定位，不宣称所有控件完全满足无障碍标准。

本迁移的入口脚本解决 window.event、路由、侧栏布局与对话框标签问题；其余名字和角色主要由上游 Admin 提供。

**总管能调用（下一版本计划）**：当前 acdev 0.1.3 没有 `action` 命令；本包没有声明 actions 或注册 action handlers，也未验收自然语言接口调用。待后续版本提供接口后，计划覆盖查询已发布内容、创建草稿、发布指定记录三项，并实现参数校验、权限与必要审批，再独立验收。目前不提供可执行的 `acdev action` 示例，不将 UI 操作等同于接口调用。

## AI 工具

使用了 **Qoder 国际版、Codex、Kimi K3.1 Pro High**，辅助迁移实现、排查兼容问题、验证和整理交付文档。已完成与未完成范围以源码和验收证据为准。
