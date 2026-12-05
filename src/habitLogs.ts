import type { LifeDatabase } from './tasks'

export interface Habit {
  id: string
  n: string
  order?: number
  type: 'week' | 'daily' | 'qty'
  g?: string
  target?: number
  step?: number
  role?: string
  roleId?: string | null
  min?: string
  projectId: string | null
}

export interface HabitLog {
  id: string
  habitId: string
  date: string
  kind: 'minutes' | 'status'
  value: number
  taskIds?: string[]
}

export const habitWriteTables = ['habits', 'habitLogs', 'projects']

export function habitIsPaused(habit: Habit, projects: { id: string; st: string }[]) {
  return projects.some(project => project.id === habit.projectId && project.st === 'dormant')
}

export function canCheckHabit(habit: Habit, projects: { id: string; st: string }[]) {
  return habit.type !== 'qty' && !habitIsPaused(habit, projects)
}

export function habitValue(log?: HabitLog) {
  return log?.taskIds?.length ? 1 : log?.value ?? 0
}

async function findLog(database: LifeDatabase, habitId: string, date: string) {
  return database.table<HabitLog>('habitLogs').where('[habitId+date]').equals([habitId, date]).first()
}

async function accessLog(database: LifeDatabase, habitId: string, date: string, kind: HabitLog['kind'] = 'status') {
  const habit = await database.table<Habit>('habits').get(habitId)
  if (!habit) return
  const project = habit.projectId ? await database.table<{ id: string; st: string }>('projects').get(habit.projectId) : undefined
  if (habitIsPaused(habit, project ? [project] : []) || (habit.type === 'qty') !== (kind === 'minutes')) return
  return (await findLog(database, habitId, date)) ?? {
    id: habitId + '/' + date, habitId, date, kind, value: 0,
  }
}

async function writeLog(database: LifeDatabase, log: HabitLog) {
  const logs = database.table<HabitLog>('habitLogs')
  if (log.value === 0 && !log.taskIds?.length) await logs.delete(log.id)
  else await logs.put(log)
}

export function setManualCheck(database: LifeDatabase, habitId: string, date: string, checked: boolean) {
  return database.transaction('rw', habitWriteTables, async () => {
    const log = await accessLog(database, habitId, date)
    if (!log) return
    if (checked) log.value = 1
    else if (log.value === 1) log.value = 0
    await writeLog(database, log)
  })
}

export function setHabitStatus(database: LifeDatabase, habitId: string, date: string, value: 0 | 1 | 2 | 3) {
  return database.transaction('rw', habitWriteTables, async () => {
    const log = await accessLog(database, habitId, date)
    if (log) await writeLog(database, { ...log, value })
  })
}

export function adjustHabitMinutes(database: LifeDatabase, habitId: string, date: string, delta: number) {
  if (!Number.isSafeInteger(delta)) throw Error('请输入整数分钟')
  return database.transaction('rw', habitWriteTables, async () => {
    const log = await accessLog(database, habitId, date, 'minutes')
    if (!log) return
    const value = Math.max(0, log.value + delta)
    if (!Number.isSafeInteger(value)) throw Error('分钟数超出范围')
    await writeLog(database, { ...log, value })
  })
}

// Called inside the task completion transaction.
export async function applyTaskCheck(database: LifeDatabase, taskId: string, habitId: string | null, date: string, completed: boolean) {
  if (completed) {
    if (!habitId) return
    const log = await accessLog(database, habitId, date)
    if (!log || log.taskIds?.includes(taskId)) return
    log.taskIds = [...(log.taskIds ?? []), taskId]
    await writeLog(database, log)
  } else {
    const affected = await database.table<HabitLog>('habitLogs').where('taskIds').equals(taskId).toArray()
    for (const log of affected) {
      log.taskIds = log.taskIds?.filter(id => id !== taskId)
      if (!log.taskIds?.length) delete log.taskIds
      await writeLog(database, log)
    }
  }
}
