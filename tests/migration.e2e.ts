import { importPrototype } from './importPrototype'
import { chromium, expect, test, type Page } from '@playwright/test'
import { Buffer } from 'node:buffer'
import { readFile } from 'node:fs/promises'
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
  await page.getByRole('button', { name: '快速添加' }).click()
  await page.getByLabel('行动名称').fill('导入前行动')
  await page.getByRole('button', { name: '添加行动' }).click()
  await expect(page.getByRole('checkbox')).toBeVisible()
  const before = await databaseContents(page)
  await page.getByRole('link', { name: '设置', exact: true }).click()
  const picker = page.getByLabel('选择 JSON 备份')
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
  await expect(page.getByText('已恢复本地副本')).toBeVisible()
  await page.getByRole('link', { name: '今日', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: '导入前行动' })).toBeVisible()
  expect((await databaseContents(page)).tasks).toEqual(before.tasks)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
test('downloads a complete backup and restores it in a separate browser', async ({ page, baseURL }, testInfo) => {
  await page.goto('/')
  await importPrototype(page)
  await page.getByRole('button', { name: '快速添加' }).click()
  await page.getByLabel('行动名称').fill('跨浏览器的行动')
  await page.getByRole('button', { name: '添加行动' }).click()
  const action = page.getByRole('checkbox', { name: '跨浏览器的行动' })
  await action.click()
  await expect(action).toBeChecked()
  const source = await databaseContents(page)

  await page.getByRole('link', { name: '设置', exact: true }).click()
  const downloadEvent = page.waitForEvent('download')
  await page.getByRole('button', { name: '下载完整备份' }).click()
  await expect(page.getByText('已生成完整备份')).toBeVisible()
  const download = await downloadEvent
  expect(download.suggestedFilename()).toMatch(/^unfinished-.*\.json$/)
  const path = testInfo.outputPath(download.suggestedFilename())
  await download.saveAs(path)
  const file = JSON.parse(await readFile(path, 'utf8'))
  const { recovery: sourceRecovery, focusTimer: sourceTimer, ...sourceRows } = source
  expect(sourceRecovery).toHaveLength(1)
  expect(sourceTimer).toEqual([])
  expect(file.rows).toEqual(sourceRows)

  const browser = await chromium.launch()
  try {
    const target = await browser.newPage({ baseURL, viewport: { width: 375, height: 800 } })
    await target.goto('/')
    await target.getByRole('button', { name: '快速添加' }).click()
    await target.getByLabel('行动名称').fill('目标浏览器的原任务')
    await target.getByRole('button', { name: '添加行动' }).click()
    await expect(target.getByRole('checkbox', { name: '目标浏览器的原任务' })).toBeVisible()
    const before = await databaseContents(target)
    await target.getByRole('link', { name: '设置', exact: true }).click()
    const picker = target.getByLabel('选择 JSON 备份')
    await picker.setInputFiles(path)
    await expect(target.getByText(/原生备份 · 导出于/)).toBeVisible()
    expect(await databaseContents(target)).toEqual(before)

    const damaged = structuredClone(file)
    damaged.rows.tasks[0].projectId = 'missing-project'
    await picker.setInputFiles({ name: 'damaged.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(damaged)) })
    await expect(target.getByText(/备份关联无效/)).toBeVisible()
    const confirm = target.getByRole('button', { name: '确认替换并导入' })
    await expect(confirm).toHaveCount(0)
    expect(await databaseContents(target)).toEqual(before)

    await picker.setInputFiles(path)
    await confirm.click()
    await expect(target.getByText('已导入原生备份')).toBeVisible()
    await target.reload()
    await target.getByRole('link', { name: '今日', exact: true }).click()
    await expect(target.getByRole('checkbox', { name: '跨浏览器的行动' })).toBeChecked()
    const { recovery, focusTimer, ...targetRows } = await databaseContents(target)
    expect(focusTimer).toEqual([])
    expect(targetRows).toEqual(sourceRows)
    expect(recovery).toEqual([{ id: 'previous', rows: Object.fromEntries(Object.entries(before).filter(([name]) => name !== 'recovery' && name !== 'focusTimer')) }])
    expect(await target.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  } finally {
    await browser.close()
  }
})
