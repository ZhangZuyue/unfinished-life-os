# Today 对照证据

Windows Chromium，固定 Asia/Tokyo 的 2026-12-01。桌面 1440×900，手机版 375×812。原型原件按字节保留，Playwright 仅在验证时使用本地字体复现。应用截图使用显式导入的测试记录。

| 对照 | 原型 | 应用 |
|---|---|---|
| 桌面深色 0% | [03](03-prototype-desktop-dark-zero.png) | [02](02-app-desktop-dark-zero.png) |
| 桌面浅色 20% | [04](04-prototype-desktop-light-partial.png) | [05](05-app-desktop-light-partial.png) |
| 桌面低精力与专注运行 | [14](14-prototype-desktop-low-focus.png) | [06](06-app-desktop-low.png)、[07](07-app-desktop-focus-running.png) |
| 桌面专注暂停 | [15](15-prototype-desktop-focus-paused.png) | [08](08-app-desktop-focus-paused.png) |
| 移动深色 20% | [16](16-prototype-mobile-dark-partial.png) | [10](10-app-mobile-dark-partial.png) |

其他场景包括[桌面空白](01-app-desktop-empty.png)、[移动原型 0%](09-prototype-mobile-dark-zero.png)、[充沛精力](13-app-desktop-high.png)、[移动完成庆祝](11-app-mobile-dark-full.png)和[浅色减少动效](12-app-mobile-light-full-reduced.png)。

变化包括桌面全局导航和移动底栏、正式任务操作、可独立选择专注任务、缩短手机进度卡、禁用未来习惯格及修正不同单位统计。测试同时检查列位置、宽度、触屏、滚动、状态持久化和业务流程。

## 复盘图表

用 Playwright 将合成记录通过本地 JSON 导入路径写入隔离的 IndexedDB。截图分别呈现 [1440×900 深色年度复盘](review-desktop-year.png) 和 [375×812 浅色年度复盘](review-mobile-year.png)。另断言 320px 无横向溢出，并验证时长分段、快照版本与旧备份兼容。

## 成长技能

[成长页面 375px 触屏截图](growth-mobile-375.png)包含近 7 天实际练习、成果证据和已达成里程碑。Playwright 另外验证了 320px 下的换行、单列和无横向溢出。

## 资料库

[资料库 375px 触屏截图](library-mobile-375.png)包含资料元数据、实践顺序、任务实际投入与完成进度。Playwright 另测 320px 单列布局、对话框和触屏排序。

## 收件箱

[收件箱 375px 触屏截图](inbox-mobile-375.png)记录了转换来源、时间、链接及目标入口。Playwright 同时检查了 320px 和 375px 的快速记录对话框、长链接可用性及触屏转换。
