import { findRole } from './visionData'
import type { Habit, HabitLog } from './habitLogs'
import type { Project } from './projects'
import { db, type LifeDatabase, type Task } from './tasks'
import { weekDates } from './todayData'

export interface Goal {
  id: string
  lv: 'year' | 'quarter' | 'month' | 'week'
  pk: string
  t: string
  role?: string
  roleId?: string | null
  done: boolean
  parentId: string | null
}

type WeekTheme = { id: string; value: string }
export type MoveDestination = string | null | { postpone: true }

function asDate(key: string) {
  const date = new Date(key + 'T00:00:00Z')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !Number.isFinite(+date) ||
      date.toISOString().slice(0, 10) !== key) throw Error('日期无效')
  return date
}

function assertWeek(key: string) {
  if (asDate(key).getUTCDay() !== 1) throw Error('请选择周一作为周起始日')
}

export async function saveWeekTheme(database: LifeDatabase, week: string, value: string) {
  assertWeek(week)
  const themes = database.table<WeekTheme, string>('weekThemes')
  if (value.trim()) await themes.put({ id: week, value })
  else await themes.delete(week)
}

export function addUnscheduledTask(database: LifeDatabase, title: string) {
  return savePlanTask(database, { title, date: null })
}

export function savePlanTask(database: LifeDatabase, input: { title: string; date?: string | null; minutes?: number; mini?: string; projectId?: string | null; habitId?: string | null; activeLinksOnly?: boolean }, id?: string) {
  return database.transaction('rw', [database.tasks, 'projects', 'habits'], async () => {
    const title = input.title.trim()
    if (!title) throw Error('请输入行动名称')
    const task = id ? await database.tasks.get(id) : undefined
    if (id && !task) throw Error('找不到该任务')
    const date = input.date === undefined ? task?.date ?? null : input.date
    if (date !== null) asDate(date)
    const minutes = input.minutes ?? task?.min ?? 20
    if (!Number.isSafeInteger(minutes) || minutes < 1) throw Error('请输入正整数分钟')
    const projectId = input.projectId === undefined ? task?.projectId ?? null : input.projectId
    const habitId = input.habitId === undefined ? task?.habitId ?? null : input.habitId
    if (projectId && projectId !== task?.projectId) {
      const project = await database.table<Project>('projects').get(projectId)
      if (!project || (input.activeLinksOnly && ['dormant', 'completed'].includes(project.st))) throw Error('无法关联该项目')
    }
    const habit = habitId && habitId !== task?.habitId ? await database.table<Habit>('habits').get(habitId) : undefined
    if (habitId && habitId !== task?.habitId && (!habit || habit.type === 'qty')) throw Error('无法关联该习惯')
    const patch = { title, date, min: minutes, projectId, habitId, mini: input.mini?.trim() ?? task?.mini }
    if (task) {
      await database.tasks.update(task.id, patch)
      return task.id
    }
    return database.tasks.add({ id: crypto.randomUUID(), ...patch, completedAt: null })
  })
}

export function movePlanTask(database: LifeDatabase, id: string, expected: Task['date'], destination: MoveDestination) {
  return database.transaction('rw', database.tasks, async () => {
    const task = await database.tasks.get(id)
    if (!task || task.date !== expected) return undefined
    let next: Task['date']
    if (destination !== null && typeof destination === 'object') {
      if (!task.date) return undefined
      const date = asDate(task.date)
      date.setUTCDate(date.getUTCDate() + 1)
      next = date.toISOString().slice(0, 10)
    } else {
      next = destination
    }
    if (next === task.date) return undefined
    if (next !== null) asDate(next)
    await database.tasks.update(id, { date: next })
    return { id, title: task.title, from: task.date, to: next }
  })
}

export const goalLevels = ['year', 'quarter', 'month', 'week'] as const
export const goalLevelLabels = { year: '年度', quarter: '季度', month: '月度', week: '每周' }

type GoalDraft = Pick<Goal, 'lv' | 'pk' | 't' | 'role' | 'parentId'>

function assertGoalPeriod({ lv, pk }: GoalDraft) {
  if (lv === 'week') return assertWeek(pk)
  const patterns = { year: /^\d{4}$/, quarter: /^\d{4}-Q[1-4]$/, month: /^\d{4}-(0[1-9]|1[0-2])$/ }
  if (!patterns[lv].test(pk)) throw Error('目标周期无效')
}

export function saveGoal(database: LifeDatabase, draft: GoalDraft, id?: string, expectedLevel?: Goal['lv']) {
  assertGoalPeriod(draft)
  const goals = database.table<Goal, string>('goals')
  return database.transaction('rw', [goals, 'roles'], async () => {
    const current = id ? await goals.get(id) : undefined
    if (id && (!current || (expectedLevel && current.lv !== expectedLevel))) throw Error('找不到该目标')
    const rank = goalLevels.indexOf(draft.lv)
    if (draft.parentId) {
      const parent = await goals.get(draft.parentId)
      if (!parent || parent.id === id || goalLevels.indexOf(parent.lv) >= rank) throw Error('上级目标的层级必须高于当前目标')
    }
    if (id && (await goals.where('parentId').equals(id).toArray()).some(child => goalLevels.indexOf(child.lv) <= rank)) {
      throw Error('当前目标的层级必须高于其子目标')
    }
    if (!draft.t.trim()) throw Error('请输入目标内容')
    return goals.put({ ...draft, id: current?.id ?? crypto.randomUUID(), t: draft.t.trim(),
      roleId: await findRole(database, draft.role), role: draft.role?.trim() ?? '', done: current?.done ?? false })
  })
}

export function saveWeeklyGoal(database: LifeDatabase, week: string, title: string, role: string, parentId: string | null, id?: string) {
  return saveGoal(database, { lv: 'week', pk: week, t: title, role, parentId }, id, 'week')
}

export function setGoalDone(database: LifeDatabase, id: string, done: boolean, expectedLevel?: Goal['lv']) {
  const goals = database.table<Goal>('goals')
  return database.transaction('rw', goals, async () => {
    const goal = await goals.get(id)
    if (!goal || goal.done === done || (expectedLevel && goal.lv !== expectedLevel)) return
    if (await goals.where('parentId').equals(id).count()) return
    await goals.update(id, { done })
  })
}

export function setWeeklyGoalDone(database: LifeDatabase, id: string, done: boolean) {
  return setGoalDone(database, id, done, 'week')
}

export function goalTree(goals: Goal[]) {
  const byId = new Map(goals.map(goal => [goal.id, goal]))
  const children = new Map<string, Goal[]>()
  const parentIds = new Map<string, string>()
  const sorted = [...goals].sort((a, b) => goalLevels.indexOf(a.lv) - goalLevels.indexOf(b.lv) || a.pk.localeCompare(b.pk))
  for (const goal of sorted) {
    const parent = goal.parentId ? byId.get(goal.parentId) : undefined
    if (!parent || goalLevels.indexOf(parent.lv) >= goalLevels.indexOf(goal.lv)) continue
    const siblings = children.get(parent.id) ?? []
    siblings.push(goal)
    children.set(parent.id, siblings)
    parentIds.set(goal.id, parent.id)
  }
  const fractions = new Map<string, number>()
  for (const goal of [...sorted].reverse()) {
    const branches = children.get(goal.id) ?? []
    fractions.set(goal.id, branches.length
      ? branches.reduce((sum, child) => sum + (fractions.get(child.id) ?? 0), 0) / branches.length
      : Number(goal.done))
  }
  function roots(year: string) {
    return sorted.filter(goal => goal.pk.startsWith(year) &&
      !byId.get(parentIds.get(goal.id) ?? '')?.pk.startsWith(year))
  }
  return { roots, children, fractions }
}
export function readWeekPlan(day: string, offset: number, database = db) {
  const days = weekDates(day, offset)
  const week = days[0]
  const dates = new Set(days)
  return database.transaction('r', ['tasks', 'weekThemes', 'goals', 'projects', 'habits', 'habitLogs'], async () => {
    const [tasks, theme, goals, projects, habits, logs] = await Promise.all([
      database.tasks.filter(task => task.date === null || dates.has(task.date)).toArray(),
      database.table<WeekTheme>('weekThemes').get(week),
      database.table<Goal>('goals').toArray(),
      database.table<Project>('projects').toArray(),
      database.table<Habit>('habits').toArray(),
      database.table<HabitLog>('habitLogs').where('date').between(week, days[6], true, true).toArray(),
    ])
    return { week, days, tasks, theme, goals: goals.filter(goal => goal.lv === 'week' && goal.pk === week),
      parents: goals.filter(goal => goal.lv !== 'week'), projects, habits, logs }
  })
}
