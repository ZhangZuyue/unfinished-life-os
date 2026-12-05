import Dexie, { type Table } from 'dexie'

export interface Task {
  id: string
  title: string
  min?: number
  mini?: string
  c?: string
  date: string | null
  projectId: string | null
  habitId: string | null
  done?: boolean
  completedAt: string | null
  completedByFocusSessionId?: string
}

export class LifeDatabase extends Dexie {
  tasks!: Table<Task, string>

  constructor(name = 'unfinished-life-os-engineering') {
    super(name)
    this.version(1).stores({ tasks: 'id, date, projectId, habitId' })
    this.version(2).stores({
      projects: 'id', habits: 'id, projectId', habitLogs: 'id, habitId, date',
      habitWeeks: 'id, habitId, week', sessions: 'id, taskId, projectId',
      projectEvents: 'id, projectId', reviews: 'id, wk', goals: 'id, parentId',
      milestones: 'id, mk', settings: 'id', weekThemes: 'id', monthThemes: 'id',
      drafts: 'id', recovery: 'id',
    })
    this.version(3).stores({ focusTimer: 'id' })
  }
}

export const db = new LifeDatabase()

export function dayKey(now: Date, timeZone = 'Asia/Tokyo') {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now)
}

export async function addTask(database: LifeDatabase, title: string, now = new Date()) {
  const trimmed = title.trim()
  if (!trimmed) throw new Error('请输入行动名称')
  return database.tasks.add({
    id: crypto.randomUUID(), title: trimmed, date: dayKey(now),
    projectId: null, habitId: null, completedAt: null,
  })
}

export async function setCompleted(database: LifeDatabase, id: string, completed: boolean, focusSessionId?: string) {
  let changed = false
  await database.tasks.where('id').equals(id).modify(task => {
    if (isCompleted(task) === completed) return false
    if (!completed && focusSessionId && task.completedByFocusSessionId !== focusSessionId) return false

    task.done = completed
    task.completedAt = completed ? new Date().toISOString() : null
    if (completed && focusSessionId) task.completedByFocusSessionId = focusSessionId
    else delete task.completedByFocusSessionId
    changed = true
  })
  return changed
}

export function progress(tasks: Task[]) {
  return tasks.length ? Math.round(100 * tasks.filter(isCompleted).length / tasks.length) : null
}

export function isCompleted(task: Task) {
  return task.done ?? Boolean(task.completedAt)
}
