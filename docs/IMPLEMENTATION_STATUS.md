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

## 已完成的首条工程流程

React + TypeScript + Vite、Tailwind、Dexie、Vitest 和 Playwright 已接通。src/tasks.ts 使用独立版本 1 数据库 unfinished-life-os-engineering，任务使用 UUID，预留 projectId/habitId。原型 localStorage 保留。src/main.tsx 可在东京当天添加、完成、取消完成任务。界面仅供工程验证，完整视觉迁移待做。

验证通过：类型检查、lint、生产构建、2 项 Vitest、375/1440 px 两项 Chromium E2E。npm audit 报告 0 项。E2E 点击后等待 IndexedDB 提交及 React 订阅刷新，再断言复选框与进度。线上根地址 HTTP 200。

接手位置：从 src/tasks.ts 开始扩展 projects、habits、habitLogs 和周汇总表，先以交接原型 snap() 的完整输出建立 v1 迁移测试，再接导入入口。尚待覆盖同名引用、故障回滚、示例隔离、PWA、全部功能页和视觉对照。

## P0 v1 迁移样本
固定东京时钟，在 Chromium 隔离上下文打开归档原型、切入示例、调用 snap()。连续两次执行 node scripts/generate-prototype-fixture.mjs，样本 SHA-256 相同。样本仅含原型演示数据。

迁移预览已能从 v1 的导出周生成逐日记录、历史周汇总及稳定 ID 关联；同名和已删除的关联留空并提示。复盘答案与统计独立保存。4 项迁移单测及原有 2 项通过，构建、lint 通过。

Dexie v2 保留原有 v1 任务库。导入中在同一读写事务备份当前全部业务表并替换，恢复也保留操作前副本。旧任务有完成标记但无时间戳时保留两者。7 项单测通过，包含最后一张表写入失败后全部业务表及恢复副本逐项一致；构建和 lint 通过。

迁移入口在 src/PrototypeImport.tsx。选择 JSON 后预览，确认后写入独立工程库；可确认恢复最近一次替换前的副本。375 px Chromium 验证取消、格式拒绝、刷新后引用与快照、在 habitWeeks 写入时中止真实 IndexedDB 事务、所有表和恢复副本回滚、恢复原任务。修复窄屏文件选择器导致的横向溢出。最终 7 项 Vitest、3 项 Playwright、lint、类型检查及构建通过。
下一步从交接包 04-NEXT-STEPS 的 P0-5 继续工程原生格式的可下载文件导出和跨设备恢复。当前迁移入口读取原型 v1，最近副本保存在本机同一数据库。

## P0 原生 JSON 备份

原生文件格式使用 app、schemaVersion、exportedAt 和 14 张业务表。导出使用同一只读事务，替换和本机撤销继续使用同一读写事务。本机撤销副本留在当前设备。单测逐表比较往返数据，验证损坏 JSON、版本、缺表、重复 ID、无效关联、字段类型和 10 MiB 上限。9 项单测、3 项既有 Chromium 测试、lint 和构建通过。

备份与恢复入口已接到主界面。支持下载原生 JSON，选择原生或原型 v1 文件预览，确认替换，或恢复最近一次替换前的本机副本。Playwright 实际下载原生备份，在第二个独立 Chromium 实例导入，刷新后逐表比较 14 张表及稳定 ID、关联和复盘快照。损坏关联在预览被拒绝，目标库保持原样。375 px 无页面横向溢出。最终 9 项 Vitest、4 项 Playwright、lint、类型检查和构建通过。

## Today 迁移
IndexedDB 今日查询、休眠项目过滤、精力排序及当周日期计算已接通。11 项单测、lint、类型检查和生产构建通过。

Today 已接入三列 Bento 和窄屏单列布局、归档字体、双主题、指针光晕、进度环、精力档位及快速添加。习惯矩阵、项目和专注统计读取 IndexedDB。主题、精力和减少动效随本地设置保存。专注计时、习惯操作、联动写入及其他独立页面仍待迁移。现有 4 项 Playwright、lint、类型检查和构建通过。

完成反馈已接通勾选描线、卡片回弹、粒子、百分比滚动、撤销提示及全完成烟花。系统和应用减少动效均会停用粒子和烟花，完成、撤销与进度依然可用。Chromium 根据归档原型逐列对照 375/1440 px 的 Bento 布局，并验证刷新持久化、精力顺序、双主题及既有备份流程。最终 11 项单测、7 项 Playwright、lint、类型检查与生产构建通过。视觉对照以栏宽和布局为准。专注区域当前是已记录时长与次数，番茄钟、今日习惯交互和完整任务编辑待后续迁移。
