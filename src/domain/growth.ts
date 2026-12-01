import { addDays } from '../lib/calendar'
import type { State } from './model'

export function practiceBySkill(state: State, today: string) {
  const skillsByTask = new Map<string, Set<string>>()
  const practice = new Map<string, State['timeLogs']>()
  for (const skill of state.entries) {
    if (skill.kind !== 'growth') continue
    practice.set(skill.id, [])
    for (const taskId of skill.taskIds) {
      const linked = skillsByTask.get(taskId) ?? new Set<string>()
      linked.add(skill.id)
      skillsByTask.set(taskId, linked)
    }
  }
  for (const log of state.timeLogs) {
    if (log.localDate > today || log.actualMinutes <= 0) continue
    const taskSkills = log.taskId ? skillsByTask.get(log.taskId) : undefined
    if (log.skillId && !taskSkills?.has(log.skillId)) practice.get(log.skillId)?.push(log)
    if (taskSkills) for (const skillId of taskSkills) practice.get(skillId)?.push(log)
  }
  return practice
}

export function practiceSummary(records: State['timeLogs'], today: string) {
  const dates = Array.from({ length: 7 }, (_, index) => addDays(today, index - 6))
  const minutesByDate = new Map<string, number>()
  let minutes = 0
  for (const record of records) {
    minutes += record.actualMinutes
    minutesByDate.set(record.localDate, (minutesByDate.get(record.localDate) ?? 0) + record.actualMinutes)
  }
  return {
    minutes,
    count: records.length,
    days: dates.map(date => ({ date, minutes: minutesByDate.get(date) ?? 0 })),
  }
}
