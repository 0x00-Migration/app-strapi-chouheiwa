# 可写项目根和数据目录

实现：[src/runtime/project.js](../src/runtime/project.js)、[src/server.js](../src/server.js)。

运行根为 `$ACDE_APP_DATA/strapi`。首次启动把种子项目的 `src`、`database`、`public` 复制到临时初始化目录，创建 `.tmp` 和随机密钥文件，再通过 rename 完成初始化；`.seeded` 标记防止再次复制用户模型。缺少 ACDE_APP_DATA 或遇到无法识别的已有项目时拒绝覆盖。

后续启动更新发布方负责的 config、package.json、jsconfig.json、favicon.png，并将 node_modules 和 build 链接到安装包。用户模型、迁移、扩展、上传、数据库和密钥保留在可写目录。默认数据库为 `$ACDE_APP_DATA/strapi/.tmp/data.db`，上传在 `public/uploads`，密钥文件权限为 0600。

Content-Type Builder 必须能写模型并重载，所以保留 Strapi 的 development 模式，但关闭在线 Admin 编译、安装依赖、自动打开浏览器和遥测。已有完整停止/重启验收确认 V2、草稿及 96×96 PNG 保留；验收数据与密钥不入库。
