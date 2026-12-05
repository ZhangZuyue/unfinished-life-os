import type { Project } from './projects'
import { db, isCompleted, type LifeDatabase, type Task } from './tasks'
import type { Goal } from './plan'

export interface MonthMilestone { id: string; mk: string; t: string; done: boolean }
interface MonthTheme { id: string; value: string }

export function shiftMonth(month: string, offset: number) {
  const date = new Date(month + '-01T00:00:00Z')
  date.setUTCMonth(date.getUTCMonth() + offset)
  return date.toISOString().slice(0, 7)
}

export function monthGrid(month: string) {
  const start = new Date(month + '-01T00:00:00Z')
  const days = (Date.parse(shiftMonth(month, 1) + '-01') - +start) / 86400000
  return {
    gap: (start.getUTCDay() + 6) % 7,
    days: Array.from({ length: days }, (_, i) => month + '-' + String(i + 1).padStart(2, '0')),
  }
}

export function countDone<T>(items: T[], completed: (item: T) => boolean) {
  return { total: items.length, done: items.filter(completed).length }
}

export function monthlyTotals(month: string, tasks: Task[], milestones: MonthMilestone[], goals: Goal[]) {
  return {
    tasks: countDone(tasks.filter(task => task.date?.startsWith(month + '-')), isCompleted),
    milestones: countDone(milestones.filter(item => item.mk === month), item => item.done),
    goals: goals.filter(goal => goal.lv === 'month' && goal.pk === month).length,
  }
}

export function quarterKey(day: string) {
  const month = Number(day.slice(5, 7))
  return day.slice(0, 4) + '-' + String(Math.floor((month - 1) / 3) * 3 + 1).padStart(2, '0')
}

export function quarterTimeline(quarter: string, projects: Project[], day: string) {
  const start = Date.parse(quarter + '-01')
  const end = Date.parse(shiftMonth(quarter, 3) + '-01')
  const fraction = (instant: number) => (instant - start) / (end - start)
  const months = [0, 1, 2].map(offset => {
    const month = shiftMonth(quarter, offset)
    return { month, width: fraction(Date.parse(shiftMonth(month, 1) + '-01')) - fraction(Date.parse(month + '-01')) }
  })
  const dated = projects.flatMap(project => {
    if (!project.ps && !project.pe) return []
    const from = Date.parse(project.ps || project.pe || '')
    const to = Date.parse(project.pe || project.ps || '') + 86400000
    const left = Math.max(start, from)
    const right = Math.min(end, to)
    return right > left ? [{ project, start: fraction(left), width: (right - left) / (end - start) }] : []
  })
  const today = fraction(Date.parse(day))
  return { months, dated, undated: projects.filter(project => !project.ps && !project.pe && project.st !== 'completed'),
    today: today >= 0 && today < 1 ? today : null }
}

function validateMonth(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw Error('月份无效')
}

export async function saveMonthTheme(database: LifeDatabase, month: string, value: string) {
  validateMonth(month)
  const themes = database.table<MonthTheme>('monthThemes')
  if (value.trim()) await themes.put({ id: month, value })
  else await themes.delete(month)
}

export async function addMonthMilestone(database: LifeDatabase, month: string, title: string) {
  validateMonth(month)
  if (!title.trim()) throw Error('请输入里程碑内容')
  return database.table<MonthMilestone, string>('milestones').add({ id: crypto.randomUUID(), mk: month, t: title.trim(), done: false })
}

export function setMilestoneDone(database: LifeDatabase, id: string, done: boolean) {
  return database.table<MonthMilestone>('milestones').update(id, { done })
}

export function readCalendar(month: string, span: number, database = db) {
  const end = shiftMonth(month, span)
  return database.transaction('r', ['tasks', 'monthThemes', 'milestones', 'goals'], async () => {
    const [tasks, themes, milestones, goals] = await Promise.all([
      database.tasks.where('date').between(month + '-01', end + '-01', true, false).toArray(),
      database.table<MonthTheme>('monthThemes').where('id').between(month, end, true, false).toArray(),
      database.table<MonthMilestone>('milestones').where('mk').between(month, end, true, false).toArray(),
      database.table<Goal>('goals').toArray(),
    ])
    return { month, tasks, themes, milestones, goals }
  })
}
