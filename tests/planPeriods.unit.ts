import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { goalTree, saveGoal, setGoalDone, type Goal } from '../src/plan'
import { addMonthMilestone, monthGrid, monthlyTotals, quarterTimeline, readCalendar, saveMonthTheme, setMilestoneDone, shiftMonth } from '../src/planPeriods'
import { LifeDatabase } from '../src/tasks'

test('calendar and quarterly intersections respect leap years, year rollover and inclusive endpoints', () => {
  expect(monthGrid('2028-02')).toMatchObject({ gap: 1 })
  expect(monthGrid('2028-02').days.at(-1)).toBe('2028-02-29')
  expect(shiftMonth('2026-12', 1)).toBe('2027-01')
  const timeline = quarterTimeline('2026-10', [
    { id: 'a', n: '跨季', st: 'active', ps: '2026-09-20', pe: '2026-10-01' },
    { id: 'b', n: '单天', st: 'dormant', pe: '2026-12-31' },
    { id: 'c', n: '下季', st: 'draft', ps: '2027-01-01' },
    { id: 'd', n: '未定', st: 'draft' },
  ], '2027-01-01')
  expect(timeline.dated.map(item => [item.project.id, item.start, item.width])).toEqual([
    ['a', 0, 1 / 92], ['b', 91 / 92, 1 / 92],
  ])
  expect(timeline.undated.map(item => item.id)).toEqual(['d'])
  expect(timeline.today).toBeNull()
})

test('month changes survive reopen and contribute to the selected year only', async () => {
  const db = new LifeDatabase(crypto.randomUUID())
  try {
    const id = await addMonthMilestone(db, '2026-12', '完成初稿')
    await setMilestoneDone(db, id, true)
    await saveMonthTheme(db, '2026-12', '收尾')
    await saveMonthTheme(db, '2027-01', '展开')
    db.close()
    await db.open()
    const records = await readCalendar('2026-01', 12, db)
    expect(records.themes).toEqual([{ id: '2026-12', value: '收尾' }])
    expect(monthlyTotals('2026-12', records.tasks, records.milestones, records.goals).milestones).toEqual({ total: 1, done: 1 })
  } finally { await db.delete() }
})

test('tree averages direct branches recursively and rejects invalid parent changes', async () => {
  const db = new LifeDatabase(crypto.randomUUID())
  try {
    const year = await saveGoal(db, { lv: 'year', pk: '2026', t: '年度', parentId: null })
    const quarter = await saveGoal(db, { lv: 'quarter', pk: '2026-Q4', t: '季度', parentId: year })
    const month = await saveGoal(db, { lv: 'month', pk: '2026-12', t: '月度', parentId: quarter })
    const week = await saveGoal(db, { lv: 'week', pk: '2026-12-28', t: '周目标', parentId: month })
    const secondBranch = await saveGoal(db, { lv: 'quarter', pk: '2026-Q3', t: '另一季度', parentId: year })
    await expect(saveGoal(db, { lv: 'quarter', pk: '2026-Q4', t: '循环', parentId: month }, quarter)).rejects.toThrow()
    await expect(saveGoal(db, { lv: 'week', pk: '2026-12-28', t: '无效', parentId: year }, quarter)).rejects.toThrow()
    await setGoalDone(db, year, true)
    await setGoalDone(db, week, true)
    db.close()
    await db.open()
    const goals = db.table<Goal>('goals')
    const tree = goalTree(await goals.toArray())
    expect(tree.roots('2026').map(root => root.id)).toEqual([year])
    expect(tree.fractions.get(month)).toBe(1)
    expect(tree.fractions.get(year)).toBe(.5)
    await setGoalDone(db, secondBranch, true)
    expect(goalTree(await goals.toArray()).fractions.get(year)).toBe(1)
    await setGoalDone(db, week, false)
    expect(goalTree(await goals.toArray()).fractions.get(year)).toBe(.5)
  } finally { await db.delete() }
})
