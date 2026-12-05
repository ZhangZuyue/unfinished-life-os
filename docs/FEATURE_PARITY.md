# 功能一致性矩阵

- 参考文件 `reference/latest/unfinished-today-v2.html`，与同目录交接包的 `src/index.html` 字节一致。
- SHA-256 `da132e898ef5e37cc51a46abfff5148b443b0cf87658e5d7aecc3db6b776642b`。
- 归档 Git 提交 `b7cfb7bf2bc6b586865f4a3607c01066e83e7f08`。正式工程对照起点 `41a6aca`。
- 设计书 `DESIGN_v1_0_original.md`，辅以交接进度第 11 节、架构、设计规范和决策记录。
- 状态取值为 PASS、PARTIAL、MISSING、DIFFERENT、DEFERRED、UNVERIFIED。PASS 需要行为与验证证据。

| 编号 | 页面与原型行为 | HTML 位置 | React 对应 | 状态 | 视觉与交互差异 | 数据差异 | 测试与剩余任务 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| G01 | 全局示例入口、提示及退出 | 245, 694–701 | DemoMode, PageNav, demoData | PASS | 全局入口与状态提示 | 独立内存库，相对东京日期 | Chromium 切页、修改、退出、刷新、重新进入；Vitest 跨年、禁止导出 |
| G02 | 全局快速添加、撤销、主题与减少动效 | 245, openQA, toast | Today, PlanEditor, Settings | PARTIAL | 全局同位入口、快速弹窗和 N 快捷键；现有编辑表单共用跨页保存撤销 | 偏好已存库 | Playwright 覆盖跨页标签、系统减少动效，以及编辑后撤销关联并刷新 |
| T01 | 今日 Bento、精力、任务及进度环 | pg-today, render | Today, TodayCards | PARTIAL | 四视口对照，已对齐三列、环、日期和专注卡，信息密度仍有差异 | 已接任务、会话与习惯 | Playwright 同数据双主题和工作流；Today 编辑与快速添加恢复计划分钟、最小行动、日期和联动文案 |
| T02 | 任务反馈、粒子、数字滚动和烟花 | burst, render, fireworks | Today, TodayFireworks | PARTIAL | 按压、对勾、粒子及双主题烟花已记录关键帧 | 无 | Playwright 检查动画对象、Canvas 像素及系统减少动效；轨迹与原型仍需逐项复核 |
| T03 | 专注、暂停、恢复、休息、示例快进 | pg-today, pomodoro controls | FocusCard, focusTimer | PARTIAL | 已捕获两侧专注弱化帧，并补演示快进 | 已接实际会话和防重复逻辑 | Chromium 验证四秒快进进入休息且不计入专注时长；长期计时与休息用已有测试 |
| H01 | 习惯矩阵、趋势、分钟及今日建议 | pg-habits, habs, hstat | HabitsPage, TodayCards | PARTIAL | 双主题紧凑习惯卡，周趋势可点按精确值，保留已验证打卡反馈 | 每日及每周记录已接库 | 单测提醒防重及项目最近活动随真实记录撤销，已有打卡联动测试 |
| P01 | 项目看板、休眠恢复、各进度模式 | pg-projects, pprog | ProjectsPage, projects | PARTIAL | 紧凑合并进度及活动摘要，休眠与恢复保留 FLIP 过渡和撤销 | 稳定 ID 已接任务习惯 | 单测事件撤销及独立历史保留，Playwright 验证项目与习惯删除撤销 |
| L01 | 周主题、待安排池、拖拽、延期、角色目标 | pg-plan, 周计划事件 | PlanPage, WeekPlan | PARTIAL | 手机周看板调整为紧凑日期栏和行内添加；Playwright 验证移动和布局，仍保留标准表单及状态控件 | 计划与 Today 共用任务 | Playwright 补测编辑、删除、撤销、日期与 Today 同步 |
| L02 | 月历、月主题、里程碑 | pg-plan, 月计划渲染 | PlanPeriodViews | PARTIAL | 待核对视图、弹窗与空态 | 已接库 | 补齐原日期标题、状态图标和添加按钮；已复测编辑、删除及同步 |
| L03 | 季度项目时间线、年度概览、12 月份 | pg-plan, 季年计划渲染 | PlanPeriodViews | PARTIAL | 待核对时间线与月份卡片 | 已接库 | 同尺寸对照及边界验证 |
| L04 | 多级目标树及自动汇总 | pg-plan, 目标树事件 | GoalTreeView | PARTIAL | 待核对完整编辑流程 | 目标父子与角色用稳定 ID | 单测删除上级保留子目标与撤销，跨期及保存用已有 Playwright |
| R01 | 周复盘与不可变历史 | pg-review, rstats | ReviewPage, review | PARTIAL | 周复盘按原稿文案呈现并滚动数字，历史快照保持静态 | 工程已有月季年统计，草稿可撤销，已保存历史仍不可变 | 核对示例快照与帧 |
| V01 | 角色增删改、启停排序、关联计数和改名 | 790–806, 814–818 | VisionPage, visionData | PARTIAL | 已完成双主题与四种视口目标页截图，细节仍待验收 | 稳定 ID 及改名联动 | Playwright 编辑刷新，单测计数来源、排序与删除撤销 |
| V02 | 价值观增删改、描述与可留空 | 791, 807 | VisionPage | PARTIAL | 已完成双主题与四种视口目标页截图，细节仍待验收 | 独立表 | Playwright 新建，编辑删除交互待补测 |
| V03 | 三类梦想、状态、备注、转草稿、撤销及实现 | 792, 808, 813, 819–820 | VisionPage, visionData | PARTIAL | 实现反馈帧待核对 | 事务与项目 ID | Playwright 转换、撤销及实现，单测后续修改保护 |
| V04 | 按角色的 1/3/5/10 年愿景矩阵 | 793, 809–810, 821 | VisionPage, visionData | PARTIAL | 已完成双主题与四种视口目标页截图，细节仍待验收 | 角色与年限事务校验；矩阵恢复原型列宽、状态、字体和间距 | Playwright 空白格编辑、角色改名、刷新和 390 px |
| V05 | 资源与项目关联、具备条件时解除阻塞、撤销 | 794, 811, 822 | VisionPage, visionData | PARTIAL | 已完成双主题与四种视口目标页截图，细节仍待验收 | 项目 ID 与状态事件事务 | Playwright 新建，单测启动、撤销和防重 |
| S01 | JSON 备份、恢复、清空保护 | snap/apply 534+, pg-settings | BackupPanel, nativeBackup, prototypeMigration | PARTIAL | 工程已有预览和确认 | 新版五类实体纳入迁移、预览和原生备份 | Playwright 验证最新原型导入和跨浏览器上下文原生恢复；旧版及失败回滚另有回归 |
| S02 | 构建版本、提交 SHA 和原型基准 | 工程验收要求 | Settings 构建信息 | PASS | 页面显示名、源码提交与原型 SHA-256 | Vite 嵌入构建元数据 | 已核对公网 UI、release.json 与 12 个产物哈希 |
| X01 | 双主题与响应式同视口、同数据对照 | CSS 及全部页面 | style.css | PARTIAL | 120 组双主题同条件截图，React 无页面级横溢 | 同一原型样本，工程禁止未来打卡 | 见视觉对照报告，仍需部分动画和视觉差异验收 |

UI 高保真逐页结果、截图路径、已知视觉及文案差异见 [UI 高保真复核](HIGH_FIDELITY_AUDIT.md)。

本地临摹副本复测见 HIGH_FIDELITY_AUDIT。全页无横向溢出，Plan 月与 Review 仍有排版余差，线上发布后保持正式工程的备份与历史行为。
