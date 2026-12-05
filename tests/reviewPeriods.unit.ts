import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { exportBackup, importPreview, previewFile } from '../src/importStorage'
import { readPeriodReview, savePeriodReview, saveReviewDraft } from '../src/review'
import { reviewBuckets, reviewKey, reviewPeriod } from '../src/reviewPeriods'
import { LifeDatabase } from '../src/tasks'

test('calendar periods produce inclusive ranges, bounded buckets and leap days', () => {
  const feb = reviewPeriod('2028-02-29', 'month')
  expect(feb).toEqual({ kind: 'month', start: '2028-02-01', end: '2028-02-29' })
  const weeks = reviewBuckets(feb)
  expect(weeks[0]).toEqual({ start: '2028-02-01', end: '2028-02-06' })
  expect(weeks.at(-1)?.end).toBe('2028-02-29')
  expect(reviewPeriod('2027-01-05', 'quarter', -1)).toMatchObject({ start: '2026-10-01', end: '2026-12-31' })
  expect(reviewBuckets(reviewPeriod('2026-12-31', 'year'))).toHaveLength(12)
})

test('actual and estimate chart totals reconcile, with whole imported weeks counted once', async () => {
  const db = new LifeDatabase(crypto.randomUUID())
  const target = new LifeDatabase(crypto.randomUUID())
  try {
    await db.table('habits').add({ id: 'h', n: '练习', projectId: null, type: 'qty', target: 20 })
    await db.table('habitWeeks').add({ id: 's', habitId: 'h', week: '2026-11-30', value: 40, unit: 'minutes' })
    await db.table('habitLogs').bulkAdd([
      { id: 'a', habitId: 'h', date: '2026-12-01', value: 10, kind: 'minutes' },
      { id: 'b', habitId: 'h', date: '2026-12-31', value: 15, kind: 'minutes' },
    ])
    await db.tasks.bulkAdd([
      { id: '1', title: '估算', date: '2026-12-31', projectId: null, habitId: null, min: 45, done: true, completedAt: null },
      { id: '2', title: '下一年', date: '2027-01-01', projectId: null, habitId: null, min: 100, done: true, completedAt: null },
    ])
    await db.table('sessions').add({ id: 'session', d: '2026-12-31', at: '2026-12-31T01:00:00.000Z', min: 25, projectId: null, taskId: '1' })
    await db.table('milestones').add({ id: 'm', mk: '2026-12', t: '发布', done: true })
    const month = reviewPeriod('2026-12-31', 'month')
    const quarter = reviewPeriod('2026-12-31', 'quarter')
    const monthStats = (await readPeriodReview(month, '2027-01-04', db)).stats
    expect(monthStats).toMatchObject({ habMin: 25, focus: 25, est: 45, planned: 1, excludedSummaries: 1,
      milestones: { total: 1, done: 1 } })
    const quarterStats = (await readPeriodReview(quarter, '2027-01-04', db)).stats
    expect(quarterStats).toMatchObject({ habMin: 55, focus: 25, est: 45, tracked: 2, achieved: 1 })
    expect(quarterStats.series?.map(row => row.habMin)).toEqual([0, 40, 15])
    expect(quarterStats.series?.reduce((sum, row) => sum + row.habMin + row.focus, 0)).toBe(80)
    await saveReviewDraft(reviewKey(month), 'a', '十二月', db)
    await saveReviewDraft(reviewKey(quarter), 'e', '独立季草稿', db)
    const answers = { a: '成果', b: '', c: '', d: '', e: '推进愿景', f: '价值观' }
    const snapshot = await savePeriodReview(quarter, answers, db, new Date('2027-01-06T01:00:00Z'))
    await db.table('habitWeeks').update('s', { value: 100 })
    await db.tasks.update('1', { done: false })
    expect((await readPeriodReview(quarter, '2027-01-04', db)).stats.habMin).toBe(115)
    expect((await readPeriodReview(month, '2027-01-04', db)).draft).toEqual({ a: '十二月' })
    const backup = await exportBackup(db)
    await importPreview(target, await previewFile(new File([backup.blob], backup.filename)))
    expect(await target.table('reviews').get(snapshot.id)).toEqual(snapshot)
    expect((await readPeriodReview(month, '2027-01-04', target)).draft).toEqual({ a: '十二月' })
  } finally {
    await Promise.all([db.delete(), target.delete()])
  }
})
