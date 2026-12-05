import { preserveRecovery } from './importStorage'
import type { HabitLog } from './habitLogs'
import type { LifeDatabase } from './tasks'
import type { PlanUndo } from './planUndo'

const projectLinks = ['tasks', 'habits', 'sessions', 'projectEvents', 'dreams', 'resources']
type LinkRow = { id: string; projectId?: string | null; habitId?: string | null; auto?: { habitId?: string | null } | null }

export function removeProject(database: LifeDatabase, id: string) {
  const projects = database.table('projects')
  const scope = database.tables
  return database.transaction('rw', scope, async (): Promise<PlanUndo> => {
    const project = await projects.get(id)
    if (!project) throw Error('项目已不存在')
    await preserveRecovery(database)
    const links = await Promise.all(projectLinks.map(async name => {
      const table = database.table<LinkRow>(name)
      const query = table.filter(row => row.projectId === id)
      const keys = await query.primaryKeys()
      await query.modify({ projectId: null })
      return { table, keys }
    }))
    await projects.delete(id)
    return { title: project.n, restore: () => database.transaction('rw', scope, async () => {
      if (await projects.filter(row => row.n === project.n).first()) throw Error('项目名称已被使用')
      await projects.add(project)
      for (const { table, keys } of links) {
        await table.filter(row => keys.includes(row.id) && row.projectId === null).modify({ projectId: id })
      }
    }) }
  })
}

export function removeHabit(database: LifeDatabase, id: string) {
  const habits = database.table('habits')
  const tasks = database.table<LinkRow>('tasks')
  const records = ['habitLogs', 'habitWeeks'].map(name => database.table(name))
  const scope = database.tables
  return database.transaction('rw', scope, async (): Promise<PlanUndo> => {
    const habit = await habits.get(id)
    if (!habit) throw Error('习惯已不存在')
    await preserveRecovery(database)
    const links = await tasks.filter(row => row.habitId === id || row.auto?.habitId === id).toArray()
    for (const row of links) await tasks.update(row.id, {
      habitId: row.habitId === id ? null : row.habitId,
      auto: row.auto?.habitId === id ? null : row.auto,
    })
    const history = await Promise.all(records.map(async table => {
      const query = table.where('habitId').equals(id)
      const rows = await query.toArray()
      await query.delete()
      return { table, rows }
    }))
    await habits.delete(id)
    return { title: habit.n, restore: () => database.transaction('rw', scope, async () => {
      await habits.add(habit)
      const availableTasks = new Set(await tasks.toCollection().primaryKeys())
      for (const { table, rows } of history) {
        await table.bulkAdd(rows.map((row: HabitLog) => {
          if (!row.taskIds?.length) return row
          const taskIds = row.taskIds.filter(taskId => availableTasks.has(taskId))
          return { ...row, taskIds, value: taskIds.length ? row.value : 1 }
        }))
      }
      for (const row of links) {
        const task = await tasks.get(row.id)
        if (task && row.habitId === id && task.habitId === null) await tasks.update(task.id, { habitId: id })
        if (task && row.auto?.habitId === id && task.auto === null) await tasks.update(task.id, { auto: row.auto })
      }
    }) }
  })
}
