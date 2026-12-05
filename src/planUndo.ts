import type { HabitLog } from './habitLogs'
import type { Goal } from './plan'
import type { FocusSession } from './focusTimer'
import { isCompleted, type LifeDatabase } from './tasks'

export type PlanUndo = { title: string; restore: () => Promise<unknown> }

export function removePlannedTask(database: LifeDatabase, id: string, pendingOnly = false) {
  const logs = database.table<HabitLog>('habitLogs')
  const sessions = database.table<FocusSession>('sessions')
  const tables = [database.tasks, logs, sessions, database.table('focusTimer')]
  return database.transaction('rw', tables, async (): Promise<PlanUndo> => {
    const task = await database.tasks.get(id)
    if (!task) throw Error('任务已不存在')
    if (pendingOnly && isCompleted(task)) throw Error('任务已完成')
    if ((await database.table('focusTimer').get('current'))?.taskId === id) throw Error('请先结束这项任务的专注计时')
    const checked = await logs.where('taskIds').equals(id).toArray()
    const focused = await sessions.where('taskId').equals(id).toArray()
    const detached = checked.map(row => {
      const taskIds = row.taskIds?.filter(taskId => taskId !== id)
      return { ...row, taskIds, value: taskIds?.length ? row.value : 1 }
    })
    await logs.bulkPut(detached)
    await sessions.where('taskId').equals(id).modify({ taskId: null })
    await database.tasks.delete(id)
    return { title: task.title, restore: () => database.transaction('rw', tables, async () => {
      await database.tasks.add(task)
      for (const [index, row] of detached.entries()) {
        const current = await logs.get(row.id)
        if (current?.value === row.value && JSON.stringify(current.taskIds ?? []) === JSON.stringify(row.taskIds ?? [])) {
          await logs.put(checked[index])
        }
      }
      for (const session of focused) {
        if ((await sessions.get(session.id))?.taskId === null) await sessions.update(session.id, { taskId: id })
      }
    }) }
  })
}

export function removeGoal(database: LifeDatabase, id: string) {
  const goals = database.table<Goal>('goals')
  return database.transaction('rw', goals, async (): Promise<PlanUndo> => {
    const goal = await goals.get(id)
    if (!goal) throw Error('目标已不存在')
    const children = await goals.where('parentId').equals(id).primaryKeys()
    await goals.where('parentId').equals(id).modify({ parentId: null })
    await goals.delete(id)
    return { title: goal.t, restore: () => database.transaction('rw', goals, async () => {
      const parent = goal.parentId ? await goals.get(goal.parentId) : undefined
      await goals.add({ ...goal, parentId: parent?.id ?? null })
      for (const childId of children) {
        if ((await goals.get(childId))?.parentId === null) await goals.update(childId, { parentId: id })
      }
    }) }
  })
}
