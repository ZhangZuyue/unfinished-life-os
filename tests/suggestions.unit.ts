import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { addHabitSuggestion } from '../src/habitSuggestions'
import { adjustHabitMinutes, setManualCheck } from '../src/habitLogs'
import { projectActivity } from '../src/projects'
import { LifeDatabase, setCompleted } from '../src/tasks'

test('habit reminders are idempotent and project activity reflects the remaining real actions after undo', async () => {
  const db = new LifeDatabase('habit-suggestion')
  const now = new Date('2026-12-02T05:00:00Z')
  try {
    await db.table('projects').add({ id: 'p', n: 'Project', st: 'active' })
    await db.table('habits').bulkAdd([
      { id: 'h', n: 'Practice', type: 'week', target: 3, projectId: 'p', min: 'Open the notebook' },
      { id: 'm', n: 'Read', type: 'qty', target: 50, projectId: 'p' },
    ])
    const [one, two] = await Promise.all([addHabitSuggestion(db, 'h', now), addHabitSuggestion(db, 'h', now)])
    const task = one ?? two
    expect(task).toMatchObject({ title: 'Practice', date: '2026-12-02', projectId: 'p', habitId: 'h', mini: 'Open the notebook', min: 15 })
    expect(await db.tasks.count()).toBe(1)
    expect(await addHabitSuggestion(db, 'm', now)).toBeUndefined()
    await setManualCheck(db, 'h', '2026-12-01', true)
    await adjustHabitMinutes(db, 'm', '2026-12-01', 10)
    const activity = async () => projectActivity(await db.table('projects').toArray(), await db.tasks.toArray(),
      await db.table('habits').toArray(), await db.table('habitLogs').toArray())
    await setCompleted(db, task!.id, true, undefined, now)
    expect((await activity())[0].lastActivityAt).toBe(now.toISOString())
    await setCompleted(db, task!.id, false, undefined, now)
    expect((await activity())[0].lastActivityAt).toBe('2026-11-30T15:00:00.000Z')
  } finally { await db.delete() }
})
