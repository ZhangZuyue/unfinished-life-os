# 02 原型架构、数据模型与迁移建议

## 1. 原型结构（`src/index.html`，约 600 行）

- 单文件：`<style>` → HTML 骨架 → 一个 `<script>`，没有构建，没有依赖。唯一外部请求是 Google Fonts 样式表。
- **路由**：URL hash。`#today`（默认）、`#projects`、`#habits`、`#plan`、`#review`、`#settings`。`route()` 切换 `#pg-*` 容器的 `hidden` 属性，并调用对应的 `*Render()`。
- **渲染**：每个页面一个渲染函数，用字符串拼 HTML 再赋给 `innerHTML`。事件用委托（`#tasks`、`#board`、`#hg`、`#wgrid` 等）。
- **全局状态**（都是 `var` 全局）：

| 变量 | 含义 |
|---|---|
| `ALL` | 全部任务（数据源）。`T` 是由 `syncT()` 从 `ALL` 里筛出 `d === TK`（今天）的**派生视图**，两个数组里是同一批对象 |
| `PJ` | 项目 |
| `HB` | 全部习惯；`H` 是其中非“累计分钟”的子集（今日页的习惯卡用它）。两个数组里是同一批对象 |
| `WT` | 周主题，键是周一的日期 `YYYY-MM-DD` |
| `SES` | 专注记录 |
| `PEV` | 项目状态变化事件 |
| `REV` | 已保存的复盘快照；`RD` 是各周未保存的草稿 |
| `now / TK / today` | 加载时的当前时间 / 今天的日期键 / 今天是周几（周一 = 0）。只在加载时计算；`dayCheck()` 每分钟和切回标签页时检查，日期变了就 `persist()` 后 `location.reload()` |

## 2. 数据模型（原型里的实际字段）

```text
Task      { id, t(标题), min(计划分钟), mini(最小行动文案), c(颜色), pr(所属项目名!), d(日期键或 null=待安排), done, doneAt(ISO 或 null),
            hab(关联习惯名，可空，仅非累计类),
            auto{n,i,prev,set}  完成时记录“自动打了哪个习惯、哪一天、原值、是否真的改了”，撤销时据此精确还原,
            pLast  完成时保存的项目“最后活动”原值，撤销时还原 }
Project   { id, n, r(角色文字), c, st: active|blocked|dormant|draft|completed, last(文字), nx(下一步), why(休眠原因), back(复查日期),
            pmode: none|count|check|tasks|manual,
            count 模式: pcur, ptar, punit;  check 模式: items[{t,done}];  manual 模式: pv(0..1);  tasks 模式: 无字段，按 ALL 中 pr===n 的任务派生,
            pm(遗留字段，不再使用) }
Habit     { n, g(频率文案), role, proj(关联项目名，可空), c, type: week|daily|qty, target, unit, step(qty 每次增量), min(最小版本),
            w[7]  本周七天: 布尔类型 0未记录 1完成 2计划休息 3不适用；qty 类型为当天分钟数,
            hist[6] 前 6 周的结果（次数或分钟），最旧在前，hist[5] 是上周 }
Session   { at(ISO), d(本地日期键), min(实际分钟), pr(项目名), tid(任务 ID 或 null) }   // 完成的专注或提前结束的专注；演示快进/重置不记录
ProjEvent { at, d, id, n, from, to }                          // 项目状态变化
Role      { id, n, d(描述), c(颜色), on(启用) }                    // 数组顺序即显示顺序；项目/习惯/目标用名称文字引用
Value     { id, n, d }
Dream     { id, t, k: own|be|do, st: idea|explore|project|paused|done, note, proj(转化后的项目名) }
Vision    { id, role(角色名，可空), yr: 1|3|5|10, t }                // 同一 role+yr 唯一
Resource  { id, type: time|space|equipment|people|knowledge|money|other, n, av: ok|limited|none, lim, note, proj }
Milestone { id, mk(月键 YYYY-MM), t, done }                          // 月度里程碑
Goal      { id, lv: year|quarter|month|week, pk(周期键: 2026 / 2026-Q4 / 2026-12 / 该周周一日期), role(文字), t, done, parent(上级目标 id 或 null) }
            // 进度: 叶子 = done?1:0；父目标 = 子目标进度的平均值（gprog）；上级层级必须高于子级
MonthTheme { 'YYYY-MM': 文字 }
Project 另有可选 ps / pe（起止日期 YYYY-MM-DD），用于季度时间线
Review    { id, wk(周一键), range(文案), savedAt, answers{a,b,c,d}, stats{...} }   // stats 是保存时的计算结果，之后不再重算
```

**规则**
- 项目进度由 `pprog(p)` 派生：count = pcur/ptar；check = 已完成里程碑/总数；tasks = 关联任务已完成/总数（无关联任务时不显示进度条）；manual = pv；none = 未设定。
- 联动（`linkApply(x,val)`）：完成任务 → 项目 `last='今天'`；若 `x.hab` 指向非累计习惯，则把今天的格子设为 1，并记录 `x.auto`；撤销 → 只有当格子仍是 1 且 `auto.set` 为真时才还原为 `auto.prev`，手动改过则不动。项目休眠（`dormant(name)`）时，关联习惯在今日卡隐藏、习惯页变淡、不计入 `rstats`。
- 今日完成度 = 今日任务中“所属项目未休眠”的已完成数 / 总数；总数为 0 时显示“—”。
- 习惯达标：`week` 类型 完成数 ≥ target；`daily` 类型 完成数 ≥ 本周“未记录或完成”的天数（休息/不适用的天不算）；`qty` 类型 分钟合计 ≥ target。
- 复盘统计：任务 = 被安排在该周的任务；实际时长 = 该周的 `SES.min` + 当周分钟型习惯合计；估算时长 = 已完成任务的 `min` 之和，**单独展示，不计入实际**；习惯达成 = 当周实时数据或 `hist`，超出 6 周的显示“无记录”。

## 3. 持久化（localStorage，键 `unfinished.v1`）

```json
{
  "app": "unfinished", "v": 1, "weekKey": "2026-11-30", "savedAt": "ISO",
  "tasks":    [ { "id":1, "t":"...", "min":15, "mini":"...", "c":"#A78BFA", "pr":"日语口语", "d":"2026-12-02", "done":false, "doneAt":null } ],
  "projects": [ { "id":1, "n":"日语口语", "r":"语言学习者", "c":"#A78BFA", "st":"active", "last":"今天", "nx":"...", "pmode":"count", "pcur":7, "ptar":30, "punit":"次", "items":[], "pv":null, "pm":"", "why":"", "back":"" } ],
  "habits":   [ { "n":"日语练习", "g":"每周 3 次", "role":"", "c":"#A78BFA", "type":"week", "target":3, "unit":"次", "step":10, "min":"...", "w":[1,0,1,0,0,0,0], "hist":[2,3,3,1,2,3] } ],
  "weekThemes": { "2026-11-30": "文字" },
  "monthThemes": { "2026-12": "文字" },
  "milestones": [ { "id":101, "mk":"2026-12", "t":"...", "done":false } ],
  "roles": [ { "id":901, "n":"语言学习者", "d":"", "c":"#A78BFA", "on":true } ],
  "values": [ { "id":902, "n":"...", "d":"..." } ],
  "dreams": [ { "id":903, "t":"...", "k":"do", "st":"idea", "note":"", "proj":"" } ],
  "vision": [ { "id":904, "role":"语言学习者", "yr":3, "t":"..." } ],
  "resources": [ { "id":905, "type":"space", "n":"...", "av":"none", "lim":"", "note":"", "proj":"" } ],
  "goals": [ { "id":201, "lv":"year", "pk":"2026", "role":"语言学习者", "t":"...", "done":false, "parent":null } ],
  "sessions": [ { "at":"ISO", "d":"2026-12-02", "min":25, "pr":"日语口语", "tid":1 } ],
  "events":   [ { "at":"ISO", "d":"2026-12-02", "id":1, "n":"电子琴", "from":"draft", "to":"active" } ],
  "drafts":   { "2026-11-30": { "a":"", "b":"", "c":"", "d":"" } },
  "reviews":  [ { "id":1, "wk":"2026-11-30", "range":"...", "savedAt":"ISO", "answers":{ "a":"","b":"","c":"","d":"" }, "stats":{ } } ],
  "settings": { "theme":"dark|light", "calm":false, "focusMin":25, "breakMin":5 }
}
```

- `snap()` 生成，`apply(o)` 载入，`validate(o)` 校验（类型、日期格式、项目状态枚举、习惯类型和 `w` 长度为 7）。
- `persist()` 每秒检查一次，序列化结果有变化才写入；`pagehide` 和页面隐藏时再写一次。
- `apply()` 做周结转：若存档的 `weekKey` 不是当前周，把存档周的结果压入 `hist`（隔了多周则补 0），再把 `w` 清零。
- 载入损坏的数据时，原内容另存到 `unfinished.v1.bak`，改用空白数据。
- 导入时对所有文本字段用 `cl()` 去掉 `<>"`，颜色必须匹配 `#hex`。**这是原型层面的权宜之计，正式版请用框架转义 + 严格 schema 校验。**

## 4. 示例模式

`SAMPLE` 在加载时抓取（代码里写死的那套初始数据），`EMPTY` 是空白快照。新用户载入 `EMPTY`。`enterDemo()`：先 `persist()`，把当前数据存入 `REAL`，设 `NOSAVE=true`，`apply(SAMPLE)`，再补几条专注记录、一条项目事件和一份上周复盘；`exitDemo()` 用 `apply(REAL)` 恢复。示例模式下设置页的备份、导入、清空会被拦住。

## 5. 函数地图

| 区域 | 函数 |
|---|---|
| 联动 | `linkApply` `hlink` `linkInfo` `touchProj` |
| 愿景与资源 | `vRender`（按 `VV` 渲染五个子页）`VK`（数据驱动的表单定义：每种实体一份字段表，`vfield` 生成表单，`qsave/qdel` 的通用分支负责保存/删除/撤销）`renameRole` `dreamToProject` `rl`（角色下拉建议）；数组 `ROLES VALS DREAMS VIS RES` |
| 计划（月/季/年/目标） | `pvShow` `plView`（视图切换，`wkRender` 在非周视图时转发给 `plView`）`moRender` `qrRender` `yrRender` `gRender` `gnode` `gprog` `wgRender` `gclick`；状态变量 `PV MY MMo MSEL QY QQ YY GYY` |
| 习惯提醒 | `hsug`（计算建议）`hsRender`（渲染到 `#hsg`）、`#hsg` 的点击处理器 |
| 今日 | `render` `order` `flip`（完成/撤销）`burst`（粒子）`habs`（今日习惯卡）`dormant` |
| 番茄钟 | `pdraw`（唯一的渲染函数）`ptick` `pfin` `plog`（写专注记录）`ptasks` `pname`；状态变量 `FM BM mode TOT left run ptask ptname lastTid` |
| 烟花 | `fireworks` `rocket` `boom` → `willow` / `peony`+`tuft`（深色）、`cluster`（浅色）；`loop` 画布主循环；`boomOld` 是遗留死代码，忽略 |
| 项目 | `pcard` `pjRender`（含 FLIP 动画）`projToday` `pprog`（进度派生）`qmode`（编辑窗口按进度方式显示字段）、点击处理器里的状态流转（休眠/恢复/完成/+1/里程碑） |
| 习惯 | `hstat` `hstk` `hcard` `hbRender` |
| 计划 | `wkRender` `wcard` `wmove`、DnD 处理器、`dk/addD`（日期工具） |
| 复盘 | `rstats`（统计）`sh`（统计卡 HTML）`rh`（历史快照）`rview` `cleanStats` |
| 编辑 | `openQA` `qrender` `qsave` `qdel` `qdone` |
| 数据 | `snap` `validate` `apply` `persist` `refreshAll` `wkey` `cl` `cc` |
| 示例 | `enterDemo` `exitDemo` `demoExtras` `demoUI` |
| 其他 | `toast`（带 `undoFn` 撤销）`route` `reduced`（是否减少动效） |

## 6. 托管环境带来的限制（正式工程不受这些限制）

原型是在 Claude 的 artifact 托管里发布的，所以：脚本只能来自 cdnjs/jsdelivr 等白名单，不能下载文件（所以备份是“复制 JSON”，导入支持粘贴或选文件），localStorage 按浏览器和设备隔离。正式工程可以直接提供文件下载、使用 IndexedDB 和 Service Worker。

## 7. 迁移到正式工程的建议映射

| 原型 | 正式工程（对应设计书第 9 节） |
|---|---|
| 全局数组 + `snap/apply` | Dexie 表：tasks、projects、habits、habitLogs（**逐日记录**，替代 `w`+`hist`）、sessions、projectEvents、reviews、settings；带 `schemaVersion` 迁移 |
| `task.pr`（项目名） | `task.projectId`；`session.taskId` / `projectId` |
| `rstats` / `hstat` / 完成度 | `domain/` 里的纯函数 + 统一 selector，带 Vitest 单测 |
| `flip` / `completeTask` 等分散修改 | `application/` 里的用例，用事务一次写入“任务完成 + 事件 + 相关打卡” |
| `now/TK/today` | `lib/time`：默认 Asia/Tokyo，可配置；午夜与周一边界重算 |
| `innerHTML` 拼接 | React 组件 + 框架转义 |
| 备份 JSON v1 | 保留导入器，把 v1 转成新 schema（`habits.w/hist` 无法还原为逐日记录，只能写入周汇总，见 `04-NEXT-STEPS.md` 的迁移说明） |
