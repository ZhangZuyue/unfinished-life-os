import { expect, test, type Page } from '@playwright/test'

const originTime = new Date('2026-12-02T01:00:00Z')
const minute = 60_000
const cardFor = (page: Page) => page.getByRole('region', { name: '专注记录' })

async function setTime(page: Page, elapsed = 0) {
  await page.clock.setFixedTime(new Date(originTime.getTime() + elapsed))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
}

test('phone timer selects a task, survives paused and running reloads, and records only active minutes', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await setTime(page)
  await page.goto('/')
  await page.getByRole('button', { name: '快速添加' }).click()
  await page.getByLabel('行动名称').fill('专注写作')
  await page.getByRole('button', { name: '添加行动' }).click()
  const card = cardFor(page)
  const tasks = card.getByLabel('专注任务')
  await tasks.selectOption({ label: '专注写作' })
  const taskId = await tasks.inputValue()
  await card.getByLabel('专注时长').selectOption('15')
  await expect(card.getByRole('timer')).toHaveText('15:00')
  await card.getByRole('button', { name: '开始专注' }).click()
  await expect(tasks).toBeDisabled()
  await expect(page.locator('.app')).toHaveAttribute('data-focusing', 'true')
  await setTime(page, 90_000)
  await expect(card.getByRole('timer')).toHaveText('13:30')
  await card.getByRole('button', { name: '暂停', exact: true }).click()
  await expect(card.getByText('已暂停：专注写作')).toBeVisible()
  await page.reload()
  await setTime(page, 90_000 + 10 * minute)
  await expect(card.getByRole('timer')).toHaveText('13:30')
  await card.getByRole('button', { name: '继续' }).click()
  await expect(card.getByRole('button', { name: '暂停', exact: true })).toBeVisible()
  await page.reload()
  await expect(card.getByText('专注中：专注写作')).toBeVisible()
  await setTime(page, 135_000 + 10 * minute)
  await expect(card.getByRole('timer')).toHaveText('12:45')
  await card.getByRole('button', { name: '提前结束并记录' }).click()
  await expect(card.getByText('今天专注 2 分钟 · 1 个番茄')).toBeVisible()
  await page.reload()
  await expect(card.getByText('今天专注 2 分钟 · 1 个番茄')).toBeVisible()
  await expect(card.getByLabel('专注时长')).toHaveValue('15')
  await expect(card.getByRole('timer')).toHaveText('15:00')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  const recordTaskId = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('unfinished-life-os-engineering')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      return await new Promise<string>((resolve, reject) => {
        const request = db.transaction('sessions').objectStore('sessions').getAll()
        request.onsuccess = () => resolve(request.result[0]?.taskId)
        request.onerror = () => reject(request.error)
      })
    } finally { db.close() }
  })
  expect(recordTaskId).toBe(taskId)
})

test('background and a second tab catch up to the same break without duplicating the focus record', async ({ page, context }) => {
  await setTime(page)
  await page.goto('/')
  const original = cardFor(page)
  await original.getByLabel('专注时长').selectOption('15')
  await expect(original.getByRole('timer')).toHaveText('15:00')
  await original.getByRole('button', { name: '开始专注' }).click()
  await expect(original.getByRole('button', { name: '暂停', exact: true })).toBeVisible()

  const second = await context.newPage()
  await setTime(second)
  await second.goto('/')
  await second.bringToFront()
  const reopened = cardFor(second)
  await expect(reopened.getByRole('button', { name: '暂停', exact: true })).toBeVisible()
  await Promise.all([page, second].map(tab => setTime(tab, 17 * minute)))
  await page.bringToFront()
  for (const tab of [page, second]) {
    const card = cardFor(tab)
    await expect(card.getByRole('timer')).toHaveText('03:00')
    await expect(card.getByText('今天专注 15 分钟 · 1 个番茄')).toBeVisible()
    await expect(tab.locator('.app')).toHaveAttribute('data-focusing', 'false')
  }

  await Promise.all([page, second].map(tab => setTime(tab, 21 * minute)))
  await page.reload()
  await expect(original.getByRole('button', { name: '开始专注' })).toBeVisible()
  await expect(original.getByText('今天专注 15 分钟 · 1 个番茄')).toBeVisible()
  await second.close()
})
