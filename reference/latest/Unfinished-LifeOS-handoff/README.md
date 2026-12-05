# Unfinished — Life OS（交接包）

本地优先的个人计划追踪应用。这个包里是一个**可直接运行的单文件原型**，视觉和交互方向已经和用户反复确认过；它**不是生产工程**。请用它当作视觉和行为规格，按 `reference/DESIGN_v1_0_original.md` 的技术架构（React + TypeScript + Vite + Dexie/IndexedDB + PWA）重建，并补齐测试和离线能力。

## 包内容

```
README.md                  本文件
AGENTS.md                  给编码代理的工作规则
docs/01-PROGRESS.md        当前进度：功能对照、验收用例 A01–A15 状态、测试结果、已知问题
docs/02-ARCHITECTURE.md    原型的结构、数据模型、持久化格式、函数地图、迁移建议
docs/03-DESIGN-SYSTEM.md   颜色、字体、悬停规则、动效参数、烟花的实现要点
docs/04-NEXT-STEPS.md      按优先级排列的下一步，含验收标准
docs/05-DECISIONS.md       用户做过的设计决定和被否决的方案（不要回退）
src/index.html             原型源码（单文件，内联 CSS/JS，约 75 KB，无构建）
tests/smoke.py             Playwright 冒烟测试（31 项，当前全部通过）
tests/features.py          Playwright 功能测试（15 项，当前全部通过，含假时钟跨午夜）
tests/link.py              Playwright 联动测试（19 项，当前全部通过）
tests/pomo.py              Playwright 番茄钟测试（20 项，当前全部通过）
tests/suggest.py           Playwright 习惯提醒测试（11 项，当前全部通过）
tests/plan.py              Playwright 计划测试（42 项，当前全部通过）
tests/vision.py            Playwright 愿景与资源测试（38 项，当前全部通过）
reference/DESIGN_v1_0_original.md   原始设计书（GPT 编写，权威需求来源）
```

## 运行原型

直接用现代浏览器（Chrome 111+ / Safari 16.2+ / Firefox 121+，需要 `:has()` 和 `color-mix()`）打开 `src/index.html`。
首次加载会请求 Google Fonts（Bricolage Grotesque），离线时自动回退到系统字体。

在线预览（Claude 的 artifact 托管，仅供看效果）：https://claude.ai/artifact/M32Qx7zC9EQcLWS349UXv5

## 运行冒烟测试

```
pip install playwright && playwright install chromium
python tests/smoke.py            # 31 项主流程，默认测试 ../src/index.html
python tests/features.py         # 15 项新增功能：项目进度方式、跨午夜刷新等
python tests/link.py             # 19 项联动：任务/习惯/项目，撤销精确还原
python tests/pomo.py             # 20 项番茄钟：选任务、休息、提前结束、持久化（假时钟）
python tests/suggest.py          # 11 项习惯提醒：建议、紧迫样式、加入任务、撤销、联动
python tests/plan.py             # 42 项计划：月/季/年视图、目标树、导入清洗、375px 溢出
python tests/vision.py           # 38 项愿景与资源：角色/价值观/梦想/十年愿景/资源、联动、导入清洗
python tests/smoke.py path/to/other.html
```

## 原型现状（一段话）

已有九块功能：今日（进度环、任务完成/撤销、精力档位、番茄钟专注模式、全部完成放烟花）、项目（状态看板、休眠/恢复、休眠项目的任务从今日隐藏）、习惯（每周 N 次 / 每天 / 累计分钟）、计划（周视图、拖拽/下拉移动、延期）、复盘（自动统计 + 不可变快照）、设置（localStorage 自动保存、JSON 备份与恢复）、快速添加和编辑删除。新用户从空白开始，右上角“看示例”进入独立的示例数据，不会写入用户数据。

## 给 Codex 的启动指令（建议原样使用）

> 先读 `AGENTS.md`、`docs/01-PROGRESS.md`、`docs/04-NEXT-STEPS.md`，再读 `reference/DESIGN_v1_0_original.md` 第 9、11、12、14 节。`src/index.html` 是已确认的视觉与交互原型，保留在仓库的 `prototype/` 目录，不要删除或重写。在仓库根目录新建正式工程，按 `04-NEXT-STEPS.md` 的 P0 顺序实施，先打通：真实 IndexedDB 存储、任务完成与撤销、进度联动、习惯规则、周计划、项目休眠与恢复、JSON 备份恢复（必须能导入原型导出的 schema v1）。每一步都运行类型检查、lint、构建和测试，如实记录到 `docs/IMPLEMENTATION_STATUS.md`，不要声称没运行过的测试已通过。暂不做云同步、账号、付费 AI、遥测。
