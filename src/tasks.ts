import { applyTaskCheck, habitWriteTables, type Habit } from './habitLogs'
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
  auto?: unknown
}

export class LifeDatabase extends Dexie {
  tasks!: Table<Task, string>

  constructor(name = 'unfinished-life-os-engineering', options?: ConstructorParameters<typeof Dexie>[1], readonly isDemo = false) {
    super(name, options)
    this.version(1).stores({ tasks: 'id, date, projectId, habitId' })
    this.version(2).stores({
      projects: 'id', habits: 'id, projectId', habitLogs: 'id, habitId, date',
      habitWeeks: 'id, habitId, week', sessions: 'id, taskId, projectId',
      projectEvents: 'id, projectId', reviews: 'id, wk', goals: 'id, parentId',
      milestones: 'id, mk', settings: 'id', weekThemes: 'id', monthThemes: 'id',
      drafts: 'id', recovery: 'id',
    })
    this.version(3).stores({ focusTimer: 'id' })
    this.version(4).stores({ habitLogs: 'id, habitId, date, [habitId+date], *taskIds' })
    this.version(5).stores({ roles: 'id', values: 'id', dreams: 'id', vision: 'id, roleId', resources: 'id' })
  }
}

export const userDatabase = new LifeDatabase()
export let db = userDatabase

export function selectDatabase(database: LifeDatabase) {
  db = database
}

export function dayKey(now: Date, timeZone = 'Asia/Tokyo') {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now)
}

export async function addTask(database: LifeDatabase, title: string, now = new Date(), habitId: string | null = null, projectId: string | null = null) {
  const trimmed = title.trim()
  if (!trimmed) throw new Error('请输入行动名称')
  return database.transaction('rw', [database.tasks, database.table('habits'), database.table('projects')], async () => {
    if (habitId) {
      const habit = await database.table<Habit>('habits').get(habitId)
      if (!habit || habit.type === 'qty') throw Error('无法关联该习惯')
    }
    if (projectId) {
      const project = await database.table('projects').get(projectId)
      if (!project || project.st === 'dormant' || project.st === 'completed') throw Error('无法关联该项目')
    }
    return database.tasks.add({
      id: crypto.randomUUID(), title: trimmed, date: dayKey(now),
      projectId, habitId, completedAt: null,
    })
  })
}

export function setCompleted(database: LifeDatabase, id: string, completed: boolean, focusSessionId?: string, now = new Date()) {
  return database.transaction('rw', [database.tasks, ...habitWriteTables], async () => {
    const task = await database.tasks.get(id)
    if (!task || isCompleted(task) === completed) return false
    if (!completed && focusSessionId && task.completedByFocusSessionId !== focusSessionId) return false

    task.done = completed
    task.completedAt = completed ? now.toISOString() : null
    if (completed && focusSessionId) task.completedByFocusSessionId = focusSessionId
    else delete task.completedByFocusSessionId
    delete task.auto
    await database.tasks.put(task)
    await applyTaskCheck(database, id, task.habitId, dayKey(now), completed)
    return true
  })
}
export function progress(tasks: Task[]) {
  return tasks.length ? Math.round(100 * tasks.filter(isCompleted).length / tasks.length) : null
}

export function isCompleted(task: Task) {
  return task.done ?? Boolean(task.completedAt)
}
