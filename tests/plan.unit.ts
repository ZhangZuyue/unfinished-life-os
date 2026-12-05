import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { addUnscheduledTask, movePlanTask, readWeekPlan, savePlanTask, saveWeeklyGoal, saveWeekTheme, setWeeklyGoalDone } from '../src/plan'
import { LifeDatabase } from '../src/tasks'

test('week themes, roles and scheduled tasks stay in their weeks across the year and reload', async () => {
  const db = new LifeDatabase(crypto.randomUUID())
  try {
    await saveWeekTheme(db, '2026-12-28', '年末')
    await saveWeekTheme(db, '2027-01-04', '年初')
    const pool = await addUnscheduledTask(db, '整理')
    const task = await savePlanTask(db, { title: '写作', date: '2027-01-03' })
    const goal = await saveWeeklyGoal(db, '2026-12-28', '写完开头', '作者', null)
    await setWeeklyGoalDone(db, goal, true)
    await expect(saveWeeklyGoal(db, '2026-12-28', '无效父级', '', goal)).rejects.toThrow()
    const moved = await movePlanTask(db, task, '2027-01-03', { postpone: true })
    expect(moved).toMatchObject({ from: '2027-01-03', to: '2027-01-04' })
    expect(await movePlanTask(db, task, '2027-01-03', '2027-01-05')).toBeUndefined()
    db.close()
    await db.open()
    const before = await readWeekPlan('2027-01-01', 0, db)
    const after = await readWeekPlan('2027-01-01', 1, db)
    expect(before.days[0]).toBe('2026-12-28')
    expect(before.theme?.value).toBe('年末')
    expect(before.tasks.map(row => row.id)).toEqual([pool])
    expect(before.goals[0]).toMatchObject({ id: goal, role: '作者', done: true })
    expect(after.theme?.value).toBe('年初')
    expect(after.tasks.map(row => row.id)).toEqual(expect.arrayContaining([task, pool]))
    expect(after.goals).toEqual([])
  } finally { await db.delete() }
})

test('schedule edits and reversal preserve completion, project, habit and stable task ID', async () => {
  const db = new LifeDatabase(crypto.randomUUID())
  try {
    const id = await addUnscheduledTask(db, '任务')
    await db.tasks.update(id, { done: true, completedAt: '2026-12-05T01:00:00Z', projectId: 'p', habitId: 'h' })
    const move = await movePlanTask(db, id, null, '2026-12-05')
    expect(move).toBeDefined()
    await savePlanTask(db, { title: '调整标题', minutes: 30 }, id)
    await movePlanTask(db, id, move!.to, move!.from)
    expect(await db.tasks.get(id)).toMatchObject({
      id, title: '调整标题', min: 30, done: true, completedAt: '2026-12-05T01:00:00Z', projectId: 'p', habitId: 'h', date: null,
    })
    await expect(movePlanTask(db, id, null, '2026-02-30')).rejects.toThrow('日期无效')
    expect((await db.tasks.get(id))?.date).toBeNull()
  } finally { await db.delete() }
})
