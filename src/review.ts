import type { z } from 'zod'
import type { reviewAnswers, reviewStats } from './prototypeMigration'
import type { FocusSession } from './focusTimer'
import { habitIsPaused, type Habit, type HabitLog } from './habitLogs'
import { summarizeHabitWeek, type HabitWeek } from './habits'
import type { Project } from './projects'
import type { MonthMilestone } from './planPeriods'
import { db, dayKey, isCompleted, type LifeDatabase } from './tasks'
import { inPeriod, reviewBuckets, reviewKey, reviewPeriod, weekWindows, type ReviewPeriod } from './reviewPeriods'

export type ReviewAnswers = Pick<z.infer<typeof reviewAnswers>, 'a' | 'b' | 'c' | 'd' | 'e' | 'f'>
export type ReviewStats = z.infer<typeof reviewStats>
export interface WeeklyReview {
  id: string
  wk: string
  savedAt: string
  range?: string
  period?: ReviewPeriod
  answers: ReviewAnswers
  stats: ReviewStats
}

export const reviewFields = { a: '做了什么', b: '哪些做得好', c: '遇到的阻碍', d: '下周的重点' } as const
export const longerReviewFields = { a: '实际成果', b: '计划偏差', c: '需要调整的目标', d: '下一阶段重点', e: '愿景推进' } as const
const sources = ['tasks', 'habits', 'habitLogs', 'habitWeeks', 'projects', 'sessions', 'projectEvents', 'weekThemes',
  'monthThemes', 'milestones'] as const
type Draft = { id: string; value: Partial<ReviewAnswers> }
type ProjectChange = { d: string; from: string; to: string }

export function reviewRange(start: string, end: string) {
  return start + ' 至 ' + end
}

function weeklyPeriod(week: string) {
  const period = reviewPeriod(week, 'week')
  if (period.start !== week) throw Error('复盘周须以周一开始')
  return period
}

async function calculate(database: LifeDatabase, period: ReviewPeriod, currentWeek: string): Promise<ReviewStats> {
  const { start, end, kind } = period
  const windows = weekWindows(period)
  const wk = windows[0].week
  const [tasks, habits, logs, summaries, projects, sessions, events, theme, milestones] = await Promise.all([
    database.tasks.where('date').between(start, end, true, true).toArray(),
    database.table<Habit>('habits').toArray(),
    database.table<HabitLog>('habitLogs').where('date').between(start, end, true, true).toArray(),
    database.table<HabitWeek>('habitWeeks').where('week').between(wk, end, true, true).toArray(),
    database.table<Project>('projects').toArray(),
    database.table<FocusSession>('sessions').filter(session => inPeriod(session.d, period)).toArray(),
    database.table<ProjectChange>('projectEvents').filter(event => inPeriod(event.d, period)).toArray(),
    kind === 'week' ? database.table<{ value: string }>('weekThemes').get(wk)
      : kind === 'month' ? database.table<{ value: string }>('monthThemes').get(start.slice(0, 7)) : undefined,
    kind === 'week' ? [] : database.table<MonthMilestone>('milestones').where('mk')
      .between(start.slice(0, 7), end.slice(0, 7), true, true).toArray(),
  ])

  const minutesByDate = new Map<string, number>()
  function addMinutes(date: string, minutes: number) {
    minutesByDate.set(date, (minutesByDate.get(date) ?? 0) + minutes)
  }
  let tracked = 0
  let achieved = 0
  let excludedSummaries = 0
  const trackedHabits: ReviewStats['habits'] = habits.filter(habit => !habitIsPaused(habit, projects)).map(habit => {
    const records = new Map(logs.filter(log => log.habitId === habit.id).map(log => [log.date, log]))
    const historic = new Map(summaries.filter(row => row.habitId === habit.id).map(row => [row.week, row.value]))
    const values = windows.map(window => {
      const stats = summarizeHabitWeek(habit, window.dates, records)
      const imported = window.week === currentWeek ? undefined : historic.get(window.week)
      if (imported !== undefined && !window.full) excludedSummaries++
      const summary = window.full ? imported : undefined
      const observed = window.dates.some(date => records.has(date))
      const value = summary ?? (observed || (kind === 'week' && window.week === currentWeek) ? stats.current : null)
      const target = summary !== undefined && habit.type === 'daily' ? 7 : stats.goal
      if (habit.type === 'qty' && value !== null) {
        if (summary !== undefined) addMinutes(window.week, summary)
        else for (const date of window.dates) addMinutes(date, records.get(date)?.value ?? 0)
      }
      if (value !== null) {
        tracked++
        if (target > 0 && value >= target) achieved++
      }
      return { value, target, summary: summary !== undefined, unit: stats.unit }
    })
    const recorded = values.filter(entry => entry.value !== null)
    const k = recorded.length ? recorded.reduce((total, entry) => total + (entry.value ?? 0), 0) : null
    const t = (recorded.length ? recorded : values).reduce((total, entry) => total + entry.target, 0)
    return { n: habit.n, k, t, u: values[0].unit, ok: k !== null && t > 0 && k >= t,
      src: recorded.some(entry => entry.summary) ? 'hist' : recorded.length ? 'live' : 'none' }
  })

  function metrics(window: { start: string; end: string }) {
    const planned = tasks.filter(task => task.date && inPeriod(task.date, window))
    const done = planned.filter(isCompleted)
    const focus = sessions.filter(session => inPeriod(session.d, window))
    return {
      planned: planned.length, done: done.length, est: done.reduce((sum, task) => sum + (task.min ?? 0), 0),
      focus: focus.reduce((sum, session) => sum + session.min, 0), sessions: focus.length,
      habMin: [...minutesByDate].reduce((sum, [date, minutes]) => sum + (inPeriod(date, window) ? minutes : 0), 0),
    }
  }
  const count = (condition: (event: ProjectChange) => boolean) => events.filter(condition).length
  return {
    wk, range: reviewRange(start, end), ...metrics(period), achieved, tracked,
    ev: {
      pause: count(event => event.to === 'dormant'),
      restart: count(event => event.from === 'dormant' && event.to === 'active'),
      complete: count(event => event.to === 'completed'),
      start: count(event => (event.from === 'draft' || event.from === 'blocked') && event.to === 'active'),
    },
    theme: theme?.value ?? '', habits: trackedHabits,
    ...(kind === 'week' ? {} : {
      series: reviewBuckets(period).map(window => ({ ...window, ...metrics(window) })),
      milestones: { total: milestones.length, done: milestones.filter(item => item.done).length },
      excludedSummaries,
    }),
  }
}

export function readPeriodReview(period: ReviewPeriod, currentWeek: string, database = db) {
  return database.transaction('r', [...sources, 'drafts'], async () => {
    const stats = await calculate(database, period, currentWeek)
    const draft = await database.table<Draft>('drafts').get(reviewKey(period))
    return { period, stats, draft: draft?.value ?? {} }
  })
}

export function readReview(week: string, currentWeek: string, database = db) {
  return readPeriodReview(weeklyPeriod(week), currentWeek, database)
}

export function saveReviewDraft(key: string, field: keyof ReviewAnswers, value: string, database = db) {
  const drafts = database.table<Draft, string>('drafts')
  return database.transaction('rw', drafts, async () => {
    const existing = await drafts.get(key)
    await drafts.put({ id: key, value: { ...existing?.value, [field]: value } })
  })
}

export function savePeriodReview(period: ReviewPeriod, answers: ReviewAnswers, database = db, now = new Date()) {
  const savedAt = now.toISOString()
  const currentWeek = reviewPeriod(dayKey(now), 'week').start
  return database.transaction('rw', [...sources, 'reviews', 'drafts'], async () => {
    const stats = await calculate(database, period, currentWeek)
    const snapshot: WeeklyReview = { id: crypto.randomUUID(), wk: stats.wk,
      ...(period.kind === 'week' ? {} : { period }), range: reviewRange(period.start, period.end), savedAt,
      answers: { ...answers }, stats }
    await database.table<WeeklyReview>('reviews').add(snapshot)
    await database.table<Draft>('drafts').delete(reviewKey(period))
    return snapshot
  })
}

export function saveWeeklyReview(week: string, answers: ReviewAnswers, database = db, now = new Date()) {
  return savePeriodReview(weeklyPeriod(week), answers, database, now)
}

export async function reviewHistory() {
  const snapshots = await db.table<WeeklyReview>('reviews').toArray()
  return snapshots.sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt))
}
