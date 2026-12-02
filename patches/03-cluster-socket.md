# cluster 与 AF_UNIX socket

实现：[src/server.js](../src/server.js)、[src/runtime/socket.js](../src/runtime/socket.js)。

启动层调用固定版本的上游 `develop` 实现，保留 reload → kill → killed → fork 的模型更新流程。主进程管理 worker、退出和信号，显式回收已经关闭服务的旧 worker；子进程不 detached，保持运行时进程组管理。

acdev preload 负责将逻辑端口 1337 映射到 `$ACDE_APP_SOCKETS/1337.sock`。适配器只给对应 listen 请求增加 `exclusive: true`，避免 cluster 在 Strapi destroy/fork 过程中保留共享监听句柄；仍使用 acdev 的路径映射、陈旧 socket 清理和运行时通知。缺少 socket 目录或 preload 时失败，不回退公网 TCP。

已有 Content-Type Builder 保存触发真实 cluster 重载；完整退出后记录显示无剩余 worker、session 进程或 socket。没有更改上游 Strapi 的重载 JS，也没有修改 Knex。
