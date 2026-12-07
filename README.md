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

本机默认 `~/.acdev/current` 指向 `~/.acdev/versions/1.2.3`，CLI、runtime 和 SDK 均为 1.2.3。不要混用其他版本的工具链；2.0.x 的运行时后端契约与 1.2.3 不同，本项目不以 2.0.x 为目标。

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

上述 standalone 环境的重启持久化验证也已 PASS（包括密钥文件 inode、大小、mtime 和 0600 权限不变，未读取密钥内容）。复现时以官方 `acdev stop` 完整停止并重启应用，再次登录 → 管理员、两个模型、已发布 MC-V1/ACTION-V2、草稿 MC-DRAFT 与已上传 PNG 均保留；V2 隔离在重启后的会话中完成。测试结束后停止应用，确认无残留 worker 或 socket，再清理本次隔离数据。sharp 0.35.5 在随包 Bun 1.4.5 下实测可读取元数据并缩放 PNG；后端仅监听 AF_UNIX `1337.sock`，无应用 TCP 监听。

已记录的非阻断现象包括上游 React Router、useRBAC 和 styled-components 警告、可选 preview/AI localization 端点 404 和外部 GitHub release 请求 CORS 错误。

## 新功能

DopameOS 版新增四个上游没有的真实功能，集中在一个本地插件 `dopame-extras`（`backend/strapi-app/src/plugins/dopame-extras`，经 `config/plugins.js` 的 `resolve` 启用）。这是 Strapi 官方本地插件扩展点：Admin 构建编译其 UI，服务端按官方插件加载器装载；不修改任何上游业务 JS。插件自带 `favorite`、`trash-item`、`note` 三个内部内容类型，存于同一 SQLite 库（应用重开后保留），并对 Content Manager 隐藏（`pluginOptions.content-manager.visible=false`）。所有路由都经 `admin::isAuthenticatedAdmin`，并复用 content-manager 的 `permission-checker` 按目标模型校验读/建/改/删权限，不放宽认证、权限或发布隔离。

上游缺失核对（固定提交 `a302b269`）：`packages/core` 全无 favorite/bookmark/pin 功能；上传 MCP 工具说明原文写明 “There is no undo, no trash and no recycle bin”（`packages/core/upload/server/src/mcp/register-upload-mcp-tools.ts`），文档 `delete()` 永久删除全部版本；搜索仅存在于单集合列表视图与媒体库，无跨模型搜索；条目无 notes/annotation 功能（`content-manager` 译文中唯一的 “Note:” 是表单说明）。已排除上游已有能力：条目 Duplicate/clone（`actions.clone.label`、`clone` 端点）、`strapi export` 备份、EE 审计日志/Content History、last-edited/last-published 小部件。

侧栏新增 **Favorites**、**Trash**、**Search** 三个入口，首页新增 **Favorites** 小部件，编辑视图右侧新增 **Add to favorites** 与 **Notes** 按钮。按钮、输入、列表、对话框均有可读 name/role。

### 1. 收藏与快速访问（Favorites）

- 用途：把常用条目星标，首页小部件与 Favorites 页一键直达。
- 入口/参数：编辑视图 “Add to favorites / Remove from favorites” 按钮；`POST /dopame-extras/favorites/toggle {uid, documentId}`；`GET /dopame-extras/favorites`、`/favorites/status`。按管理员用户隔离存储。
- 测试数据：模型 `extracheck`（title/body/cover），条目 `FAV-1`。
- 预期：点击后按钮变为 “Remove from favorites”，提示 “Added to favorites.”，`dopame_favorites` 出现该行；Favorites 页列出 FAV-1（Open/Remove），首页小部件显示 FAV-1；重开后仍在。无读权限者 toggle 返回 403，列表为空。
- 复现：登录管理员 → Content Manager → extracheck → FAV-1 → Add to favorites → 侧栏 Favorites 查看 → 重开应用复核。

### 2. 回收站（Trash）

- 用途：删除的条目先入回收站，可恢复为草稿或永久删除，避免误删。
- 实现：插件 `bootstrap` 注册官方 document-service 中间件，在 `api::` 集合类型 `delete` 前快照（含组件数据、关系/媒体引用）到 `dopame_trash`，再照常删除；快照失败仅告警、不阻断删除。恢复经 `toCreateData` 还原字段并以 `status:'draft'` 新建（新 documentId），不自动发布。
- 入口/参数：侧栏 Trash 页；`GET /dopame-extras/trash`、`POST /trash/:id/restore`、`DELETE /trash/:id`。
- 测试数据：条目 `TRASH-1`（先发布）。
- 预期：编辑视图 More actions → Delete entry → Confirm 后，条目从内容表与公开 API 消失，`dopame_trash` 出现快照；Trash 页显示 TRASH-1（删除时间/人）；Restore 后以草稿回归（`published_at` 为空，公开 API 仍不返回），body 保留，回收站清空；Delete 永久删除后不可恢复。无建/删权限者 restore/purge 返回 403。
- 复现：删除 TRASH-1 → Trash 页 Restore → 确认草稿且公开 API 不含 → 再删除并 Delete 永久清除。

### 3. 全局内容搜索（Search）

- 用途：跨所有有读权限的集合类型一次搜索条目。
- 入口/参数：侧栏 Search 页输入框 + Search 按钮；`GET /dopame-extras/search?q=`。服务端遍历可读集合类型，对 string/text/richtext/email/uid/enumeration 字段做 `$containsi`，每类最多 5 条、合计上限 50。
- 测试数据：`extracheck` 的 `SEARCH-ALPHA` 与 `betacheck` 的 `SEARCH-BETA`。
- 预期：搜 “SEARCH” 返回按模型分组的两条结果，Open 直达编辑视图；无匹配显示 “No entries match …”；低权限者仅见可读模型（无权限时为空）。
- 复现：侧栏 Search → 输入 SEARCH → Search → 查看分组结果并 Open。

### 4. 条目协作备注（Notes）

- 用途：给条目附加编辑备注，便于协作提醒；备注是管理员元数据，绝不进入公开内容 API。
- 入口/参数：编辑视图 “Notes” 按钮打开 “Entry notes” 对话框；`GET/POST /dopame-extras/notes {uid, documentId, body}`、`DELETE /notes/:id`。body 限 1–2000 字符。
- 测试数据：FAV-1 备注 “Review the cover image before publishing.”。
- 预期：添加后提示 “Note added.”，列表显示作者与内容，`dopame_notes` 出现该行；作者可删除自己的备注（有改权限者可管理他人）；重开后仍在。无读权限者 list/add 返回 403；空/超长 body 返回 400。
- 复现：FAV-1 → Notes → 输入备注 → Add note → 重开应用复核。

三个既有 actions（`create_collection_type`、`save_entry`、`get_collection_entries`）仍是运行时工具，见下文“总管”；它们提供上游已有能力，不属于上述四个新功能。SQLite 兼容层、运行目录、重载通信和入口/资源准备属于迁移适配。

## 总管

**当前官方 Q16–Q20 验收口径**：第三方应用独立进程导致 guest `look` 空树是平台限制，不能靠声明修复，也不作为本应用阻塞项。“总管能操作 +10”通过下述 Actions 作为 Tools 验收。历史语义 UI 结果来自 standalone；下述 guest 页面补验使用真实截图与官方 input，只计功能，不计页面语义分。管理员 action 查询不能替代公开 API 验收。

**历史 standalone UI 回归**：既有验收通过语义树识别 navigation、link、form、textbox、button、tab 等角色和名字，包括 Content Manager、Content-Type Builder、Documentation、title、Save、Publish、draft / published。入口适配已修复侧栏零高度隐藏布局，并为对话框关联真实标题、移除无效描述引用；本次已使用运行时 snapshot（inspect）/ act / query / choose 的语义操作验证 Roles 可直接点击，且模型对话框无 DialogTitle 错误；只读 eval 仅提取 Swagger 已显示的响应及图片尺寸，不用于业务操作或导航。Markdown 编辑器仍按上游提供的 Editor 名称定位，不宣称所有控件完全满足无障碍标准。

本迁移的入口脚本解决 window.event、路由、侧栏布局与对话框标签问题；其余名字和角色主要由上游 Admin 提供。

**总管能调用**：官方 1.2.3 原生提供 `acdev action <app> <action> [args|-]`，按总管调用方式执行应用声明的 actions。三个 handler 随 Admin 静态资源注册，复用已登录管理员的同源会话及 Strapi 权限，不提升 Public 权限。详见 [06](patches/06-runtime-driver.md)。

| Action | 参数和用途 | 风险 |
| --- | --- | --- |
| `create_collection_type` | `displayName`、`fields: [{name,type,required?,multiple?}]`；可选 `singularName` / `pluralName`。type 为 `text`、`richtext` 或 `media`，媒体仅图片；创建模型并等待真实服务重载 | `risky` / `longRunning`，修改 schema、触发重启 |
| `save_entry` | `collection` 为 UID；`data` 为字段值；可选 `documentId` 更新已有草稿、`publish: true` 发布、`cover: {name,dataBase64}` 上传 PNG/JPEG/GIF/WebP 图片（最多 5 MiB，不接收本机路径） | `risky` / `longRunning`，可能上传文件、保存或发布内容 |
| `get_collection_entries` | `collection`；可选 `status: "published"`（默认）或 `"draft"`，`page`、`pageSize`（最多 100）；返回条目、总数及查询状态 | `readOnly`，仍要求管理员读取权限 |

### Actions 与核心任务的测试对照

前置：正常安装包，在真实 guest 注册或登录测试管理员，并保持 Admin 页面打开。三项均在 `acde.config.jsonc` 的顶层 `actions` 数组真实声明并自动注册，不使用 eval 注册。使用独立模型 `migrationcheck`；第二轮复用第一轮数据，不删除重建。

| Action / 对应任务 | 参数与测试数据 | 预期输出与业务结果 |
| --- | --- | --- |
| `create_collection_type` / 核心 2 | `displayName:"migrationcheck"`、`singularName:"migrationcheck"`、`pluralName:"migrationchecks"`；`fields:[{name:"title",type:"text"},{name:"body",type:"richtext"},{name:"cover",type:"media",multiple:false}]` | `ok:true`，`output.uid:"api::migrationcheck.migrationcheck"`、`draftAndPublish:true`、三个字段与`restarted:true`；真实建模并重载worker。第二轮模型仍在，重复创建返回`already_exists`，不覆盖数据。 |
| `save_entry` / 核心 3、5 | `collection:"api::migrationcheck.migrationcheck"`；首次`data:{title:"ACTION-V1",body:"Version 1 body"}`、`publish:true`、`cover:{name:"action-cover.png",dataBase64:合成PNG的base64}`。保留返回的`documentId`，同一ID改为ACTION-V2 / Version 2 body，先`publish:false`再`publish:true`；另建ACTION-DRAFT只保存。 | 返回真实documentId与cover.id/name/url/mime，mime为image/png。V1为published；V2只保存时status为draft，published:true仅表示旧发布版存在。发布查询仍V1，草稿查询为V2；再发布后发布查询变V2，独立草稿不出现在发布查询。 |
| `get_collection_entries` / 核心 4、5的数据可见性 | 同一collection，`status:"published"`（默认）、`page:1`、`pageSize:10`，再查`status:"draft"`。上述独立模型只有一个已发布文档和一个独立草稿。 | `output.status`匹配查询，items含真实documentId/title/status，total为文档数。published总数1且排除ACTION-DRAFT；draft总数2（包括已发布文档的草稿版本）。V2只保存时发布标题仍ACTION-V1，再发布后为ACTION-V2。此action不配置Public.find、不替代Swagger请求。 |

guest测试使用官方 `acdev action strapi <name> - --session vm`，从stdin传JSON及图片base64。合成PNG采用2×2红蓝RGB图，编码真实PNG字节；不传路径或data: URL。更新参数示例：`{"collection":"api::migrationcheck.migrationcheck","documentId":"首次返回的ID","data":{"title":"ACTION-V2","body":"Version 2 body"},"publish":false}`，验证隔离后仅将publish改true再调用。

负向：page=0、伪PNG、保留字段id应为`invalid_input`；对已有模型传不存在documentId应为`not_found`；未登录应为`auth_required`；真实低权限管理员应为`permission_denied`。缺失模型返回Policy Failed不能冒充真实低权限角色覆盖。

2026-12-04在ISO `20261203T125313Z` 的真实guest已完成三个actions的三字段重载、PNG上传、V1/V2隔离及上述部分负向，成功结果带`untrusted:true`；总管自然语言实际发现并调用查询/保存工具，读出发布标题并创建独立草稿。但该镜像退出应用后数据目录未持久挂载，账号和业务数据丢失，该轮不算完整通过；最新评测镜像需另行复核。

2026-12-04追加验证官方 latest-qcow2 `20261203T130147Z`：acdev 1.2.3 部署、tester登录和smoke通过，历史 CI 47084371426（提交 `6eccf8e31938cead92ab2a1c9d65cedb55fe10c6`）的包摘要在 guest 一致；三个actions从干净启动自动注册并完成上述PNG与V1/V2测试，总管自然语言实际依次调用建模、保存发布、查询三个工具，返回NL-V1、总数1。原厂app.operate策略按规则自动允许，并未出现人工确认。应用退出重开及重新准备数据后的VM冷启动均再次出现首次注册页，模型、条目、上传与应用密钥文件被重新初始化；应用cgroup上限仍1 GiB，尚非已确认含4 GiB评测修复的制品。此轮不计完整五项功能两遍或持久化通过，Public.find/Swagger和真实低权限管理员仍须在修复后的评测制品补验。

2026-12-04同一官方 qcow2 的独立 fresh overlay 已补验：真实 UI 注册管理员、创建 title/body/单图 cover、上传 PNG、保存和发布；Public 只启用 migrationcheck.find，Swagger 展开 GET、Try it out、Execute，HTTP 200 仅返回发布记录。连续两遍复用同一模型、documentId、图片和独立草稿，分别验证 V1→V2、R2-V1→R2-V2 的保存隔离与再发布，公开响应 total 始终为1。通过 UI 创建、启用并登录 Author，对真实已有模型的三个 actions 均为 permission_denied；恢复管理员后确认数据未被改动。两遍之间没有退出应用或重启 VM。

Swagger 在桌面运行时替换 Admin 页面，因此在 Documentation 配置中增加真实的 **Return to Strapi Admin** 链接；已验证点击返回及三个 actions 的注册、建模、保存发布和查询回归。首次注册的临时登录在整页导航返回后需重新登录；通过标准登录页勾选 Remember me 后，后续往返保持登录，不修改会话权限或认证逻辑。

**Item #61 当前结论**：三个 Actions、历史总管自然语言三 Tools、guest Public.find/Swagger、真实 Author 权限负向及同一运行会话的五项业务功能连续两遍均 PASS。严格稳定性仍未全通过：Swagger 整页导航后，原厂 acompositor 记录客户端5秒未回答 ping，并显示“没有响应”，同时页面仍能滚动、输入、Execute 且 HTTP 200；未观察到业务操作持续约10秒无响应、应用崩溃或未处理 JS 异常，不能抹去系统未响应告警。应用 cgroup 仍为1 GiB；4 GiB 条件与历史两级退出持久化仍 FAIL，本轮未重测持久化，不关闭 VM 全量 Item。

`untrusted:true`是guest结果信任边界，不是审批否决；本地`approved:false`表示没有系统代理。原厂策略可能自动允许并审计readOnly/risky的app.operate；记录实际策略，不把无pending称为人工同意。只有真实系统确认页的允许/拒绝及副作用核对才算人工确认覆盖，不为制造弹窗修改风险声明。

2026-12-03 standalone action 回归已覆盖模型创建及重载、PNG 上传、独立草稿、V1 发布、V2 保存隔离及再发布。负向覆盖 `auth_required`、`already_exists`、`invalid_input`、`not_found`、`no_action`、`no_handler` 和取消；通过 UI 创建并登录的 Author 管理员对三个 actions 均得到 `permission_denied`，未提升其权限。handlers 仅注册在 Admin 页面：导航到 Swagger 后调用会如实返回 `no_handler`，回到 Admin 后可再次调用。本机 standalone 调试按官方行为返回 `approved: false`（没有系统代理审批），并非绕过或伪造审批；该历史 standalone 记录不包含 VM / 总管审批链，guest 结果见上文单独说明。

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
