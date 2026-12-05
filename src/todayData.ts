import { saveWithUndo } from './editUndo'
import type { Habit, HabitLog } from './habitLogs'
import type { FocusSession } from './focusTimer'
import { db, isCompleted, progress, type Task } from './tasks'

export type Energy = 'low' | 'mid' | 'high'
export interface Preferences {
  id: 'preferences'
  theme: 'light' | 'dark'
  calm: boolean
  energy?: Energy
  focusMin?: number
  breakMin?: number
}

import { projectActivity, type Project } from './projects'
export type { Project } from './projects'

export function readPreferences() {
  return db.table<Preferences, string>('settings').get('preferences')
}

export function savePreference(patch: Partial<Omit<Preferences, 'id'>>, database = db) {
  const preferences = database.table<Preferences, string>('settings')
  return database.transaction('rw', preferences, async () => {
    const saved = await preferences.get('preferences')
    await preferences.put({ theme: 'dark', calm: false, ...saved, ...patch, id: 'preferences' })
  })
}

export function savePreferenceWithUndo(patch: Partial<Omit<Preferences, 'id'>>) {
  const database = db
  return saveWithUndo(database, ['settings'], [{ table: 'settings', id: 'preferences' }], () => savePreference(patch, database))
}

export function todayActions(tasks: Task[], projects: Project[], energy: Energy) {
  const dormant = new Set(projects.filter(project => project.st === 'dormant').map(project => project.id))
  const visible = tasks.filter(task => !task.projectId || !dormant.has(task.projectId))
  const pending = visible.filter(task => !isCompleted(task))
  if (energy !== 'mid') {
    const direction = energy === 'low' ? 1 : -1
    pending.sort((a, b) => direction * ((a.min ?? 20) - (b.min ?? 20)))
  }
  const done = visible.filter(isCompleted)
  return { tasks: [...pending, ...done], done: done.length, percent: progress(visible) }
}

export function weekDates(day: string, offset = 0) {
  const date = new Date(day)
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7 + offset * 7)
  return Array.from({ length: 7 }, () => {
    const key = date.toISOString().slice(0, 10)
    date.setUTCDate(date.getUTCDate() + 1)
    return key
  })
}

export async function readToday(day: string) {
  const dates = weekDates(day)
  const database = db
  return database.transaction('r', ['tasks', 'projects', 'habits', 'habitLogs', 'sessions'], async () => {
    const [tasks, projects, habits, logs, sessions] = await Promise.all([
      database.tasks.toArray(),
      database.table<Project>('projects').toArray(),
      database.table<Habit>('habits').toArray(),
      database.table<HabitLog>('habitLogs').toArray(),
      database.table<FocusSession>('sessions').toArray(),
    ])
    habits.sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity))
    return { tasks: tasks.filter(task => task.date === day), projects: projectActivity(projects, tasks, habits, logs), habits,
      logs: logs.filter(log => log.date >= dates[0] && log.date <= dates[6]), dates, sessions: sessions.filter(session => session.d === day) }
  })
}
