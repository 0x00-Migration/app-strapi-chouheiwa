# 2.0.4 运行和语义验收入口

实现：[src/dev.js](../src/dev.js)、[src/drive.js](../src/drive.js)。

2.0.4 原生 CLI 没有 dev、inspect、act、query 或 choose 命令。其官方运行时的 [hostwin dev.rs](https://github.com/0x00-Community/acdev/blob/v2.0.4/crates/hostwin/src/dev.rs) 仍通过 ACDE_DEV 指定的 Unix socket 接收 JSON Lines 请求，socket 权限为 0600。运行时内的 DevChannel 实现 snapshot、query、act、choose、console 等操作。

`bun run start` 使用官方 `acdev runtime app .acde`，并配置私有调试 socket。`bun run ui` 只封装这一协议，没有注入自制点击逻辑，也不修改 DOM、数据库或权限。snapshot 给出角色、名称和 ref；act 使用最新 ref；query 用于定位语义树之外的 DOM 控件；choose 为下一次系统文件选择器预置路径。Markdown 编辑器需先 click 聚焦，再 type；更换内容先 key ctrl+a，不能用 settext 替换编辑器内部 DOM。

调试 socket 仅供开发/验收。正常交付包直接用 `acdev runtime app .acde` 启动，不设置 ACDE_DEV。后台仍由运行时创建、传入 ACDE_APP_DATA 和 ACDE_APP_SOCKETS，并负责进程组退出。官方 CLI 的 doctor 入口未实现，诊断使用 `acdev runtime doctor`。

示例（从 snapshot/query 得到 ref 后再操作，不复用过期 ref）：

```sh
bun run start
bun run ui snapshot
bun run ui query '{"selector":"button"}'
bun run ui act '{"ref":"w1.123","action":"click"}'
bun run ui choose '{"open":["/absolute/path/image.png"]}'
bun run ui quit
```

含凭据的参数可经标准输入传给 `bun run ui act -`，不要写入命令历史或验收证据。应用退出后启动器清理调试 socket；再次启动前若同名 socket 已存在则拒绝覆盖，避免影响已有会话。

## Action 协议

`bun run ui action '{"app":"strapi","action":"声明的操作名","args":{}}'` 或 `bun run ui action -` 使用同一私有 socket。客户端直接导入 [官方 2.0.4 action helper](../vendor/acdev-2.0.4/driver/action/index.ts)，由 Node 24 原生加载 TypeScript；未复制或重新定义其 action 语义。请求使用 `op: "action"`、官方生成的 UUID `call` 和独立请求 ID；pending/progress 输出到 stderr，最终结构化结果输出到 stdout，协议错误或 action error 返回非零退出码。

与官方 driver 一致，action 等待期间没有 30 秒响应超时。SIGINT/SIGTERM 发送 `{cancel: call}`，按官方 helper 等待最终结果，最多等待 40 秒；普通 UI 操作仍有 30 秒超时。连接关闭或无效 JSON 会报告错误。该入口不绕过运行时审批、不注入 handler，也不声称任何具体产品 action 已验收。
