# 1.2.3 官方运行和语义验收入口

实现：官方 acdev 1.2.3 CLI；项目侧仅 [package.json](../package.json) 的 `dev` 脚本（prepare → `acdev dev`）。2.0.4 时代的私有 socket 客户端 src/dev.js、src/drive.js 与 vendor action helper 已移除。

1.2.3 原生提供完整的开发/验收命令：`acdev dev` 构建并运行项目、注册会话（/run/user/1000/acde-dev/<pid>.json，socket 权限 0600），`acdev inspect`（语义树，ref 如 w1.12）、`acdev query <selector>`、`acdev act <ref> <action> [arg]`、`acdev choose open|save|folder [path...]`、`acdev console`、`acdev eval`、`acdev shot`、`acdev wait`、`acdev stop` 等直接连接该会话，不再需要项目自封装协议。诊断用官方 `acdev doctor`。

`bun run dev` 先执行 prepare（Admin build、入口注入、SQLite 兼容包、Documentation），再启动官方 `acdev dev`；构建器与 `acdev build` 相同，因此开发会话与交付包一致。Markdown 编辑器需先 click 聚焦，再 type；更换内容先 key ctrl+a。inspect 给出角色、名称和 ref；act 使用最新 ref；query 定位语义树之外的 DOM 控件；choose 为下一次文件选择器预置路径。

## Action 协议

1.2.3 原生提供 `acdev action <app> <action> [args|-]`，按总管调用方式执行应用声明的 actions：应用未运行时自动启动，pending/progress 输出到 stderr，最终 JSON（`{ok:true,output}` 或 `{error:{code,message}}`）输出到 stdout，错误退出码 1，Ctrl-C 取消。本机 standalone 会话没有系统代理审批，答案如实为 `approved: false`；guest（--session vm）中由系统代理决定。这不是绕过或伪造审批。

示例（从项目根目录，会话即该目录的 acdev dev）：

```sh
bun run dev
acdev action strapi create_collection_type '{"displayName":"migrationcheck","fields":[{"name":"title","type":"text"},{"name":"body","type":"richtext"},{"name":"cover","type":"media"}]}'
echo '{"collection":"api::migrationcheck.migrationcheck","data":{"title":"Example"},"publish":false}' | acdev action strapi save_entry -
acdev action strapi get_collection_entries '{"collection":"api::migrationcheck.migrationcheck"}'
```

含凭据或图片 base64 的参数经标准输入（`-`）传入，不写入命令历史。handler 未注册时如实返回 `no_handler`。正常交付包用 `acdev install` 安装后由桌面打开，或以官方运行时 `libexec/acdev app <id|dir>` 单独启动；这些路径不开放开发会话。