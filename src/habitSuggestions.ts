import { canCheckHabit, habitValue, type Habit, type HabitLog } from './habitLogs'
import { summarizeHabitWeek } from './habits'
import type { Project } from './projects'
import { dayKey, type LifeDatabase, type Task } from './tasks'
import { weekDates } from './todayData'

export function habitSuggestions(day: string, tasks: Task[], habits: Habit[], logs: HabitLog[], projects: Project[]) {
  const dates = weekDates(day)
  return habits.flatMap(habit => {
    if (!canCheckHabit(habit, projects) || tasks.some(task => task.date === day && task.habitId === habit.id)) return []
    const records = new Map(logs.filter(log => log.habitId === habit.id).map(log => [log.date, log]))
    if (habitValue(records.get(day)) !== 0) return []
    const { current, goal } = summarizeHabitWeek(habit, dates, records)
    const need = Math.max(0, goal - current)
    return need ? [{ habit, need, urgent: habit.type === 'week' && need >= 7 - dates.indexOf(day) }] : []
  })
}

export function addHabitSuggestion(database: LifeDatabase, id: string, now = new Date()) {
  return database.transaction('rw', ['tasks', 'habits', 'habitLogs', 'projects'], async () => {
    const day = dayKey(now)
    const [tasks, habit, logs, projects] = await Promise.all([
      database.tasks.where('date').equals(day).toArray(), database.table<Habit>('habits').get(id),
      database.table<HabitLog>('habitLogs').where('habitId').equals(id).toArray(), database.table<Project>('projects').toArray(),
    ])
    if (!habit || !habitSuggestions(day, tasks, [habit], logs, projects).length) return
    const project = projects.find(item => item.id === habit.projectId)
    const task: Task = { id: crypto.randomUUID(), date: day, title: habit.n, min: 15,
      mini: habit.min || '先做一点点', c: project?.c, projectId: project?.id ?? null, habitId: id, completedAt: null }
    await database.tasks.add(task)
    return task
  })
}
