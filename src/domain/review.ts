import { addDays, periodBounds } from '../lib/calendar'
import type { Period, ReviewBucket, ReviewSnapshot, State } from './model'
import { habitProgress } from './selectors'

type Event = State['events'][number]
const emptyBucket = (start: string, end: string): ReviewBucket => ({
  start, end, completed: 0, minimum: 0, extra: 0, minutes: null,
  projectChanges: 0, restarted: 0, milestones: 0,
})

function reviewBuckets(period: Period, start: string, end: string, weekStart: number) {
  const buckets: ReviewBucket[] = []
  for (let cursor = start; cursor <= end;) {
    const boundary = period === 'week' ? cursor : periodBounds(cursor, period === 'month' ? 'week' : 'month', weekStart).end
    const stop = boundary < end ? boundary : end
    buckets.push(emptyBucket(cursor, stop))
    if (stop === end) break
    cursor = addDays(stop, 1)
  }
  return buckets
}

export function reviewSnapshot(state: State, period: Period, start: string, end: string, today: string): ReviewSnapshot {
  const asOf = today < end ? today : end
  const buckets = reviewBuckets(period, start, end, state.settings.weekStart)
  const findBucket = (date: string) => date <= asOf && buckets.find(bucket => date >= bucket.start && date <= bucket.end)
  const completedTasks = new Set<string>()
  const timed = new Set<string>()
  const reverted = new Set(state.events.flatMap(e =>
    (e.type === 'completion-undone' || (e.type === 'project-status' && e.entity === 'project')) &&
    typeof e.payload.eventId === 'string' ? [e.payload.eventId] : []))
  const complete = (date: string, taskId: string, minimum: boolean, extra: boolean) => {
    const bucket = findBucket(date)
    if (!bucket) return
    bucket.completed++
    if (minimum) bucket.minimum++
    if (extra) bucket.extra++
    completedTasks.add(taskId)
  }
  for (const item of state.items) {
    if (item.status === 'completed' && (!item.eventId || !reverted.has(item.eventId))) {
      complete(item.localDate, item.taskId, item.variant === 'minimum', false)
    }
  }
  const milestoneEvents: Event[] = []
  for (const event of state.events) {
    if (reverted.has(event.id)) continue
    if (event.entity === 'task' && event.type === 'extra-completed') {
      complete(event.localDate, event.entityId, event.payload.version === 'minimum', true)
    }
    if (event.entity !== 'project') continue
    const bucket = findBucket(event.localDate)
    if (!bucket) continue
    if (event.type === 'project-resumed') {
      bucket.restarted++
      bucket.projectChanges++
    } else if (event.type === 'project-status' && typeof event.payload.from === 'string' &&
      typeof event.payload.eventId !== 'string' && event.payload.from !== event.payload.to) {
      bucket.projectChanges++
    } else if (event.type === 'milestone-completed') {
      milestoneEvents.push(event)
    }
  }
  const reached = new Set<string>()
  for (const event of milestoneEvents.sort((a, b) => a.localDate.localeCompare(b.localDate) || a.createdAt.localeCompare(b.createdAt))) {
    const key = event.entityId + '/' + (typeof event.payload.milestoneId === 'string' ? event.payload.milestoneId : event.id)
    const bucket = findBucket(event.localDate)
    if (!bucket || reached.has(key)) continue
    reached.add(key)
    bucket.milestones++
  }
  let timeLogCount = 0
  for (const log of state.timeLogs) {
    const bucket = findBucket(log.localDate)
    if (!bucket || log.actualMinutes <= 0) continue
    bucket.minutes = (bucket.minutes ?? 0) + log.actualMinutes
    timeLogCount++
    if (log.taskId && completedTasks.has(log.taskId)) timed.add(log.taskId)
  }
  const habitLogs = new Map<string, State['habitLogs']>()
  for (const log of state.habitLogs) {
    if (log.localDate < start || log.localDate > asOf) continue
    const records = habitLogs.get(log.habitId)
    if (records) records.push(log)
    else habitLogs.set(log.habitId, [log])
  }
  const habits = state.habits.map(habit => ({
    title: habit.title,
    ...habitProgress({ settings: state.settings, habitLogs: habitLogs.get(habit.id) ?? [] }, habit, start, asOf),
  })).filter(h => h.target > 0).map(h => ({ ...h, rate: Math.min(100, Math.round(100 * h.achieved / h.target)) }))
  return {
    completed: buckets.reduce((sum, b) => sum + b.completed, 0),
    minimum: buckets.reduce((sum, b) => sum + b.minimum, 0),
    minutes: buckets.reduce((sum, b) => sum + (b.minutes ?? 0), 0),
    restarted: buckets.reduce((sum, b) => sum + b.restarted, 0),
    projectChanges: buckets.reduce((sum, b) => sum + b.projectChanges, 0),
    milestones: buckets.reduce((sum, b) => sum + b.milestones, 0),
    dailyNotes: state.dailyReflections.filter(note => note.localDate >= start && note.localDate <= asOf)
      .map(({ localDate, text }) => ({ localDate, text })).sort((a, b) => a.localDate.localeCompare(b.localDate)),
    timed: timed.size, habits, trends: { asOf, completedTasks: completedTasks.size, timeLogCount, buckets },
  }
}

