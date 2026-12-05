import { habitWriteTables } from './habitLogs'
import type { Project } from './todayData'
import { dayKey, setCompleted, type LifeDatabase } from './tasks'

export const focusDurations = [15, 25, 30, 45, 60] as const
export const breakDurations = [0, 5, 10, 15] as const
export const minute = 60_000

export interface FocusTimer {
  id: 'current'
  sessionId: string
  revision: number
  phase: 'focus' | 'break'
  duration: number
  remaining: number
  deadline: number | null
  breakDuration: number
  simulated?: boolean
  taskId: string | null
  taskTitle: string | null
}

export interface FocusSession {
  id: string
  at: string
  d: string
  min: number
  projectId: string | null
  taskId: string | null
}

type TimerCommand =
  | { type: 'start'; focusMin: number; breakMin: number; taskId: string | null }
  | { type: 'tick' }
  | { type: 'pause' | 'resume' | 'finish' | 'reset'; timer: FocusTimer }
  | { type: 'demo-skip'; timer: FocusTimer | null; breakMin: number }

export function remainingTime(timer: FocusTimer, now: number) {
  return timer.deadline === null ? timer.remaining : Math.max(0, Math.min(timer.remaining, timer.deadline - now))
}

export function timerTable(database: LifeDatabase) {
  return database.table<FocusTimer, 'current'>('focusTimer')
}

export function changeTimer(database: LifeDatabase, command: TimerCommand, now = Date.now()) {
  const timer = timerTable(database)
  const sessions = database.table<FocusSession>('sessions')
  const projects = database.table<Project, string>('projects')
  return database.transaction('rw', [timer, sessions, database.tasks, projects], async () => {
    const current = await timer.get('current')
    if (command.type === 'demo-skip') {
      if (!database.isDemo || current?.sessionId !== command.timer?.sessionId ||
        current?.revision !== command.timer?.revision || current?.simulated) return
      const base: FocusTimer = current ?? { id: 'current', sessionId: crypto.randomUUID(), revision: 0,
        phase: 'focus', duration: 4000, remaining: 4000, deadline: null,
        breakDuration: command.breakMin * minute, taskId: null, taskTitle: null }
      await timer.put({ ...base, revision: base.revision + 1, simulated: true, remaining: 4000, deadline: now + 4000 })
      return
    }
    if (current && current.deadline !== null && now >= current.deadline) {
      if (current.phase === 'focus') {
        if (!current.simulated) await recordFocus(current, current.deadline, current.duration / minute)
        const breakEnd = current.deadline + current.breakDuration
        if (breakEnd > now) {
          await timer.put({ ...current, revision: current.revision + 1, phase: 'break', simulated: false,
            duration: current.breakDuration, remaining: current.breakDuration, deadline: breakEnd })
          return
        }
      }
      await timer.delete('current')
      return
    }

    if (command.type === 'start') {
      if (current) return
      const task = command.taskId ? await database.tasks.get(command.taskId) : undefined
      const duration = command.focusMin * minute
      await timer.add({ id: 'current', sessionId: crypto.randomUUID(), revision: 0, phase: 'focus',
        duration, remaining: duration, deadline: now + duration, breakDuration: command.breakMin * minute,
        taskId: task?.id ?? null, taskTitle: task?.title ?? null })
      return
    }
    if (command.type === 'tick' || !current || command.timer.sessionId !== current.sessionId ||
        command.timer.revision !== current.revision) return

    const remaining = remainingTime(current, now)
    if (command.type === 'finish') {
      const minutes = Math.floor((current.duration - remaining) / minute)
      if (current.phase !== 'focus' || current.simulated || minutes < 1) return
      await recordFocus(current, now, minutes)
      await timer.delete('current')
    } else if (command.type === 'reset') {
      await timer.delete('current')
    } else if (command.type === 'pause' && current.deadline !== null) {
      await timer.put({ ...current, revision: current.revision + 1, remaining, deadline: null })
    } else if (command.type === 'resume' && current.deadline === null) {
      await timer.put({ ...current, revision: current.revision + 1, deadline: now + remaining })
    }

    async function recordFocus(focus: FocusTimer, endedAt: number, minutes: number) {
      const task = focus.taskId ? await database.tasks.get(focus.taskId) : undefined
      const project = task?.projectId ? await projects.get(task.projectId) : undefined
      const date = new Date(endedAt)
      const at = date.toISOString()
      await sessions.add({ id: 'focus:' + focus.sessionId, at, d: dayKey(date),
        min: minutes, taskId: task?.id ?? null, projectId: project?.id ?? null })
      if (project && (!project.lastActivityAt || endedAt > Date.parse(project.lastActivityAt))) {
        await projects.update(project.id, { lastActivityAt: at })
      }
    }
  })
}

export function setFocusTaskCompleted(database: LifeDatabase, sessionId: string, completed: boolean) {
  const sessions = database.table<FocusSession>('sessions')
  return database.transaction('rw', [sessions, database.tasks, ...habitWriteTables], async () => {
    const session = await sessions.get(sessionId)
    return session?.taskId ? setCompleted(database, session.taskId, completed, session.id) : false
  })
}