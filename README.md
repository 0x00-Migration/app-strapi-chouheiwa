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
| better-sqlite3 → bun:sqlite | 随包 Bun 使用自有兼容包，Node 准备阶段委托保留的原生驱动；见 [01](patches/01-bun-sqlite.md) |
| 可写项目根和数据目录 | 让模型编辑、上传、数据库与密钥写入 ACDE_APP_DATA；见 [02](patches/02-writable-project.md) |
| cluster / socket | 保留 Strapi 模型重载，避免共享监听句柄阻塞 worker 替换；见 [03](patches/03-cluster-socket.md) |
| Admin 入口与 window.event | 处理根路径重定向、React 事件赋值和入口注入；见 [04](patches/04-admin-entry.md) |
| 官方验收入口 | 1.2.3 原生 dev / inspect / act / query / choose / action；见 [06](patches/06-runtime-driver.md) |
| 原生打包 | acdev 1.2.3 原生 build 生成官方运行时包并复制 backend.files；见 [05](patches/05-backend-files.md) |

[patches/](patches/README.md) 按主题提供实现位置、原因和验证边界。没有直接修改上游 Strapi / Knex JS，也没有需要应用到上游源码的 diff；实际适配在 `src/`、`compat/` 和项目配置中。打包时只调整生成的 Admin HTML、资源与驱动链接，不制作无意义源码补丁。

## 构建与运行

需要 Linux 上的官方 acdev **1.2.3**、Bun **1.4.5**、Node.js **24.21.0** 与 npm **11.19.0**；原生 better-sqlite3 构建还需平台编译工具。当前官方 install.sh 不识别 1.2.3 的运行时文件名（`libexec/acdev`），按官方 1.2.3 launcher 布局手动安装并逐份校验 SHA256SUMS，无需 sudo：

```sh
V=1.2.3; base="https://dl.0x00.community/agentcomputer/acdev/$V"
curl -fsSL "$base/SHA256SUMS" -o /tmp/SHA256SUMS
for a in "acdev-$V.tar.gz" "acdevrt-x86_64-unknown-linux-gnu.tar.zst" "acdevtools-x86_64-unknown-linux-gnu.tar.zst"; do
  curl -fsSL "$base/$a" -o "/tmp/$a"
  (cd /tmp && grep "  $a\$" SHA256SUMS | sha256sum -c -)
done
prefix="$HOME/.acdev/versions/$V"; mkdir -p "$prefix/libexec"
tar xzf "/tmp/acdev-$V.tar.gz" --strip-components=1 -C "$prefix"
tar --zstd -xf "/tmp/acdevrt-x86_64-unknown-linux-gnu.tar.zst" -C "$prefix/libexec"
tar --zstd -xf "/tmp/acdevtools-x86_64-unknown-linux-gnu.tar.zst" -C "$prefix/libexec"
ln -sfn "versions/$V" "$HOME/.acdev/current"; ln -sfn current/bin "$HOME/.acdev/bin"
export PATH="$HOME/.acdev/bin:$PATH"
acdev --version
acdev doctor
git submodule update --init --recursive
npm ci --prefix backend/strapi-app
acdev sdk update
bun install --frozen-lockfile
bun run check
bun run build
```

本机默认 `~/.acdev/current` 指向 `~/.acdev/versions/1.2.3`，CLI、runtime 和 SDK 均为 1.2.3。不要混用其他版本的工具链；2.0.x 的运行时后端契约与 1.2.3 不同（见 evidence-64 的 2.0.7 实测记录），本项目不以 2.0.x 为目标。

已核对官方 1.2.3 归档布局及 SHA256SUMS：CLI `acdev-1.2.3.tar.gz` 为 `113b023c52e14beabc30b454eb36089bdcb7a271da359e3c2fcf5061c17dd249`，Linux x86_64 runtime `acdevrt-x86_64-unknown-linux-gnu.tar.zst` 为 `20b0490e03aba26afe5dd98297f0c5ccfa6d7d3e80cadd770e0647ae55812a88`，tools `acdevtools-x86_64-unknown-linux-gnu.tar.zst` 为 `1dd720c48457f8169f222c11c4a490f50984b39bf3bd38b82bd9906bf0c062c4`，SDK `acde-api-1.2.3.tar.gz` 为 `f06892bc555472c3d359b4d5258e825dd8bc19a6ee7ab03572fd699e12869c01`。源码固定在官方 tag v1.2.3 对应提交 `a232e29dee61f971d0408ff337aef6436e86ed31`。

`bun run check` 先执行 prepare（安装 SQLite 兼容包、生成 Admin 与文档产物、注入入口脚本），因为 1.2.3 会检查 backend.files 中的生成目录是否存在，干净检出不能跳过这一步。

1.2.3 的原生 `acdev build` 直接支持应用后端。`bun run build` = prepare → `acdev build`（Bun 打包后端、生成官方 manifest 与 acde-listen.js preload、按 backend.files 复制资源）→ `acdev check .acde`。2.0.4 的手写 manifest 构建器与包内 staging 已移除。详见 [05](patches/05-backend-files.md)。

后端 preload 由官方 1.2.3 CLI 从其内嵌 AGPL-3.0-only 源码生成；官方许可证与说明经 [vendor/acdev-1.2.3](vendor/acdev-1.2.3/README.md) 随包分发。最终包位于 `.acde/`，不要提交它、node_modules、密钥或数据库。运行时从 PATH 找到 Bun；本机及 CI 使用固定的 1.4.5。

开发与语义验收使用 `bun run dev`（prepare → 官方 `acdev dev`）。另一个终端在项目根目录执行官方 `acdev inspect`、`acdev query`、`acdev act`、`acdev choose`、`acdev action`，结束用 `acdev stop`。命令、ref 和标准输入用法见 [06](patches/06-runtime-driver.md)。诊断用官方 `acdev doctor`。交付包可用 `acdev install` 安装后由桌面打开，或以官方运行时 `~/.acdev/current/libexec/acdev app .acde` 单独启动。

[CI](.github/workflows/check.yml) 固定上述工具链及 action SHA，按官方发布工作流安装 GStreamer、PipeWire、GLib 和 Fontconfig 运行库，下载官方 1.2.3 归档并逐份验证 SHA-256 后按 launcher 布局安装，执行 npm ci、`acdev sdk update`、Bun frozen install、check、完整 build，最后上传 `.acde/`。SDK 使用官方 `acdev sdk update` 复制到项目 `.acde-sdk/`（file: 依赖，Bun 锁文件固定，不提交该目录）。

## 服务

- 随包：Strapi 5.64.0 及其同版 Documentation、Users & Permissions 等依赖，通过 Bun 运行；SQLite 来自该 Bun 运行时的 `bun:sqlite`，无独立数据库守护进程，也不额外固定一个 SQLite 服务版本。
- 通信：配置的逻辑端口是 1337，acdev preload 将监听映射到 AF_UNIX `$ACDE_APP_SOCKETS/1337.sock`。cluster worker 独占该监听句柄；缺少运行时 socket 环境时拒绝启动，不退回公开 TCP。页面在 `http://acde.local` 访问 Admin 与同源 API，ES 模块和 Admin 静态资源从安装包加载。
- 持久化：可写项目为 `$ACDE_APP_DATA/strapi`，默认数据库在 `.tmp/data.db`，上传在 `public/uploads`，模型在 `src/api`。首次运行生成密钥，不要求把开发机 `.env` 交付给使用者。
- 现场安装服务：无。无需另装 PostgreSQL、MySQL 或 Redis。上游配置模板中的其他数据库选项不代表本迁移已验证外部数据库连接。
- 为支持 Content-Type Builder，后端保留 development 模式；关闭运行时 Admin 编译、依赖安装、遥测和自动打开浏览器。

## 核心功能怎么验

2026-12-03 使用官方 acdev 1.2.3、全新隔离 XDG_DATA_HOME / ACDE_STORAGE 完成以下五项 UI 回归及三个 actions 验收。UI 操作使用官方 `acdev inspect / act / query / choose`，actions 使用官方 `acdev action strapi <name>`（本机 standalone 会话如实返回 `approved: false`，没有系统代理审批）。依赖安装、check、完整 build 和最终包校验均通过；未声称完成总管自然语言或 VM 系统代理审批验收。

1. **首次管理员注册**：启动包，在首次注册页填写管理员信息并提交 → 进入已登录的 Strapi Home。
2. **内容模型创建**：action 创建 `migrationcheck` 并确认 worker 更换；再通过 Content-Type Builder UI 新建独立的 `uiregression`，依次添加 `title`（Text）、`body`（Rich Text / Markdown）、`cover`（Single media），保存 → 模型出现，真实 cluster reload 后页面恢复且三字段保留。
3. **内容和媒体**：Content Manager 新建 title 为 `MC-V1`、body 为 `Version 1 body` 的记录，通过文件选择器上传 PNG 至 cover，保存并发布；另建 `MC-DRAFT` 只保存 → 列表同时显示已发布和草稿，媒体关联存在。
4. **权限和 API 文档**：Settings → Users & Permissions → Roles → Public，只启用 `migrationcheck.find` 并保存；Documentation 打开 Swagger，展开 `GET /migrationchecks`，点击 Try it out → Execute → HTTP 200，返回 MC-V1 和此前 action 已发布的 ACTION-V2，两份独立草稿均不出现。入口适配已修复侧栏零高度布局；通过 inspect 找到 Roles 链接并用 act click 进入，禁止用 location.assign 绕过导航。最终验收通过直接点击进入 Roles，打开模型对话框后控制台无 DialogTitle 错误。
5. **草稿与发布隔离**：将已发布记录改为 `MC-V2` / `Version 2 body`，只 Save → Admin 显示 Modified，Swagger 再次 Execute 仍读到 MC-V1；再 Publish → API 返回 MC-V2，MC-DRAFT 仍不出现。

重启持久化验证也已 PASS（包括密钥文件 inode、大小、mtime 和 0600 权限不变，未读取密钥内容）。复现时以官方 `acdev stop` 完整停止并重启应用，再次登录 → 管理员、两个模型、已发布 MC-V1/ACTION-V2、草稿 MC-DRAFT 与已上传 PNG 均保留；V2 隔离在重启后的会话中完成。测试结束后停止应用，确认无残留 worker 或 socket，再清理本次隔离数据。sharp 0.35.5 在随包 Bun 1.4.5 下实测可读取元数据并缩放 PNG；后端仅监听 AF_UNIX `1337.sock`，无应用 TCP 监听。

已记录的非阻断现象包括上游 React Router、useRBAC 和 styled-components 警告、可选 preview/AI localization 端点 404 和外部 GitHub release 请求 CORS 错误。

## 新功能

新增三个可调用的 actions，将上游已有的模型创建、内容保存发布及查询能力提供给运行时。SQLite 兼容层、运行目录、重载通信和入口/资源准备属于迁移适配。

## 总管

**总管能操作（UI 验收）**：既有验收通过语义树识别 navigation、link、form、textbox、button、tab 等角色和名字，包括 Content Manager、Content-Type Builder、Documentation、title、Save、Publish、draft / published。入口适配已修复侧栏零高度隐藏布局，并为对话框关联真实标题、移除无效描述引用；本次已使用运行时 snapshot（inspect）/ act / query / choose 的语义操作验证 Roles 可直接点击，且模型对话框无 DialogTitle 错误；只读 eval 仅提取 Swagger 已显示的响应及图片尺寸，不用于业务操作或导航。Markdown 编辑器仍按上游提供的 Editor 名称定位，不宣称所有控件完全满足无障碍标准。

本迁移的入口脚本解决 window.event、路由、侧栏布局与对话框标签问题；其余名字和角色主要由上游 Admin 提供。

**总管能调用**：官方 1.2.3 原生提供 `acdev action <app> <action> [args|-]`，按总管调用方式执行应用声明的 actions。三个 handler 随 Admin 静态资源注册，复用已登录管理员的同源会话及 Strapi 权限，不提升 Public 权限。详见 [06](patches/06-runtime-driver.md)。

| Action | 参数和用途 | 风险 |
| --- | --- | --- |
| `create_collection_type` | `displayName`、`fields: [{name,type,required?,multiple?}]`；可选 `singularName` / `pluralName`。type 为 `text`、`richtext` 或 `media`，媒体仅图片；创建模型并等待真实服务重载 | `risky` / `longRunning`，修改 schema、触发重启 |
| `save_entry` | `collection` 为 UID；`data` 为字段值；可选 `documentId` 更新已有草稿、`publish: true` 发布、`cover: {name,dataBase64}` 上传 PNG/JPEG/GIF/WebP 图片（最多 5 MiB，不接收本机路径） | `risky` / `longRunning`，可能上传文件、保存或发布内容 |
| `get_collection_entries` | `collection`；可选 `status: "published"`（默认）或 `"draft"`，`page`、`pageSize`（最多 100）；返回条目、总数及查询状态 | `readOnly`，仍要求管理员读取权限 |

真实 action 验收已覆盖模型创建及重载、PNG 上传、独立草稿、V1 发布、V2 保存隔离及再发布。负向覆盖 `auth_required`、`already_exists`、`invalid_input`、`not_found`、`no_action`、`no_handler` 和取消；通过 UI 创建并登录的 Author 管理员对三个 actions 均得到 `permission_denied`，未提升其权限。handlers 仅注册在 Admin 页面：导航到 Swagger 后调用会如实返回 `no_handler`，回到 Admin 后可再次调用。本机 standalone 调试按官方行为返回 `approved: false`（没有系统代理审批），并非绕过或伪造审批；VM / 总管审批链不在本次验收范围。

可向支持这些声明的总管提出：“创建 migrationcheck 集合，包含 title 文本、body 富文本和 cover 单张图片”“保存这篇内容为草稿，确认后再发布”“列出 migrationcheck 已发布内容”。这些是调用意图示例，不能替代真实自然语言验收记录。

项目内调试先 `bun run dev`，再从另一个终端（项目根目录）调用官方命令：

```sh
acdev action strapi create_collection_type '{"displayName":"migrationcheck","fields":[{"name":"title","type":"text"},{"name":"body","type":"richtext"},{"name":"cover","type":"media"}]}'
acdev action strapi save_entry '{"collection":"api::migrationcheck.migrationcheck","data":{"title":"Example","body":"Draft body"},"publish":false}'
acdev action strapi get_collection_entries '{"collection":"api::migrationcheck.migrationcheck"}'
```

使用 `acdev action strapi <name> -` 从标准输入提供 JSON，避免把敏感字段或图片 base64 写入命令历史。pending/progress 在 stderr，最终结果 JSON 在 stdout；错误返回非零退出码。Ctrl-C 请求取消；取消不回滚已完成的 schema、上传、保存或发布，需检查返回结果及 UI 再决定后续操作。正常交付包用 `acdev install` 安装后由桌面打开，或以官方运行时 `libexec/acdev app .acde` 单独启动，不开放开发会话。

## AI 工具

使用了 **Qoder 国际版、Codex、Kimi K3.1 Pro High**，辅助迁移实现、排查兼容问题、验证和整理交付文档。已完成范围见源码及上述验收结论，计划中的能力不计为已实现。
