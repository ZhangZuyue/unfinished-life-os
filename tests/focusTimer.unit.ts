import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { addTask, LifeDatabase } from '../src/tasks'
import { changeTimer, minute, remainingTime, timerTable } from '../src/focusTimer'

const start = Date.parse('2026-12-02T14:55:00Z')

test('resumes across reopening and settles an expired focus and break exactly once', async () => {
  const db = new LifeDatabase(crypto.randomUUID())
  try {
    const id = await addTask(db, '练习', new Date(start))
    await db.table('projects').add({ id: 'project', n: '学习', st: 'active' })
    await db.tasks.update(id, { projectId: 'project' })
    await changeTimer(db, { type: 'start', focusMin: 15, breakMin: 5, taskId: id }, start)
    const key = (await timerTable(db).get('current'))?.sessionId
    db.close()
    await db.open()
    const deadline = start + 15 * minute
    const second = new LifeDatabase(db.name)
    try {
      await Promise.all([db, second].map(connection => changeTimer(connection, { type: 'tick' }, deadline + 2 * minute)))
      const rest = (await timerTable(db).get('current'))!
      expect(rest.phase).toBe('break')
      expect(remainingTime(rest, deadline + 2 * minute)).toBe(3 * minute)
      expect(await db.table('projects').get('project')).toMatchObject({ lastActivityAt: '2026-12-02T15:10:00.000Z' })
      await changeTimer(second, { type: 'tick' }, deadline + 10 * minute)
      expect(await timerTable(db).get('current')).toBeUndefined()
      expect(await db.table('sessions').toArray()).toEqual([{
        id: 'focus:' + key, taskId: id, projectId: 'project', min: 15,
        at: '2026-12-02T15:10:00.000Z', d: '2026-12-03',
      }])
    } finally { second.close() }
  } finally { await db.delete() }
})

test('paused time, sub-minute finishes, stale commands and reset do not inflate actual minutes', async () => {
  const db = new LifeDatabase(crypto.randomUUID())
  try {
    const launch = { type: 'start', focusMin: 25, breakMin: 5, taskId: null } as const
    await changeTimer(db, launch, start)
    const initial = (await timerTable(db).get('current'))!
    await changeTimer(db, { type: 'finish', timer: initial }, start + 59_000)
    expect(await db.table('sessions').count()).toBe(0)
    await changeTimer(db, { type: 'pause', timer: initial }, start + 90_000)
    const paused = (await timerTable(db).get('current'))!
    await changeTimer(db, { type: 'reset', timer: initial }, start + 2 * minute)
    expect(await timerTable(db).get('current')).toEqual(paused)
    const resumedAt = start + 120 * minute
    await changeTimer(db, { type: 'resume', timer: paused }, resumedAt)
    const resumed = (await timerTable(db).get('current'))!
    const finish = { type: 'finish', timer: resumed } as const
    await Promise.all([changeTimer(db, finish, resumedAt + 45_000), changeTimer(db, finish, resumedAt + 45_000)])
    expect(await db.table('sessions').toArray()).toMatchObject([{ min: 2, taskId: null }])
    expect(await timerTable(db).get('current')).toBeUndefined()
    await changeTimer(db, launch, resumedAt)
    await changeTimer(db, { type: 'reset', timer: (await timerTable(db).get('current'))! }, resumedAt + minute)
    expect(await db.table('sessions').count()).toBe(1)
  } finally { await db.delete() }
})
