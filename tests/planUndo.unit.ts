import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { removeGoal, removePlannedTask } from '../src/planUndo'
import { LifeDatabase } from '../src/tasks'

test('deletion preserves historical focus and habit entries and undo restores their references', async () => {
  const db = new LifeDatabase('plan-delete')
  try {
    await db.tasks.add({ id: 't', title: '任务', date: null, habitId: 'h', projectId: null, completedAt: null })
    await db.table('habitLogs').add({ id: 'h/day', habitId: 'h', date: '2026-12-02', value: 0, kind: 'status', taskIds: ['t'] })
    await db.table('sessions').add({ id: 's', taskId: 't', min: 25 })
    const undo = await removePlannedTask(db, 't')
    expect(await db.table('habitLogs').get('h/day')).toMatchObject({ value: 1, taskIds: [] })
    expect(await db.table('sessions').get('s')).toMatchObject({ taskId: null, min: 25 })
    await undo.restore()
    expect(await db.table('habitLogs').get('h/day')).toMatchObject({ value: 0, taskIds: ['t'] })
    expect(await db.table('sessions').get('s')).toMatchObject({ taskId: 't', min: 25 })
    await db.table('goals').bulkAdd([{ id: 'a', t: '年度目标', parentId: null }, { id: 'b', t: '周目标', parentId: 'a' }])
    const removed = await removeGoal(db, 'a')
    expect(await db.table('goals').get('b')).toMatchObject({ parentId: null })
    await removed.restore()
    expect(await db.table('goals').get('b')).toMatchObject({ parentId: 'a' })
  } finally { await db.delete() }
})
