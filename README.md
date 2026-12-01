# Unfinished Life OS

本地优先的人生规划、项目、习惯和复盘应用。默认使用中文、Asia/Tokyo 时区和空白数据。浏览器通过 IndexedDB 保存记录。

## 在线试用

[在浏览器打开 Unfinished Life OS](https://zhangzuyue.github.io/unfinished-life-os/)。GitHub Actions 从 main 构建并发布生产版。试用记录保存在打开页面的浏览器中。同一设备的 localhost 和在线试用各自保存数据，可使用 JSON 备份迁移。

## 开发

建议使用 Node.js 24 与 pnpm 11。以下命令在项目目录运行。

```sh
pnpm install
pnpm dev
```

在浏览器打开终端显示的地址。从「今天」快速添加一项行动，也可在「项目」先建立长期事项。

## 检查与构建

```sh
pnpm check
pnpm lint
pnpm exec playwright install chromium
pnpm test
pnpm build
pnpm preview
```

`pnpm test` 会构建生产包并使用 Playwright Chromium 验证功能、离线和视觉。HTML 测试报告位于 `playwright-report/index.html`，本次运行的截图也可在报告中查看。`docs/verification/` 保存已审核的截图。若要重新生成供审核的版本，请为对应测试设置环境变量 `UPDATE_VERIFICATION_IMAGES=1`。

## 离线与安装

使用 `pnpm build` 生成 `dist/`。在 HTTPS 或 localhost 提供生产包，首次在线打开后由 Service Worker 缓存应用资源。使用浏览器的“安装应用”功能，或 Safari 分享菜单中的“添加到主屏幕”。开发服务器与生产预览使用不同端口时，分别拥有独立的本地数据。

## 备份

在「设置」导出 JSON 完整备份。导入支持预览，并在确认替换之前下载当前数据。清空时需要输入确认文字，并保留一份下载备份。Markdown 用于阅读或迁移文本。当前记录仅保存在当前浏览器源，请定期把 JSON 备份保存到自己控制的位置。

- [产品与技术设计](Design.md)
- [原型](docs/prototypes/today.html)
- [实施状态](docs/IMPLEMENTATION_STATUS.md)
- [开发决策](docs/DECISIONS.md)
- [开发与发布规范](AGENTS.md)
- [更新日志](CHANGELOG.md)
