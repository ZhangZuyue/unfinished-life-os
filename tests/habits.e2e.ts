import { importPrototype } from './importPrototype'
import { expect, test } from '@playwright/test'

test('phone habit grid keeps other task sources and manual check-ins across reloads', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.clock.setFixedTime(new Date('2026-12-03T01:00:00Z'))
  await page.goto('/')
  await importPrototype(page)

  const habits = page.getByRole('region', { name: '本周习惯' })
  const today = habits.getByRole('button', { name: '日语练习 2026-12-03' })
  await expect(today).toHaveAttribute('aria-pressed', 'false')
  await expect(habits.getByRole('button', { name: '日语练习 2026-12-04' })).toBeDisabled()

  for (const title of ['练习甲', '练习乙']) {
    await page.getByRole('button', { name: '快速添加' }).click()
    await page.getByLabel('行动名称').fill(title)
    await page.getByLabel('关联习惯').selectOption({ label: '日语练习' })
    await page.getByRole('button', { name: '添加行动' }).click()
  }
  const first = page.getByRole('checkbox', { name: '练习甲' })
  const second = page.getByRole('checkbox', { name: '练习乙' })

  await first.click()
  await expect(today).toHaveAttribute('aria-pressed', 'true')
  await expect(today).toHaveAttribute('data-manual', 'false')
  await second.click()
  await expect(second).toBeChecked()
  await page.reload()
  await expect(first).toBeChecked()
  await expect(second).toBeChecked()
  await first.click()
  await expect(first).not.toBeChecked()
  await expect(today).toHaveAttribute('aria-pressed', 'true')
  await second.click()
  await expect(today).toHaveAttribute('aria-pressed', 'false')

  await first.click()
  await expect(today).toHaveAttribute('aria-pressed', 'true')
  await today.click()
  await expect(today).toHaveAttribute('data-manual', 'true')
  await page.reload()
  await expect(first).toBeChecked()
  await first.click()
  await expect(first).not.toBeChecked()
  await expect(today).toHaveAttribute('aria-pressed', 'true')
  await expect(today).toHaveAttribute('data-manual', 'true')
  await today.click()
  await expect(today).toHaveAttribute('aria-pressed', 'false')
  await page.reload()
  await expect(today).toHaveAttribute('aria-pressed', 'false')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
