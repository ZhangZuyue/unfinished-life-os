import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { habitStatistics, saveHabit } from '../src/habits'
import { adjustHabitMinutes, setHabitStatus, type Habit, type HabitLog } from '../src/habitLogs'
import { LifeDatabase } from '../src/tasks'

const habit: Habit = { id: 'h', n: '练习', projectId: null, type: 'daily' }
function log(date: string, value: number, taskIds?: string[]): HabitLog {
  return { id: date, date, habitId: 'h', kind: 'status', value, taskIds }
}

test('daily goals exclude rest and not applicable, and count one date per linked task group', () => {
  const logs = [log('2026-12-29', 0, ['a', 'b']), log('2026-12-30', 2), log('2026-12-31', 3)]
  const date = '2027-01-01'
  expect(habitStatistics(habit, date, logs, [])).toMatchObject({ current: 1, goal: 5, achieved: false })
  expect(habitStatistics({ ...habit, type: 'week', target: 1 }, date, logs, []))
    .toMatchObject({ current: 1, goal: 1, achieved: true })
})

test('trend spans the year boundary and counts migrated summaries only once', () => {
  const logs = [log('2026-12-23', 1), log('2026-12-29', 1)]
  const stat = habitStatistics(habit, '2027-01-01', logs, [{ habitId: 'h', week: '2026-12-21', value: 5, unit: 'count' }])
  expect(stat.trend.at(-2)).toEqual({ week: '2026-12-21', value: 5, source: 'summary' })
  expect(stat.trend.at(-1)).toEqual({ week: '2026-12-28', value: 1, source: 'daily' })
  expect(stat.trend[0].source).toBe('empty')
  expect(stat.total).toBe(6)
})

test('rename retains identity and records; consecutive minute adjustments are atomic', async () => {
  const db = new LifeDatabase(crypto.randomUUID())
  try {
    const draft = { n: '读书', projectId: null, type: 'qty' as const, target: 30 }
    const id = await saveHabit(db, draft)
    await Promise.all([adjustHabitMinutes(db, id, '2026-12-03', 10), adjustHabitMinutes(db, id, '2026-12-03', 10)])
    await adjustHabitMinutes(db, id, '2026-12-04', 10)
    await setHabitStatus(db, id, '2026-12-04', 2)
    await saveHabit(db, { ...draft, n: '阅读', target: 25 }, id)
    await expect(saveHabit(db, { ...draft, type: 'week' }, id)).rejects.toThrow()
    db.close()
    await db.open()
    const saved = (await db.table<Habit>('habits').get(id))!
    expect(saved.n).toBe('阅读')
    const logs = db.table<HabitLog>('habitLogs')
    expect(habitStatistics(saved, '2026-12-04', await logs.toArray(), []))
      .toMatchObject({ current: 30, goal: 25, unit: '分钟', achieved: true })
    await adjustHabitMinutes(db, id, '2026-12-04', -20)
    expect(habitStatistics(saved, '2026-12-04', await logs.toArray(), []))
      .toMatchObject({ current: 20, achieved: false })
  } finally { await db.delete() }
})
