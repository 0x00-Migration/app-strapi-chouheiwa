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
| 运行时语义驱动 | 通过官方私有调试协议提供 snapshot / query / act / choose；见 [06](patches/06-runtime-driver.md) |
| backend.files staging | 生成 acdev 2.0.4 官方运行时包，复制后端资源；见 [05](patches/05-backend-files.md) |

[patches/](patches/README.md) 按主题提供实现位置、原因和验证边界。没有直接修改上游 Strapi / Knex JS，也没有需要应用到上游源码的 diff；实际适配在 `src/`、`compat/` 和项目配置中。打包时只调整生成的 Admin HTML、资源与驱动链接，不制作无意义源码补丁。

## 构建与运行

需要 Linux 上的官方 acdev **2.0.4**、Bun **1.4.5**、Node.js **24.21.0** 与 npm **11.19.0**；原生 better-sqlite3 构建还需平台编译工具。安装器验证每份归档的官方 SHA256SUMS，无需 sudo：

```sh
curl -fsSL https://dl.0x00.community/agentcomputer/acdev/install.sh -o /tmp/install-acdev.sh
sh /tmp/install-acdev.sh --version 2.0.4
export PATH="$HOME/.acdev/bin:$PATH"
acdev --version
acdev runtime doctor
git submodule update --init --recursive
npm ci --prefix backend/strapi-app
bun install --frozen-lockfile
bun run check
bun run build
acdev runtime app .acde
```

本机默认 `~/.acdev/current` 指向 `~/.acdev-2.0.4/versions/2.0.4`，CLI、runtime 和 SDK 均为 2.0.4。旧安装保留在 `~/.acdev-2.0.3/versions/2.0.3`；需要回退时可执行 `ln -sfn "$HOME/.acdev-2.0.3/versions/2.0.3" "$HOME/.acdev/current"`，同时恢复项目的 2.0.3 SDK 锁文件与构建器版本。不要混用两个版本的工具链。

已核对官方 2.0.4 归档布局及 SHA256SUMS：SDK `acde-api-2.0.4.tar.gz` 为 `6019522715b6e2dd209c6841a3fbb56fa9a78178b72529333a0f6489da4626e8`，CLI `acdev-2.0.4.tar.gz` 为 `fe0d40eca50c495af2e31d3c0e2e28f3a7b77e2bd44931cf3d7110e108e8bcd3`，Linux x86_64 runtime 为 `2141e375348857910ffcb6b94b96bca845449461e3aa7bc50f32922c21f944c8`。安装器还验证 guest 和 tools 归档；源码固定在官方 tag v2.0.4 对应提交 `d42926c72fef81f4c6f4de27723802eef11b9b28`。

`bun run check` 先生成 Admin 和文档产物，因为 2.0.4 会检查 backend.files 中的生成目录是否存在，干净检出不能跳过这一步。

2.0.4 的原生 CLI 只打包静态应用，但同版运行时支持 manifest 中的应用后端。`bun run build` 构建 Admin、在隔离临时项目中生成官方 Documentation 与 Swagger，再通过 [src/build-package.js](src/build-package.js) 使用 Bun 打包后端、生成官方 manifest、执行 backend.files staging，最后运行 `acdev check .acde`。直接执行 `acdev build` 会拒绝 backend 配置，必须使用项目构建命令。详见 [05](patches/05-backend-files.md)。

后端 preload 从固定 v2.0.4 提交的[官方原始文件](vendor/acdev-2.0.4/README.md)重新构建，保留其 AGPL-3.0-only 许可证；没有混用旧版 CLI、运行时或生成文件。最终包位于 `.acde/`，不要提交它、node_modules、密钥或数据库。运行时从 PATH 找到 Bun；本机及 CI 使用固定的 1.4.5。

开发与语义验收使用 `bun run start`（启动现有包）或 `bun run dev`（先构建）。另一个终端执行 `bun run ui snapshot`、`bun run ui query`、`bun run ui act`、`bun run ui choose`，结束用 `bun run ui quit`。它们连接官方运行时的 ACDE_DEV 私有 socket，补齐 CLI 封装缺口；协议、ref 和标准输入用法见 [06](patches/06-runtime-driver.md)。官方 `acdev doctor` 未实现，诊断入口为 `acdev runtime doctor`。

[CI](.github/workflows/check.yml) 固定上述工具链及 action SHA，按官方发布工作流安装 GStreamer、PipeWire、GLib 和 Fontconfig 运行库，通过官方安装脚本安装 2.0.4 并验证发布归档 SHA-256，执行 npm ci、Bun frozen install、check、完整 build，最后上传 `.acde/`。SDK 使用官方 2.0.4 tarball 和 Bun 锁文件；CLI 仍会提示建议使用本地 `.acde-sdk`，这是路径形式提示，版本匹配且 check 通过。

## 服务

- 随包：Strapi 5.64.0 及其同版 Documentation、Users & Permissions 等依赖，通过 Bun 运行；SQLite 来自该 Bun 运行时的 `bun:sqlite`，无独立数据库守护进程，也不额外固定一个 SQLite 服务版本。
- 通信：配置的逻辑端口是 1337，acdev preload 将监听映射到 AF_UNIX `$ACDE_APP_SOCKETS/1337.sock`。cluster worker 独占该监听句柄；缺少运行时 socket 环境时拒绝启动，不退回公开 TCP。页面在 `http://acde.local` 访问 Admin 与同源 API，ES 模块和 Admin 静态资源从安装包加载。
- 持久化：可写项目为 `$ACDE_APP_DATA/strapi`，默认数据库在 `.tmp/data.db`，上传在 `public/uploads`，模型在 `src/api`。首次运行生成密钥，不要求把开发机 `.env` 交付给使用者。
- 现场安装服务：无。无需另装 PostgreSQL、MySQL 或 Redis。上游配置模板中的其他数据库选项不代表本迁移已验证外部数据库连接。
- 为支持 Content-Type Builder，后端保留 development 模式；关闭运行时 Admin 编译、依赖安装、遥测和自动打开浏览器。

## 核心功能怎么验

2026-12-03 使用官方 2.0.4 最终包、全新隔离 XDG_DATA_HOME / ACDE_STORAGE 完成以下五项 UI 回归及三个 actions 验收。依赖安装、check、完整 build 和最终包校验均通过；actions 使用项目客户端及官方运行时协议，未声称完成总管自然语言或 VM 系统代理审批验收。

1. **首次管理员注册**：启动包，在首次注册页填写管理员信息并提交 → 进入已登录的 Strapi Home。
2. **内容模型创建**：action 创建 `migrationcheck` 并确认 worker 更换；再通过 Content-Type Builder UI 新建独立的 `uiregression`，依次添加 `title`（Text）、`body`（Rich Text / Markdown）、`cover`（Single media），保存 → 模型出现，真实 cluster reload 后页面恢复且三字段保留。
3. **内容和媒体**：Content Manager 新建 title 为 `MC-V1`、body 为 `Version 1 body` 的记录，通过文件选择器上传 PNG 至 cover，保存并发布；另建 `MC-DRAFT` 只保存 → 列表同时显示已发布和草稿，媒体关联存在。
4. **权限和 API 文档**：Settings → Users & Permissions → Roles → Public，只启用 `migrationcheck.find` 并保存；Documentation 打开 Swagger，展开 `GET /migrationchecks`，点击 Try it out → Execute → HTTP 200，返回 MC-V1 和此前 action 已发布的 ACTION-V2，两份独立草稿均不出现。入口适配已修复侧栏零高度布局；通过 inspect 找到 Roles 链接并用 act click 进入，禁止用 location.assign 绕过导航。最终验收通过直接点击进入 Roles，打开模型对话框后控制台无 DialogTitle 错误。
5. **草稿与发布隔离**：将已发布记录改为 `MC-V2` / `Version 2 body`，只 Save → Admin 显示 Modified，Swagger 再次 Execute 仍读到 MC-V1；再 Publish → API 返回 MC-V2，MC-DRAFT 仍不出现。

重启持久化验证也已 PASS（包括密钥文件 inode、大小、mtime 和 0600 权限不变，未读取密钥内容）。复现时完整停止并重启应用，再次登录 → 管理员、模型、V2、草稿与已上传 PNG 均保留；测试结束后停止应用，确认无残留 worker 或 socket，再清理本次隔离数据。

已记录的非阻断现象包括上游 React Router、useRBAC 和 styled-components 警告、可选 preview/AI localization 端点 404 和外部 GitHub release 请求 CORS 错误。

## 新功能

新增三个可调用的 actions，将上游已有的模型创建、内容保存发布及查询能力提供给运行时。SQLite 兼容层、运行目录、重载通信和资源 staging 属于迁移适配。

## 总管

**总管能操作（UI 验收）**：既有验收通过语义树识别 navigation、link、form、textbox、button、tab 等角色和名字，包括 Content Manager、Content-Type Builder、Documentation、title、Save、Publish、draft / published。入口适配已修复侧栏零高度隐藏布局，并为对话框关联真实标题、移除无效描述引用；本次已使用运行时 snapshot（inspect）/ act / query / choose 的语义操作验证 Roles 可直接点击，且模型对话框无 DialogTitle 错误；只读 eval 仅提取 Swagger 已显示的响应及图片尺寸，不用于业务操作或导航。Markdown 编辑器仍按上游提供的 Editor 名称定位，不宣称所有控件完全满足无障碍标准。

本迁移的入口脚本解决 window.event、路由、侧栏布局与对话框标签问题；其余名字和角色主要由上游 Admin 提供。

**总管能调用**：官方 2.0.4 的 `acdev action` 命令仍未实现。项目 `bun run ui action` 复用同版官方 action helper 和私有运行时协议；这不是官方 CLI 命令或总管自然语言验收。三个 handler 随 Admin 静态资源注册，复用已登录管理员的同源会话及 Strapi 权限，不提升 Public 权限。详见 [06](patches/06-runtime-driver.md)。

| Action | 参数和用途 | 风险 |
| --- | --- | --- |
| `create_collection_type` | `displayName`、`fields: [{name,type,required?,multiple?}]`；可选 `singularName` / `pluralName`。type 为 `text`、`richtext` 或 `media`，媒体仅图片；创建模型并等待真实服务重载 | `risky` / `longRunning`，修改 schema、触发重启 |
| `save_entry` | `collection` 为 UID；`data` 为字段值；可选 `documentId` 更新已有草稿、`publish: true` 发布、`cover: {name,dataBase64}` 上传 PNG/JPEG/GIF/WebP 图片（最多 5 MiB，不接收本机路径） | `risky` / `longRunning`，可能上传文件、保存或发布内容 |
| `get_collection_entries` | `collection`；可选 `status: "published"`（默认）或 `"draft"`，`page`、`pageSize`（最多 100）；返回条目、总数及查询状态 | `readOnly`，仍要求管理员读取权限 |

真实 action 验收已覆盖模型创建及重载、PNG 上传、独立草稿、V1 发布、V2 保存隔离及再发布。负向覆盖 `auth_required`、`already_exists`、`invalid_input`、`not_found`、`no_action`、`no_handler` 和取消；通过 UI 创建并登录的 Author 管理员对三个 actions 均得到 `permission_denied`，未提升其权限。handlers 仅注册在 Admin 页面：导航到 Swagger 后调用会如实返回 `no_handler`，回到 Admin 后可再次调用。本机 standalone 调试按官方行为返回 `approved: false`（没有系统代理审批），并非绕过或伪造审批；VM / 总管审批链不在本次验收范围。

可向支持这些声明的总管提出：“创建 migrationcheck 集合，包含 title 文本、body 富文本和 cover 单张图片”“保存这篇内容为草稿，确认后再发布”“列出 migrationcheck 已发布内容”。这些是调用意图示例，不能替代真实自然语言验收记录。

项目内调试先 `bun run start`，再从另一个终端调用：

```sh
bun run ui action '{"app":"strapi","action":"create_collection_type","args":{"displayName":"migrationcheck","fields":[{"name":"title","type":"text"},{"name":"body","type":"richtext"},{"name":"cover","type":"media"}]}}'
bun run ui action '{"app":"strapi","action":"save_entry","args":{"collection":"api::migrationcheck.migrationcheck","data":{"title":"Example","body":"Draft body"},"publish":false}}'
bun run ui action '{"app":"strapi","action":"get_collection_entries","args":{"collection":"api::migrationcheck.migrationcheck"}}'
```

使用 `bun run ui action -` 从标准输入提供 JSON，避免把敏感字段或图片 base64 写入命令历史。pending/progress 在 stderr，最终结果 JSON 在 stdout；错误返回非零退出码。SIGINT/SIGTERM 请求取消；取消不回滚已完成的 schema、上传、保存或发布，需检查返回结果及 UI 再决定后续操作。正常交付启动仍使用 `acdev runtime app .acde`，不开放调试 socket。

## AI 工具

使用了 **Qoder 国际版、Codex、Kimi K3.1 Pro High**，辅助迁移实现、排查兼容问题、验证和整理交付文档。已完成范围见源码及上述验收结论，计划中的能力不计为已实现。
