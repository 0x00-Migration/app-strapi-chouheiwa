# Admin 入口与 window.event

实现：[src/runtime/admin-entry.js](../src/runtime/admin-entry.js)、[src/stage-backend.js](../src/stage-backend.js)。

acdev 0.1.3 跟随 `/` → `/admin` HTTP 重定向后可能仍保留根路径。Admin 加载前使用 history.replaceState 将入口规范到 `/admin`，保留 query 与 hash，避免 React Router 挂载到错误路径。

libacde 的 window.event 可能是可配置但无 setter 的 getter。React 分发事件时会给它赋值；适配脚本只在该属性可配置且不可写时保留现值并改为可写，避免 TypeError。

staging 向打包产物的 Admin HTML 注入入口脚本，并复制 Admin build 到 `web/admin`，供 libacde 从包资源加载 ES 模块。Admin API 仍交给后端。改动对象是包内生成的 HTML 和自有适配代码，不是上游 Strapi / Knex JS；五项验收没有出现 window.event TypeError。

侧栏布局修复将 nav 中内联 display: table 的包装元素改为 block，避免运行时计算成零高度导致 Roles 和模型创建入口隐藏。对话框适配在 DOM 插入时将 aria-labelledby 关联到标题，必要时创建仅供辅助技术读取的标题，并移除悬空 aria-describedby；不改上游 Admin JS。最终验收要求直接语义点击 Roles 且无 DialogTitle 错误。
