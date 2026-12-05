import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { changeTimer, minute, setFocusTaskCompleted, timerTable } from '../src/focusTimer'
import { addTask, LifeDatabase, setCompleted } from '../src/tasks'

test('focus completion is idempotent and undo only reverses completion owned by that session', async () => {
  const db = new LifeDatabase(crypto.randomUUID())
  try {
    const start = Date.parse('2026-12-02T01:00:00Z')
    const taskId = await addTask(db, '练习', new Date(start))
    await db.table('projects').add({ id: 'p', n: '学习', st: 'active' })
    await db.tasks.update(taskId, { projectId: 'p' })
    await changeTimer(db, { type: 'start', taskId, focusMin: 15, breakMin: 0 }, start)
    const timer = (await timerTable(db).get('current'))!
    await changeTimer(db, { type: 'finish', timer }, start + 2 * minute)
    const sessionId = 'focus:' + timer.sessionId
    const originalSessions = await db.table('sessions').toArray()
    const project = await db.table('projects').get('p')

    const complete = () => setFocusTaskCompleted(db, sessionId, true)
    expect(await Promise.all([complete(), complete()])).toEqual([true, false])
    db.close()
    await db.open()
    expect(await db.tasks.get(taskId)).toMatchObject({ done: true, completedByFocusSessionId: sessionId })
    expect(await setFocusTaskCompleted(db, sessionId, false)).toBe(true)
    expect(await db.tasks.get(taskId)).toMatchObject({ done: false, completedAt: null })
    expect(await setCompleted(db, taskId, true)).toBe(true)
    expect(await complete()).toBe(false)
    expect(await setFocusTaskCompleted(db, sessionId, false)).toBe(false)
    expect(await db.tasks.get(taskId)).toMatchObject({ done: true })
    expect(await db.table('sessions').toArray()).toEqual(originalSessions)
    expect(await db.table('projects').get('p')).toEqual(project)
  } finally { await db.delete() }
})
