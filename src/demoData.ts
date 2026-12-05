import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import sample from './prototypeSample.json'
import { importPreview } from './importStorage'
import { migratePrototype } from './prototypeMigration'
import { dayKey, LifeDatabase } from './tasks'
import { weekDates } from './todayData'

const anchor = '2026-12-02'
const msPerDay = 86_400_000
const dateKey = (time: number) => new Date(time).toISOString().slice(0, 10)
const dayOffset = (from: string, to: string) => Date.parse(to) - Date.parse(from)
const monthIndex = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1

export function datedSample(now: Date) {
  const day = dayKey(now)
  const week = weekDates(day)[0]
  const delta = dayOffset(anchor, day)
  const weekDelta = dayOffset(sample.weekKey, week)
  const shift = (key: string, offset = delta) => key ? dateKey(Date.parse(key) + offset) : key
  const instant = (timestamp: string) => new Date(Date.parse(timestamp) + delta).toISOString()
  const month = (key: string) => {
    const index = monthIndex(key) + monthIndex(day) - monthIndex(anchor)
    return Math.floor(index / 12) + '-' + String(index % 12 + 1).padStart(2, '0')
  }
  const quarter = (key: string) => {
    const index = Number(key.slice(0, 4)) * 4 + Number(key.at(-1)) - 1
    const offset = Math.floor(monthIndex(day) / 3) - Math.floor(monthIndex(anchor) / 3)
    return Math.floor((index + offset) / 4) + '-Q' + ((index + offset) % 4 + 1)
  }
  const relative = (map: Record<string, unknown>, transform: (key: string) => string) =>
    Object.fromEntries(Object.entries(map).map(([key, value]) => [transform(key), value]))
  const shortDate = (key: string) => Number(key.slice(5, 7)) + '月' + Number(key.slice(8, 10)) + '日'
  const weekday = (Date.parse(day) - Date.parse(week)) / msPerDay
  return {
    ...sample, weekKey: week,
    tasks: sample.tasks.map(task => ({ ...task, d: task.d && shift(task.d),
      doneAt: task.doneAt && instant(task.doneAt),
      auto: null })),
    projects: sample.projects.map(project => ({ ...project, ps: shift(project.ps ?? ''), pe: shift(project.pe ?? ''),
      back: shift(project.back ?? '') })),
    habits: sample.habits.map(habit => ({ ...habit, w: habit.w.map((value, i) => {
      const source = i + 2 - weekday
      return i <= weekday ? habit.w[source] ?? value : 0
    }) })),
    sessions: sample.sessions.map(row => ({ ...row, d: shift(row.d), at: instant(row.at) })),
    events: sample.events.map(row => ({ ...row, d: shift(row.d), at: instant(row.at) })),
    reviews: sample.reviews.map(row => {
      const wk = shift(row.wk, weekDelta)
      const range = shortDate(wk) + ' – ' + shortDate(shift(wk, 6 * msPerDay))
      return { ...row, wk, range, savedAt: instant(row.savedAt), stats: { ...row.stats, wk, range } }
    }),
    weekThemes: relative(sample.weekThemes, key => shift(key, weekDelta)),
    monthThemes: relative(sample.monthThemes, month),
    milestones: sample.milestones.map(row => ({ ...row, mk: month(row.mk) })),
    goals: sample.goals.map(goal => {
      const period = { week: () => shift(goal.pk, weekDelta), month: () => month(goal.pk),
        quarter: () => quarter(goal.pk), year: () => String(Number(goal.pk) + Number(day.slice(0, 4)) - Number(anchor.slice(0, 4))) }
      return { ...goal, pk: period[goal.lv as keyof typeof period]() }
    }),
  }
}

export async function createDemoDatabase(source: LifeDatabase, now = new Date()) {
  const database = new LifeDatabase('unfinished-life-os-demo', { indexedDB: new IDBFactory(), IDBKeyRange }, true)
  try {
    const current = await source.table('settings').get('preferences')
    const plan = migratePrototype(datedSample(now))
    if (current) plan.rows.settings = [current]
    await importPreview(database, plan)
    return database
  } catch (error) {
    database.close()
    throw error
  }
}
