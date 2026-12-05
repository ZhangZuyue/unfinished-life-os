import { test, expect } from '@playwright/test'
for (const width of [375, 1440]) {
  test('今日行动持久化 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    await expect(page.getByText('尚未安排')).toBeVisible()
    await page.getByRole('button', { name: '快速添加' }).click()
    await page.getByLabel('行动名称').fill('练习')
    await page.getByRole('button', { name: '添加行动' }).click()
    const checkbox = page.getByRole('checkbox', { name: '练习' })
    await checkbox.click()
    await expect(checkbox).toBeChecked()
    await expect(page.locator('output')).toHaveText('100%')
    await page.reload()
    await expect(checkbox).toBeChecked()
    await checkbox.click()
    await expect(checkbox).not.toBeChecked()
    await expect(page.locator('output')).toHaveText('0%')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
}

