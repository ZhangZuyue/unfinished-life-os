import { addDays, periodBounds, weekday } from '../lib/calendar'
import type { Energy, Focus, Goal, Habit, Project, Routine, State } from './model'

export function daily(state: State, date: string) {
  const tasks = new Map(state.tasks.map(t => [t.id, t]))
  return state.items.filter(item => item.localDate === date && item.status !== 'removed')
    .flatMap(item => {
      const task = tasks.get(item.taskId)
      return task && (!task.archivedAt || item.status === 'completed') ? [{ item, task }] : []
    })
}
export function todayActions(state: State, date: string, energy: Energy, all = false) {
  const inactive = new Set(state.projects.filter(p => p.status === 'dormant' || p.status === 'archived').map(p => p.id))
  const duration = (row: ReturnType<typeof daily>[number]) => energy === 'low' && row.task.minimumAction
    ? row.task.minimumEstimateMinutes : row.task.estimateMinutes
  return daily(state, date).filter(({ item, task }) => all || item.status === 'completed' || !task.projectId || !inactive.has(task.projectId))
    .sort((a, b) => {
      const done = Number(a.item.status === 'completed') - Number(b.item.status === 'completed')
      return done || Number(b.item.pinned) - Number(a.item.pinned) || (a.item.manualOrder ?? Infinity) - (b.item.manualOrder ?? Infinity) || b.task.priority - a.task.priority
        || (a.task.dueDate ?? '9999').localeCompare(b.task.dueDate ?? '9999')
        || (energy === 'low' ? (duration(a) ?? Infinity) - (duration(b) ?? Infinity)
          : energy === 'high' ? (duration(b) ?? -1) - (duration(a) ?? -1) : 0)
        || (a.task.scheduledStart ?? '99').localeCompare(b.task.scheduledStart ?? '99')
        || a.item.order - b.item.order || a.item.id.localeCompare(b.item.id)
    })
}
export function progress(state: State, date: string) {
  const rows = daily(state, date)
  const done = rows.filter(({ item }) => item.status === 'completed').length
  const logs = state.timeLogs.filter(log => log.localDate === date)
  return { done, total: rows.length, percent: rows.length ? Math.round(100 * done / rows.length) : null,
    minutes: logs.reduce((sum, log) => sum + log.actualMinutes, 0), hasTime: logs.length > 0,
    extra: state.events.filter(e => e.type === 'extra-completed' && e.localDate === date &&
      !state.events.some(reversal => reversal.type === 'completion-undone' && reversal.payload.eventId === e.id)).length }
}
export const session = (state: State) => state.focus.find(f => f.status === 'running' || f.status === 'paused')
export const accumulated = (focus: Focus) => focus.segments.reduce((sum, seg) => sum + seg.end - seg.start, 0)
export function remaining(focus: Focus, now: number) {
  return focus.status === 'running' ? Math.max(0, (focus.deadlineAt ?? now) - now) : Math.max(0, focus.plannedSeconds * 1000 - accumulated(focus))
}
export function habitDay(state: State, habit: Habit, date: string) {
  const logs = state.habitLogs.filter(log => log.habitId === habit.id && log.localDate === date)
  return habitStatus(habit, date, logs)
}
function habitStatus(habit: Habit, date: string, logs: State['habitLogs']) {
  const value = logs.filter(log => log.status === 'done').reduce((sum, log) => sum + log.value, 0)
  if (value) return { status: 'done', value } as const
  if (date < habit.startDate || (habit.endDate && date > habit.endDate) || (habit.pausedAt && date >= habit.pausedAt) ||
      habit.pastPauses?.some(pause => date >= pause.start && date <= pause.end)) {
    return { status: 'na', value: 0 } as const
  }
  const rest = logs.some(log => log.status === 'rest') || (habit.frequency === 'weekdays' && !habit.weekdays.includes(weekday(date)))
  return { status: rest ? 'rest' : 'missing', value } as const
}
export function habitProgress(state: Pick<State, 'habitLogs' | 'settings'>, habit: Habit, start: string, end: string, today = end) {
  const logs = new Map<string, State['habitLogs']>()
  for (const log of state.habitLogs) {
    if (log.habitId !== habit.id || log.localDate < start || log.localDate > end) continue
    const list = logs.get(log.localDate)
    if (list) list.push(log)
    else logs.set(log.localDate, [log])
  }
  const currentEnd = today < end ? today : end
  let achieved = 0, scheduled = 0
  const days = new Set<string>()
  for (let date = start; date <= end; date = addDays(date, 1)) {
    const day = habitStatus(habit, date, logs.get(date) ?? [])
    if (day.status === 'na') continue
    if (day.status !== 'rest') days.add(date)
    if (date <= currentEnd) achieved += day.value
  }
  if (habit.frequency === 'daily' || habit.frequency === 'weekdays') scheduled = days.size
  else if (habit.frequency === 'total') scheduled = days.size ? 1 : 0
  else {
    const period = habit.frequency === 'weekly' ? 'week' : 'month'
    scheduled = new Set([...days].map(date => periodBounds(date, period, state.settings.weekStart).start)).size
  }
  return { achieved, target: scheduled * habit.target, unit: habit.unit === 'minutes' ? '分钟' : habit.unit === 'quantity' ? '个' : '次' }
}
export function projectProgress(state: State, project: Project) {
  if (project.progressMode === 'manual') return Math.min(project.progress, 100)
  if (project.progressMode === 'metric') return project.target ? Math.min(100, Math.round(project.progress / project.target * 100)) : null
  if (project.progressMode === 'milestones') return project.milestones.length ? Math.round(project.milestones.filter(m => m.done).length / project.milestones.length * 100) : null
  const tasks = state.tasks.filter(t => t.projectId === project.id && !t.archivedAt)
  return tasks.length ? Math.round(tasks.filter(t => t.status === 'done').length / tasks.length * 100) : null
}
export function dueRoutines(state: State, date: string): Routine[] {
  const made = new Set(state.tasks.filter(t => t.routineDate === date).map(t => t.routineId))
  return state.routines.filter(r => !r.paused && date >= r.startDate && (!r.endDate || date <= r.endDate) &&
    r.weekdays.includes(weekday(date)) && !made.has(r.id) &&
    (!r.projectId || state.projects.some(p => p.id === r.projectId && p.status === 'active')))
}
export function goalProgress(state: State, goal: Goal) {
  if (goal.metric === 'manual') return Math.min(100, goal.current)
  if (goal.metric === 'quantity') return goal.target ? Math.min(100, 100 * goal.current / goal.target) : null
  const tasks = state.tasks.filter(t => !t.archivedAt && (t.goalId === goal.id || t.extraGoalIds.includes(goal.id)))
  return tasks.length ? 100 * tasks.filter(t => t.status === 'done').length / tasks.length : null
}
