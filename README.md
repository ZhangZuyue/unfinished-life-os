# Unfinished — Life OS

本地优先的人生规划工具。main 发布现有 GitHub Pages 原型；当前开发分支提供 React + TypeScript + Vite 工程的第一条可用流程。开发环境使用 Node 26 和 npm。

运行 `npm ci` 后用 `npm run dev` 开发。验证命令为 `npm run lint`、`npm run build`（含类型检查）、`npm test` 和 `npm run test:e2e`。首次运行浏览器测试需执行 `npx playwright install chromium`。

[工程进度与接手位置](docs/IMPLEMENTATION_STATUS.md) · [编码规则](AGENTS.md) · [Claude 交接资料](reference/Unfinished-LifeOS-handoff-2026-12-05/README.md) · [原型源码](reference/Unfinished-LifeOS-handoff-2026-12-05/src/index.html)

## PWA 安装与离线

执行 `npm run build` 后，用 `npx vite preview --host 127.0.0.1` 本地试用。生产构建在 HTTPS 或 localhost 下注册 Service Worker。首次在线打开并等页面加载完成后，可从浏览器菜单安装或添加到主屏幕。应用会预先缓存界面、字体和按需加载的页面。更新会在旧版应用页面关闭后接管，任务、计划和复盘仍保存在当前浏览器的 IndexedDB 中。[Service Worker 生命周期](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers)

运行 `npx playwright install chromium firefox webkit` 后，`npm run test:pwa` 会验收三个引擎在 375 px 下的布局、离线重启、缓存升级及 JSON 恢复。Chromium 另执行安装条件检查。
