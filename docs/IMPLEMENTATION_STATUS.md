# 正式工程进度

## 2026-12-05 原型基线

原始交接包在 reference/Unfinished-LifeOS-handoff-2026-12-05。该目录已解压，15 个文件。归档提交 2024d2d；备份标签 backup/pre-claude-20261205。线上入口仍由 main 根目录提供。原型从 46,177 字节增加到 108,888 字节，目标树、月历与快照均已通过交互验证。

Windows Chromium，Python Playwright 1.65.3。给每个脚本显式传入交接包 src/index.html 的绝对路径。逐项检查 PASS/FAIL（脚本退出码不代表所有断言通过）。smoke 31/31，features 15/15，link 19/19，pomo 20/20，suggest 11/11，plan 42/42。375 和 1440 像素均覆盖。Safari、Firefox、真机待验。

## 工程任务与验收

1. 首条任务流程：React、TS、Vite、Dexie；添加任务、完成、撤销后刷新，ID 与状态保持；空库正常。
2. 迁移与恢复：用真实原型生成的合成 v1 导出验证所有表、旧周汇总、同名和缺失关联、历史快照。预览并确认、事务替换、失败回滚、替换前备份。禁止自动覆盖用户存储。
3. 依次迁移 Today、Projects、Habits、Focus、Plan、Review、Settings。每页对照归档原型，测双主题、减少动效、键盘与手机。Plan 另测五个视图及父目标汇总。
4. 验证东京跨日及周/月/季/年边界、后台计时恢复、PWA 离线写入和升级。切换 Pages 前通过 A01–A15 并验证导出可恢复。
5. 新产品设计按交接包 04-NEXT-STEPS 和用户 P3 顺序处理，未决设计留给 Claude。
