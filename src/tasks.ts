import Dexie, { type Table } from 'dexie'

export interface Task {
  id: string
  title: string
  date: string
  projectId: string | null
  habitId: string | null
  completedAt: string | null
}

export class LifeDatabase extends Dexie {
  tasks!: Table<Task, string>

  constructor(name = 'unfinished-life-os-engineering') {
    super(name)
    this.version(1).stores({ tasks: 'id, date, projectId, habitId' })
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

export function setCompleted(database: LifeDatabase, id: string, completed: boolean) {
  return database.tasks.where('id').equals(id).modify(task => {
    task.completedAt = completed ? task.completedAt ?? new Date().toISOString() : null
  })
}

export function progress(tasks: Task[]) {
  return tasks.length ? Math.round(100 * tasks.filter(task => task.completedAt).length / tasks.length) : null
}
