import type { z } from 'zod'
import type { reviewAnswers, reviewStats } from './prototypeMigration'
import type { FocusSession } from './focusTimer'
import { habitIsPaused, type Habit, type HabitLog } from './habitLogs'
import { summarizeHabitWeek, type HabitWeek } from './habits'
import type { Project } from './projects'
import { db, dayKey, isCompleted, type LifeDatabase } from './tasks'
import { weekDates } from './todayData'

export type ReviewAnswers = Pick<z.infer<typeof reviewAnswers>, 'a' | 'b' | 'c' | 'd'>
export type ReviewStats = z.infer<typeof reviewStats>
export interface WeeklyReview {
  id: string
  wk: string
  savedAt: string
  range?: string
  answers: ReviewAnswers
  stats: ReviewStats
}

export const reviewFields = { a: '做了什么', b: '哪些做得好', c: '遇到的阻碍', d: '下周的重点' } as const
const sources = ['tasks', 'habits', 'habitLogs', 'habitWeeks', 'projects', 'sessions', 'projectEvents', 'weekThemes'] as const
type Draft = { id: string; value: Partial<ReviewAnswers> }
type ProjectChange = { d: string; from: string; to: string }

function reviewDates(week: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) throw Error('无效的复盘周')
  const dates = weekDates(week)
  if (dates[0] !== week) throw Error('复盘周须以周一开始')
  return dates
}

export function reviewRange(week: string, end: string) {
  return week + ' 至 ' + end
}

async function calculate(database: LifeDatabase, dates: string[], currentWeek: string): Promise<ReviewStats> {
  const wk = dates[0]
  const end = dates[6]
  const inRange = (key: string) => key >= wk && key <= end
  const [tasks, habits, logs, summaries, projects, sessions, events, theme] = await Promise.all([
    database.tasks.where('date').between(wk, end, true, true).toArray(),
    database.table<Habit>('habits').toArray(),
    database.table<HabitLog>('habitLogs').where('date').between(wk, end, true, true).toArray(),
    database.table<HabitWeek>('habitWeeks').where('week').equals(wk).toArray(),
    database.table<Project>('projects').toArray(),
    database.table<FocusSession>('sessions').filter(session => inRange(session.d)).toArray(),
    database.table<ProjectChange>('projectEvents').filter(event => inRange(event.d)).toArray(),
    database.table<{ value: string }>('weekThemes').get(wk),
  ])
  const done = tasks.filter(isCompleted)
  let habMin = 0
  const trackedHabits: ReviewStats['habits'] = habits.filter(habit => !habitIsPaused(habit, projects)).map(habit => {
    const records = new Map(logs.filter(log => log.habitId === habit.id).map(log => [log.date, log]))
    const daily = summarizeHabitWeek(habit, dates, records)
    const summary = wk === currentWeek ? undefined : summaries.find(row => row.habitId === habit.id)
    const src = summary ? 'hist' : records.size || wk === currentWeek ? 'live' : 'none'
    const k = summary?.value ?? (src === 'live' ? daily.current : null)
    const t = summary && habit.type === 'daily' ? 7 : daily.goal
    if (habit.type === 'qty') habMin += k ?? 0
    return { n: habit.n, k, t, u: daily.unit, ok: k !== null && t > 0 && k >= t, src }
  })
  const count = (condition: (event: ProjectChange) => boolean) => events.filter(condition).length
  return {
    wk, range: reviewRange(wk, end), planned: tasks.length, done: done.length,
    est: done.reduce((sum, task) => sum + (task.min ?? 0), 0),
    focus: sessions.reduce((sum, session) => sum + session.min, 0), sessions: sessions.length, habMin,
    achieved: trackedHabits.filter(habit => habit.ok).length, tracked: trackedHabits.filter(habit => habit.src !== 'none').length,
    ev: {
      pause: count(event => event.to === 'dormant'),
      restart: count(event => event.from === 'dormant' && event.to === 'active'),
      complete: count(event => event.to === 'completed'),
      start: count(event => (event.from === 'draft' || event.from === 'blocked') && event.to === 'active'),
    },
    theme: theme?.value ?? '', habits: trackedHabits,
  }
}

export function readReview(week: string, currentWeek: string, database = db) {
  const dates = reviewDates(week)
  return database.transaction('r', [...sources, 'drafts'], async () => {
    const stats = await calculate(database, dates, currentWeek)
    const draft = await database.table<Draft>('drafts').get(week)
    return { stats, draft: draft?.value ?? {} }
  })
}

export function saveReviewDraft(week: string, key: keyof ReviewAnswers, value: string, database = db) {
  const drafts = database.table<Draft, string>('drafts')
  return database.transaction('rw', drafts, async () => {
    const existing = await drafts.get(week)
    await drafts.put({ id: week, value: { ...existing?.value, [key]: value } })
  })
}

export function saveWeeklyReview(week: string, answers: ReviewAnswers, database = db, now = new Date()) {
  const dates = reviewDates(week)
  const savedAt = now.toISOString()
  const currentWeek = weekDates(dayKey(now))[0]
  return database.transaction('rw', [...sources, 'reviews', 'drafts'], async () => {
    const stats = await calculate(database, dates, currentWeek)
    const snapshot: WeeklyReview = { id: crypto.randomUUID(), wk: week, range: reviewRange(week, dates[6]), savedAt,
      answers: { ...answers }, stats }
    await database.table<WeeklyReview>('reviews').add(snapshot)
    await database.table<Draft>('drafts').delete(week)
    return snapshot
  })
}

export async function reviewHistory() {
  const snapshots = await db.table<WeeklyReview>('reviews').toArray()
  return snapshots.sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt))
}
