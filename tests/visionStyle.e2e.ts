import { expect, test } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

for (const width of [1440, 390]) {
  test('Vision matrix matches the archived grid and control styles at ' + width + ' px', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1, timezoneId: 'Asia/Tokyo' })
    try {
      const original = await context.newPage()
      const app = await context.newPage()
      for (const page of [original, app]) await page.clock.setFixedTime(new Date('2026-12-02T01:00:00Z'))
      await original.goto(pathToFileURL(resolve('reference/latest/unfinished-today-v2.html')).href + '#vision')
      await app.goto(baseURL + '#vision')
      await original.locator('#demo').click()
      await app.getByRole('button', { name: '看示例', exact: true }).click()
      await app.getByRole('button', { name: '回到我的数据', exact: true }).waitFor()
      await original.locator('[data-vv="vision"]').click()
      await app.getByRole('button', { name: '十年愿景', exact: true }).click()
      await expect(app.getByRole('heading', { name: '愿景与资源' })).toBeVisible()
      await expect(app.getByText('不填也能正常使用。想到什么再写，随时可以改。')).toBeVisible()
      await expect(app.getByRole('complementary').getByText('正在看示例数据，这里的任何修改都不会保存，也不会影响你的数据。')).toBeVisible()
      const properties = async (page: typeof app, selector: string, props: string[]) =>
        page.locator(selector + ':visible').first().evaluate((node, props) =>
          props.map(property => getComputedStyle(node).getPropertyValue(property)), props)
      for (const theme of ['dark', 'light']) {
        if (theme === 'light') {
          await original.locator('#theme').click()
          await app.getByRole('button', { name: '浅色版' }).click()
          await expect(app.locator(' .app[data-theme=light]:visible')).toBeVisible()
        }
        await Promise.all([original, app].map(page => page.evaluate(() => document.fonts.ready.then(() => undefined))))
        for (const [source, target, props] of [
          ['.vg', '.vision-matrix', ['min-width', 'gap']],
          ['.vc.has', '.vision-cell[data-filled=true]', ['min-height', 'text-align', 'padding', 'border-style', 'border-radius', 'background-color', 'transition-duration']],
          ['.vc:not(.has)', '.vision-cell[data-filled=false]', ['min-height', 'text-align', 'border-style', 'background-color', 'color']],
          ['.vg>b:nth-child(2)', '.vision-matrix [role=columnheader]:nth-child(2)', ['font-weight', 'font-size', 'color']],
          ['[data-vv=vision]', '.vision-tabs button[aria-pressed=true]', ['min-height', 'padding', 'border-radius', 'font-weight']],
          ['#dx', '.demo-banner button', ['min-height', 'padding', 'border-radius']],
        ] as const) expect(await properties(app, target, [...props]), target).toEqual(await properties(original, source, [...props]))
        await expect(app.locator('.vision-tabs button[aria-pressed=true]')).toHaveCSS('background-color', 'rgb(255, 106, 31)')
        const geometry = await app.locator('.vision-matrix').evaluate(node => ({
          tracks: getComputedStyle(node).gridTemplateColumns.split(' ').map(parseFloat), pageWidth: document.documentElement.scrollWidth,
        }))
        expect(geometry.tracks).toHaveLength(5)
        expect(geometry.tracks[0]).toBe(140)
        expect(geometry.tracks.slice(1).every(value => value >= 150)).toBe(true)
        expect(geometry.pageWidth).toBe(width)
      }
    } finally { await context.close() }
  })
}
