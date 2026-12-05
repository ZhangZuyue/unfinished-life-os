import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { addTask, LifeDatabase, setCompleted } from '../src/tasks'
import { readReview, saveReviewDraft, saveWeeklyReview, type WeeklyReview } from '../src/review'
import { saveWeekTheme } from '../src/plan'

const week = '2026-11-30'
const now = new Date('2026-12-02T01:00:00Z')
const answers = { a: '读书', b: '', c: '', d: '继续阅读' }

test('weekly review uses Tokyo date keys, deduplicated habit days, actual timing and recorded state transitions', async () => {
  const db = new LifeDatabase(crypto.randomUUID())
  try {
    await db.table('projects').add({ id: 'p', n: '暂停项目', st: 'dormant' })
    await db.table('habits').bulkAdd([
      { id: 'daily', n: '每日', type: 'daily', projectId: null },
      { id: 'minutes', n: '练习', type: 'qty', target: 20, projectId: null },
      { id: 'dormant', n: '休眠习惯', type: 'qty', target: 10, projectId: 'p' },
      { id: 'empty', n: '无记录习惯', type: 'week', target: 1, projectId: null },
    ])
    await db.table('habitLogs').bulkAdd([
      { id: '1', habitId: 'daily', date: week, kind: 'status', value: 0, taskIds: ['a', 'b'] },
      { id: '2', habitId: 'daily', date: '2026-12-01', kind: 'status', value: 2 },
      { id: '3', habitId: 'minutes', date: '2026-12-06', kind: 'minutes', value: 5 },
      { id: '4', habitId: 'dormant', date: week, kind: 'minutes', value: 60 },
    ])
    await db.table('habitWeeks').bulkAdd([
      { id: 'h', habitId: 'minutes', week, unit: 'minutes', value: 30 },
      { id: 'older', habitId: 'minutes', week: '2026-11-23', unit: 'minutes', value: 20 },
    ])
    const id = await addTask(db, '本周任务', now)
    await db.tasks.update(id, { min: 40 })
    await setCompleted(db, id, true, undefined, new Date('2026-12-08T01:00:00Z'))
    const outside = await addTask(db, '下周任务', new Date('2026-12-07T01:00:00Z'))
    await db.tasks.update(outside, { min: 99, done: true })
    await db.table('sessions').bulkAdd([{ id: 'in', d: '2026-12-06', min: 25 }, { id: 'out', d: '2026-12-07', min: 120 }])
    await db.table('projectEvents').bulkAdd([
      { id: '1', d: week, from: 'draft', to: 'active' },
      { id: '2', d: week, from: 'active', to: 'dormant' },
      { id: '3', d: week, from: 'dormant', to: 'active' },
      { id: '4', d: week, from: 'active', to: 'completed' },
      { id: '5', d: '2026-12-07', from: 'active', to: 'completed' },
    ])
    const current = (await readReview(week, week, db)).stats
    expect(current).toMatchObject({ planned: 1, done: 1, est: 40, focus: 25, sessions: 1, habMin: 5, tracked: 3,
      ev: { start: 1, restart: 1, pause: 1, complete: 1 } })
    expect(current.habits.find(habit => habit.n === '每日')).toMatchObject({ k: 1, t: 6 })
    const historical = (await readReview(week, '2026-12-07', db)).stats
    expect(historical).toMatchObject({ habMin: 30, achieved: 1, tracked: 2 })
    const previous = (await readReview('2026-11-23', week, db)).stats
    expect(previous).toMatchObject({ planned: 0, done: 0, focus: 0, est: 0, habMin: 20, tracked: 1 })
  } finally { await db.delete() }
})

test('snapshots and answers remain fixed after subsequent edits and another save', async () => {
  const db = new LifeDatabase(crypto.randomUUID())
  try {
    const task = await addTask(db, '任务', now)
    await db.tasks.update(task, { min: 40 })
    await setCompleted(db, task, true, undefined, now)
    await saveWeekTheme(db, week, '主题一')
    await Promise.all([saveReviewDraft(week, 'a', '草稿', db), saveReviewDraft(week, 'd', '下一周', db)])
    expect((await readReview(week, week, db)).draft).toEqual({ a: '草稿', d: '下一周' })
    const first = await saveWeeklyReview(week, answers, db, now)
    expect((await readReview(week, week, db)).draft).toEqual({})
    await setCompleted(db, task, false)
    await saveWeekTheme(db, week, '主题二')
    const second = await saveWeeklyReview(week, { ...answers, a: '新版本' }, db, now)
    expect(second.stats).toMatchObject({ done: 0, est: 0, theme: '主题二' })
    db.close()
    await db.open()
    const reviews = db.table<WeeklyReview>('reviews')
    expect(await reviews.count()).toBe(2)
    expect(await reviews.get(first.id)).toEqual(first)
    expect(first.stats).toMatchObject({ done: 1, est: 40, theme: '主题一' })
    expect(first.answers.a).toBe('读书')
  } finally { await db.delete() }
})
