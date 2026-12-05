import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { addTask, LifeDatabase, setCompleted } from '../src/tasks'
import { habitValue, setManualCheck, type HabitLog } from '../src/habitLogs'

const now = new Date('2026-12-02T01:00:00Z')
const day = '2026-12-02'

test('duplicate actions share a day, undo removes only its task source, and manual records survive', async () => {
  const db = new LifeDatabase(crypto.randomUUID())
  const logs = db.table<HabitLog>('habitLogs')
  try {
    await db.table('habits').add({ id: 'h', type: 'daily', n: '练习', projectId: null })
    const first = await addTask(db, '第一次', now, 'h')
    const second = await addTask(db, '第二次', now, 'h')
    const complete = (id: string) => setCompleted(db, id, true, undefined, now)
    expect(await Promise.all([complete(first), complete(first), complete(second)])).toEqual([true, false, true])
    db.close()
    await db.open()
    expect(await logs.count()).toBe(1)
    expect((await logs.get('h/' + day))?.taskIds).toEqual([first, second])
    await setCompleted(db, first, false, undefined, new Date('2026-12-03T01:00:00Z'))
    expect((await logs.get('h/' + day))?.taskIds).toEqual([second])
    await Promise.all([setManualCheck(db, 'h', day, true), setManualCheck(db, 'h', day, true)])
    await setCompleted(db, second, false)
    expect(await logs.toArray()).toEqual([{ id: 'h/' + day, habitId: 'h', date: day, value: 1, kind: 'status' }])
    await complete(first)
    await setCompleted(db, first, false)
    expect(habitValue(await logs.get('h/' + day))).toBe(1)
    await setManualCheck(db, 'h', day, false)
    expect(await logs.count()).toBe(0)
  } finally { await db.delete() }
})

test('undo reveals the original rest value and failed check-in rolls back task completion', async () => {
  const db = new LifeDatabase(crypto.randomUUID())
  const logs = db.table<HabitLog>('habitLogs')
  try {
    await db.table('habits').add({ id: 'h', type: 'week', n: '练习', projectId: null })
    const taskId = await addTask(db, '练习', now, 'h')
    const entry = { id: 'h/' + day, habitId: 'h', date: day, value: 2, kind: 'status' as const }
    await logs.add(entry)
    await setCompleted(db, taskId, true, undefined, now)
    expect(habitValue(await logs.get(entry.id))).toBe(1)
    await setCompleted(db, taskId, false)
    expect(await logs.get(entry.id)).toEqual(entry)

    logs.hook('updating', () => { throw Error('habit write failed') })
    await expect(setCompleted(db, taskId, true, undefined, now)).rejects.toThrow('habit write failed')
    expect((await db.tasks.get(taskId))?.done).toBe(false)
    expect(await logs.get(entry.id)).toEqual(entry)
  } finally { await db.delete() }
})
