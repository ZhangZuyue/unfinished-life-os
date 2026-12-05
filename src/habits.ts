import { findRole } from './visionData'
import { db, type LifeDatabase } from './tasks'
import { weekDates, type Project } from './todayData'
import { habitValue, type Habit, type HabitLog } from './habitLogs'

export interface HabitWeek {
  habitId: string
  week: string
  value: number
  unit: 'minutes' | 'count'
}

export type HabitDraft = Pick<Habit, 'n' | 'type' | 'target' | 'role' | 'min' | 'projectId'>

export function habitRule(type: Habit['type'], target: number) {
  if (type === 'daily') return '每天'
  return type === 'qty' ? '累计 ' + target + ' 分钟' : '每周 ' + target + ' 次'
}

export function saveHabit(database: LifeDatabase, draft: HabitDraft, id?: string) {
  const habits = database.table<Habit, string>('habits')
  const projects = database.table<Project, string>('projects')
  return database.transaction('rw', [habits, projects, 'roles'], async () => {
    const existing = id ? await habits.get(id) : undefined
    if (id && !existing) throw Error('找不到要编辑的习惯')
    if (existing && existing.type !== draft.type) throw Error('已有习惯的记录方式不能更改')
    if (draft.projectId && !await projects.get(draft.projectId)) throw Error('找不到关联项目')
    const name = draft.n.trim()
    if (!name) throw Error('请输入习惯名称')
    const target = draft.type === 'daily' ? 0 : Number(draft.target)
    if (draft.type !== 'daily' && (!Number.isSafeInteger(target) || target < 1 ||
        (draft.type === 'week' && target > 7))) throw Error(draft.type === 'week' ? '每周目标应为 1 至 7 次' : '请输入正整数分钟目标')

    const habit: Habit = { ...existing, ...draft, id: existing?.id ?? crypto.randomUUID(), n: name,
      roleId: await findRole(database, draft.role), target, g: habitRule(draft.type, target), step: existing?.step || 10 }
    await habits.put(habit)
    return habit.id
  })
}

export function summarizeHabitWeek(habit: Habit, dates: string[], records: ReadonlyMap<string, HabitLog>) {
  const minutes = habit.type === 'qty'
  const unit = minutes ? '分钟' : habit.type === 'daily' ? '天' : '次'
  const values = dates.map(date => habitValue(records.get(date)))
  const goal = habit.type === 'daily' ? values.filter(value => value < 2).length : habit.target ?? 0
  const current = values.reduce((sum, value) => sum + (minutes ? value : Number(value === 1)), 0)
  return { current, goal, unit, achieved: goal > 0 && current >= goal }
}

export function habitStreak(day: string, dates: string[], records: ReadonlyMap<string, HabitLog>) {
  let index = dates.indexOf(day)
  if (habitValue(records.get(day)) !== 1) index--
  let count = 0
  for (; index >= 0 && habitValue(records.get(dates[index])) === 1; index--) count++
  return count
}

export function habitStatistics(habit: Habit, day: string, logs: HabitLog[], summaries: HabitWeek[]) {
  const records = new Map(logs.filter(log => log.habitId === habit.id).map(log => [log.date, log]))
  const historic = new Map(summaries.filter(row => row.habitId === habit.id).map(row => [row.week, row.value]))
  const dates = weekDates(day)
  const current = summarizeHabitWeek(habit, dates, records)
  const trend = Array.from({ length: 7 }, (_, index) => {
    const offset = index - 6
    const period = weekDates(day, offset)
    const summary = offset < 0 ? historic.get(period[0]) : undefined
    const observed = period.some(date => records.has(date))
    return { week: period[0], source: summary !== undefined ? 'summary' : observed || offset === 0 ? 'daily' : 'empty',
      value: summary ?? summarizeHabitWeek(habit, period, records).current }
  })
  return { records, dates, ...current, trend, total: trend.reduce((sum, week) => sum + week.value, 0) }
}

export function readHabits(day: string) {
  const first = weekDates(day, -6)[0]
  const last = weekDates(day)[6]
  const database = db
  return database.transaction('r', ['habits', 'habitLogs', 'habitWeeks', 'projects'], async () => {
    const [habits, logs, summaries, projects] = await Promise.all([
      database.table<Habit>('habits').toArray(),
      database.table<HabitLog>('habitLogs').where('date').between(first, last, true, true).toArray(),
      database.table<HabitWeek>('habitWeeks').where('week').between(first, last, true, true).toArray(),
      database.table<Project>('projects').toArray(),
    ])
    habits.sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity))
    return { habits, logs, summaries, projects }
  })
}
