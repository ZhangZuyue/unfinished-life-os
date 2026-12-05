import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { changeTimer, minute, timerTable } from '../src/focusTimer'
import { addTask, LifeDatabase } from '../src/tasks'

test('early focus and project activity commit together without overwriting newer activity', async () => {
  const db = new LifeDatabase(crypto.randomUUID())
  try {
    const start = Date.parse('2026-12-02T01:00:00Z')
    const taskId = await addTask(db, '练习', new Date(start))
    await db.tasks.update(taskId, { projectId: 'p' })
    const projects = db.table('projects')
    await projects.add({ id: 'p', n: '学习', st: 'active', last: '昨天' })
    const finishAt = start + 2 * minute
    const begin = { type: 'start', taskId, focusMin: 15, breakMin: 5 } as const
    await changeTimer(db, begin, start)
    const finish = { type: 'finish', timer: (await timerTable(db).get('current'))! } as const
    const failUpdate = () => { throw Error('write failed') }
    projects.hook('updating', failUpdate)
    await expect(changeTimer(db, finish, finishAt)).rejects.toThrow('write failed')
    expect(await db.table('sessions').count()).toBe(0)
    expect(await timerTable(db).get('current')).toEqual(finish.timer)
    expect((await projects.get('p')).lastActivityAt).toBeUndefined()
    projects.hook('updating').unsubscribe(failUpdate)
    await changeTimer(db, finish, finishAt)
    expect((await projects.get('p')).lastActivityAt).toBe(new Date(finishAt).toISOString())

    const newer = '2026-12-03T01:00:00.000Z'
    await projects.update('p', { lastActivityAt: newer })
    await changeTimer(db, begin, finishAt)
    await changeTimer(db, { type: 'tick' }, finishAt + 16 * minute)
    expect(await db.table('sessions').count()).toBe(2)
    expect((await projects.get('p')).lastActivityAt).toBe(newer)
  } finally { await db.delete() }
})
