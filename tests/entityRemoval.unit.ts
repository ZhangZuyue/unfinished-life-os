import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { removeHabit, removeProject } from '../src/entityRemoval'
import { changeProjectWithUndo } from '../src/projects'
import { LifeDatabase } from '../src/tasks'

test('project transitions and record deletion are undoable without losing independent history', async () => {
  const db = new LifeDatabase('entity-removal')
  try {
    await db.table('projects').add({ id: 'p', n: '项目', st: 'active' })
    await db.table('habits').add({ id: 'h', n: '练习', type: 'daily', projectId: 'p' })
    await db.table('habitLogs').add({ id: 'log', habitId: 'h', date: '2026-12-02', value: 1, kind: 'status' })
    await db.table('sessions').add({ id: 's', projectId: 'p', min: 15 })
    const sleep = await changeProjectWithUndo(db, 'p', 'active', { kind: 'sleep', reason: '休息', reviewDate: '' })
    expect(await db.table('projectEvents').count()).toBe(1)
    if (!sleep) throw Error('expected a transition receipt')
    await sleep.restore()
    expect(await db.table('projectEvents').count()).toBe(0)
    const project = await removeProject(db, 'p')
    expect(await db.table('sessions').get('s')).toMatchObject({ projectId: null, min: 15 })
    expect(await db.table('recovery').get('previous')).toBeTruthy()
    await project.restore()
    expect(await db.table('sessions').get('s')).toMatchObject({ projectId: 'p', min: 15 })
    const habit = await removeHabit(db, 'h')
    expect(await db.table('habitLogs').count()).toBe(0)
    await habit.restore()
    expect(await db.table('habitLogs').get('log')).toMatchObject({ habitId: 'h', value: 1 })
  } finally { await db.delete() }
})
