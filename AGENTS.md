# 正式工程开发规则

先读 docs/IMPLEMENTATION_STATUS.md，再读 reference/Unfinished-LifeOS-handoff-2026-12-05 下的 AGENTS.md、docs/01 至 05 和 reference/DESIGN_v1_0_original.md。归档规则适用于正式工程。01-PROGRESS 第 10 节是多周期计划与目标树的行为基准。视觉冲突遵循 03 和 05。

每个独立任务运行相关测试，更新同一份工程进度，检查差异后使用英文 Conventional Commit。阶段结束正常推送并核对远程 SHA。main 根首页是线上版本。发布切换前在开发分支完成验收。归档目录保持原样。

使用稳定 ID、事务和本地数据；示例隔离，快照不可变，破坏性操作先备份。所有动效支持减少动效。不得提交用户数据、备份或密钥。
