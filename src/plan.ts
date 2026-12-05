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

export function savePlanTask(database: LifeDatabase, input: { title: string; date?: string | null; minutes?: number }, id?: string) {
  return database.transaction('rw', database.tasks, async () => {
    const title = input.title.trim()
    if (!title) throw Error('请输入行动名称')
    const task = id ? await database.tasks.get(id) : undefined
    if (id && !task) throw Error('找不到该任务')
    const date = input.date === undefined ? task?.date ?? null : input.date
    if (date !== null) asDate(date)
    const minutes = input.minutes ?? task?.min ?? 20
    if (!Number.isSafeInteger(minutes) || minutes < 1) throw Error('请输入正整数分钟')
    if (task) {
      await database.tasks.update(task.id, { title, date, min: minutes })
      return task.id
    }
    return database.tasks.add({ id: crypto.randomUUID(), title, date, min: minutes, projectId: null, habitId: null, completedAt: null })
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

export function saveWeeklyGoal(database: LifeDatabase, week: string, title: string, role: string, parentId: string | null, id?: string) {
  assertWeek(week)
  const goals = database.table<Goal, string>('goals')
  return database.transaction('rw', goals, async () => {
    const current = id ? await goals.get(id) : undefined
    if (id && current?.lv !== 'week') throw Error('找不到该周目标')
    if (parentId) {
      const parent = await goals.get(parentId)
      if (!parent || parent.lv === 'week') throw Error('上级目标的层级必须高于周目标')
    }
    if (!title.trim()) throw Error('请输入目标内容')
    return goals.put({ id: current?.id ?? crypto.randomUUID(), lv: 'week', pk: week,
      t: title.trim(), role: role.trim(), done: current?.done ?? false, parentId })
  })
}

export async function setWeeklyGoalDone(database: LifeDatabase, id: string, done: boolean) {
  await database.table<Goal>('goals').where('id').equals(id).modify(goal => {
    if (goal.lv === 'week' && goal.done !== done) goal.done = done
  })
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
