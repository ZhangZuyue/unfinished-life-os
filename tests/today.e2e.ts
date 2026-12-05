import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'

async function addAction(page: Page, title: string) {
  await page.getByRole('button', { name: '快速添加' }).click()
  await page.getByLabel('行动名称').fill(title)
  await page.getByRole('button', { name: '添加行动' }).click()
}

for (const width of [375, 1440]) {
  test('Today matches prototype column layout at ' + width, async ({ page, context }) => {
    const reference = await context.newPage()
    await reference.setViewportSize({ width, height: 800 })
    await reference.route('https://**/*', route => route.abort())
    await reference.goto(pathToFileURL('reference/Unfinished-LifeOS-handoff-2026-12-05/src/index.html').href)
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    const columns = (target: Page, selector: string) => target.locator(selector)
      .evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').map(parseFloat))
    const actual = await columns(page, '.today-grid')
    const prototype = await columns(reference, '#pg-today .grid')
    expect(actual.length).toBe(width === 375 ? 1 : 3)
    expect(actual.length).toBe(prototype.length)
    actual.forEach((value, index) => expect(Math.abs(value - prototype[index])).toBeLessThan(8))
    const ring = await page.locator('.ring').boundingBox()
    expect(ring?.width).toBeGreaterThan(180)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await reference.close()

    await expect(page.getByText('尚未安排', { exact: true })).toBeVisible()
    await addAction(page, '练习')
    const checkbox = page.getByRole('checkbox', { name: '练习' })
    await checkbox.click()
    await expect(checkbox).toBeChecked()
    await expect(page.locator('.completion-sparks i').first()).toBeAttached()
    await expect(page.locator('.today-fireworks')).toBeAttached()
    await expect(page.locator('output')).toHaveText('100%')
    await expect(page.locator('.arc')).toHaveAttribute('stroke-dashoffset', '0')
    await page.getByRole('button', { name: '撤销', exact: true }).click()
    await expect(checkbox).not.toBeChecked()
    await expect(page.locator('output')).toHaveText('0%')
    await expect(page.locator('.today-fireworks')).toHaveCount(0)
    await checkbox.click()
    await expect(checkbox).toBeChecked()
    await page.reload()
    await expect(checkbox).toBeChecked()
    await checkbox.click()
    await expect(page.locator('output')).toHaveText('0%')
    await page.reload()
    await expect(checkbox).not.toBeChecked()
  })
}

test('Today loads imported context and persists light theme and energy', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T01:00:00Z'))
  await page.goto('/')
  await page.getByLabel('选择 JSON 备份').setInputFiles('tests/fixtures/prototype-v1.json')
  await page.getByRole('button', { name: '确认替换并导入' }).click()
  await expect(page.getByText('已导入 v1 备份')).toBeVisible()
  await expect(page.getByRole('region', { name: '本周习惯' }).getByText('日语练习')).toBeVisible()
  await expect(page.getByRole('region', { name: '专注记录' }).getByText('今天专注 25 分钟 · 1 个番茄')).toBeVisible()
  await page.getByRole('button', { name: '低', exact: true }).click()
  await expect(page.getByText('最小行动', { exact: true }).first()).toBeVisible()
  await expect(page.locator('.task.current .task-name')).toHaveText('只写一个词')
  await page.getByRole('button', { name: '充沛', exact: true }).click()
  await expect(page.locator('.task.current .task-name')).toHaveText('Unfinished：做完 Today 页面')
  await page.getByRole('button', { name: '浅色版' }).click()
  await expect(page.locator('.app')).toHaveAttribute('data-theme', 'light')
  await page.reload()
  await expect(page.locator('.app')).toHaveAttribute('data-theme', 'light')
  await expect(page.getByRole('button', { name: '充沛', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

for (const preference of ['system', 'app']) {
  test('reduced motion suppresses celebration and preserves undo via ' + preference, async ({ page }) => {
    if (preference === 'system') await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    if (preference === 'app') {
      await page.getByRole('button', { name: '减少动效' }).click()
      await expect(page.locator('.app')).toHaveAttribute('data-calm', 'true')
      await page.reload()
      await expect(page.locator('.app')).toHaveAttribute('data-calm', 'true')
    }
    await addAction(page, '安静完成')
    await page.getByRole('checkbox', { name: '安静完成' }).click()
    await expect(page.locator('output')).toHaveText('100%')
    await expect(page.locator('.completion-sparks, .today-fireworks')).toHaveCount(0)
    await expect(page.locator('.task.done')).toHaveCSS('animation-name', 'none')
    await page.getByRole('button', { name: '撤销', exact: true }).click()
    await expect(page.locator('output')).toHaveText('0%')
  })
}
