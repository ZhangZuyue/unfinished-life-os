import { test, expect } from 'vitest'
import fixture from './fixtures/prototype-v1.json'
import { migratePrototype } from '../src/prototypeMigration'

test('v1 relationships survive repeat migration and review statistics remain frozen', () => {
  const { rows } = migratePrototype(fixture)
  expect(migratePrototype(fixture).rows).toEqual(rows)
  expect(rows.tasks[0].projectId).toBe(rows.projects[0].id)
  expect(rows.tasks[0].habitId).toBe(rows.habits[0].id)
  expect(rows.habits[0].projectId).toBe(rows.projects[0].id)
  expect(rows.goals.find(g => g.parentId)?.parentId).toBe(rows.goals[0].id)
  rows.tasks[0].done = true
  expect(rows.reviews[0].stats).toEqual(fixture.reviews[0].stats)
  expect(rows.reviews[0].answers).toEqual(fixture.reviews[0].answers)
  expect(rows.projectEvents[0].projectId).toBe(rows.projects[1].id)
})

test('ambiguous and missing names stay unassigned and are reported', () => {
  const data = structuredClone(fixture)
  data.projects.push({ ...data.projects[0], id: 890 })
  data.tasks[0].hab = '已删除'
  const plan = migratePrototype(data)
  expect(plan.rows.tasks[0]).toMatchObject({ projectId: null, habitId: null })
  expect(plan.warnings).toEqual(expect.arrayContaining(['无法唯一关联：日语口语','无法唯一关联：已删除']))
})

test('log days and historical weeks are anchored to the export Monday across years', () => {
  const data = structuredClone(fixture)
  data.weekKey = '2026-01-05'
  data.habits[0].w = [0,1,2,3,0,0,0]
  const { rows } = migratePrototype(data)
  const first = rows.habits[0].id
  expect(rows.habitLogs.filter(l => l.habitId === first).map(l => [l.date,l.value])).toEqual([
    ['2026-01-06',1],['2026-01-07',2],['2026-01-08',3],
  ])
  const summaries = rows.habitWeeks.filter(w => w.habitId === first)
  expect(summaries[0].week).toBe('2025-11-24')
  expect(summaries.at(-1)?.week).toBe('2025-12-29')
  expect(summaries.map(w => w.value)).toEqual(data.habits[0].hist)
  expect(rows.habitLogs.find(l => l.kind === 'minutes')?.value).toBe(30)
  expect(rows.habitLogs.every(l => l.date >= data.weekKey)).toBe(true)
})

test('invalid versions, duplicate IDs and invalid weekdays fail preview', () => {
  for (const invalid of [{ v: 2 }, { tasks: [fixture.tasks[0], fixture.tasks[0]] }, { weekKey: '2026-11-29' }]) {
    expect(() => migratePrototype({ ...fixture, ...invalid })).toThrow()
  }
})
