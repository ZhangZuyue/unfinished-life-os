import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { todayActions, weekDates } from '../src/todayData'
import type { Task } from '../src/tasks'

const task = (id: string, min: number, extra: Partial<Task> = {}): Task => ({
  id, min, title: id, projectId: null, habitId: null, date: '2026-12-05', completedAt: null, ...extra,
})

test('energy orders pending tasks and dormant projects do not affect progress', () => {
  const tasks = [task('long', 40), task('short', 5), task('done', 10, { done: true }),
    task('paused', 1, { projectId: 'paused' })]
  const projects = [{ id: 'paused', n: '休眠', st: 'dormant' as const }]
  expect(todayActions(tasks, projects, 'low').tasks.map(t => t.id)).toEqual(['short', 'long', 'done'])
  expect(todayActions(tasks, projects, 'high').tasks.map(t => t.id)).toEqual(['long', 'short', 'done'])
  expect(todayActions(tasks, projects, 'mid')).toMatchObject({ done: 1, percent: 33 })
  expect(todayActions(tasks.slice(-1), projects, 'low').percent).toBeNull()
  expect(tasks[0].id).toBe('long')
})

test('weekly habit dates cross the year without depending on host timezone', () => {
  expect(weekDates('2027-01-01')).toEqual(['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03'])
})
