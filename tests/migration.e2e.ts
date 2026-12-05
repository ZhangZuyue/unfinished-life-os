import { expect, test, type Page } from '@playwright/test'
import { Buffer } from 'node:buffer'
import fixture from './fixtures/prototype-v1.json' with { type: 'json' }

async function databaseContents(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('unfinished-life-os-engineering')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const names = Array.from(db.objectStoreNames)
      const tx = db.transaction(names)
      const pairs = await Promise.all(names.map(name => new Promise<[string, Record<string, unknown>[]]>((resolve, reject) => {
        const request = tx.objectStore(name).getAll()
        request.onsuccess = () => resolve([name, request.result])
        request.onerror = () => reject(request.error)
      })))
      return Object.fromEntries(pairs)
    } finally { db.close() }
  })
}

test('v1 file preview, durable import, aborted write and confirmed recovery', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/')
  await page.getByLabel('行动名称').fill('导入前行动')
  await page.getByRole('button', { name: '添加行动' }).click()
  await expect(page.getByRole('checkbox')).toBeVisible()
  const before = await databaseContents(page)
  const picker = page.getByLabel('选择 v1 备份')
  const select = () => picker.setInputFiles('tests/fixtures/prototype-v1.json')
  await picker.setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await expect(page.getByText(/v1 备份格式错误/)).toBeVisible()
  await select()
  await expect(page.getByText(/历史周汇总 24 条/)).toBeVisible()
  await page.getByRole('button', { name: '取消' }).click()
  expect(await databaseContents(page)).toEqual(before)
  await select()
  const confirm = page.getByRole('button', { name: '确认替换并导入' })
  await confirm.click()
  await expect(page.getByText('已导入 v1 备份')).toBeVisible()
  await page.reload()
  await expect(page.getByText('恢复上次替换前的副本')).toBeVisible()
  const imported = await databaseContents(page)
  expect(imported.tasks.find(t => t.id === 'task:1')).toMatchObject({
    projectId: imported.projects.find(p => p.n === '日语口语')?.id,
    habitId: imported.habits.find(h => h.n === '日语练习')?.id,
  })
  expect(imported.habitLogs.some(l => l.date === '2026-11-30' && l.kind === 'minutes' && l.value === 30)).toBe(true)
  expect(imported.habitWeeks).toHaveLength(24)
  expect(imported.reviews[0]).toMatchObject({ answers: fixture.reviews[0].answers, stats: fixture.reviews[0].stats })
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === 'habitWeeks') {
        IDBObjectStore.prototype.add = add
        this.transaction.abort()
      }
      return add.apply(this, args)
    }
  })
  await select()
  await confirm.click()
  await expect(page.getByText('写入失败，原有记录已保留。')).toBeVisible()
  expect(await databaseContents(page)).toEqual(imported)
  await page.getByText('恢复上次替换前的副本').click()
  await page.getByText('确认恢复', { exact: true }).click()
  await expect(page.getByRole('checkbox', { name: '导入前行动' })).toBeVisible()
  expect((await databaseContents(page)).tasks).toEqual(before.tasks)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})