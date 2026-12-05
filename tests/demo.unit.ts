import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { createDemoDatabase, datedSample } from '../src/demoData'
import { exportBackup } from '../src/importStorage'
import { LifeDatabase } from '../src/tasks'

test('demo follows Tokyo week, month, quarter and year from an isolated database', async () => {
  const now = new Date('2028-01-02T18:00:00Z')
  const data = datedSample(now)
  expect(data.weekKey).toBe('2028-01-03')
  expect(data.tasks.some(task => task.d === '2028-01-03')).toBe(true)
  expect(data.habits.every(habit => habit.w.slice(1).every(value => value === 0))).toBe(true)
  expect(data.reviews[0].wk).toBe('2027-12-27')
  expect(data.monthThemes).toHaveProperty('2028-01')
  const real = new LifeDatabase('real-for-demo')
  const sample = await createDemoDatabase(real, now)
  try {
    expect(await sample.table('roles').count()).toBe(4)
    await sample.table('roles').clear()
    expect(await real.table('roles').count()).toBe(0)
    await expect(exportBackup(sample)).rejects.toThrow('示例数据无法导出')
  } finally {
    sample.close()
    await real.delete()
  }
})
