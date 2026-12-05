import { expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const capture = process.env.PARITY_CAPTURE === '1'
const archive = resolve('reference/latest/unfinished-today-v2.html')
const reference = resolve(process.env.PARITY_REFERENCE_FILE ?? archive)
const prototype = pathToFileURL(reference).href
const preview = 'https://zhangzuyue.github.io/unfinished-life-os-preview/'
const time = new Date('2026-12-02T01:00:00Z')
const routes = ['today', 'projects', 'habits', 'plan', 'vision', 'review', 'settings']
const tabs = {
  plan: [['week', '周'], ['month', '月'], ['quarter', '季'], ['year', '年'], ['goals', '目标']],
  vision: [['roles', '角色'], ['values', '价值观'], ['dreams', '梦想'], ['vision', '十年愿景'], ['res', '资源']],
}
const widths = [[1920, 1080], [1440, 900], [768, 900], [390, 844]]

test('capture prototype and React screens at fixed Tokyo date with equivalent demo data', async ({ browser, baseURL }) => {
  test.skip(!capture, 'Set PARITY_CAPTURE=1 to generate the comparison report')
  test.setTimeout(220_000)
  const output = resolve(process.env.PARITY_DIR ?? 'parity-results')
  await mkdir(output, { recursive: true })
  expect(createHash('sha256').update(await readFile(reference)).digest('hex')).toBe(createHash('sha256').update(await readFile(archive)).digest('hex'))
  const metrics = []
  for (const [width, height] of widths) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, timezoneId: 'Asia/Tokyo' })
    const archived = await context.newPage()
    const react = await context.newPage()
    for (const page of [archived, react]) await page.clock.setFixedTime(time)
    await Promise.all([archived.goto(prototype), react.goto(baseURL!)])
    await archived.locator('#demo').click()
    await react.getByRole('button', { name: '看示例' }).click()
    await react.getByRole('button', { name: '回到我的数据' }).waitFor()
    for (const theme of ['dark', 'light']) {
      if (theme === 'light') {
        await archived.locator('#theme').click()
        await react.getByRole('button', { name: '浅色版' }).click()
        await expect(react.locator('.app[data-theme=light]:visible')).toBeVisible()
      }
      for (const route of routes) {
        await Promise.all([
          archived.evaluate(value => { location.hash = value }, route),
          react.evaluate(value => { location.hash = value }, route),
        ])
        await archived.locator('#pg-' + route).waitFor({ state: 'visible' })
        await react.locator('.app:visible a[aria-current="page"][href="#' + route + '"]').waitFor()
        if (route === 'review') {
          for (const page of [archived, react]) {
            await page.bringToFront()
            await page.waitForFunction(() => Array.from(document.querySelectorAll('.big2,.review-live .review-number'))
              .some(node => node.getClientRects().length && node.textContent?.trim() === '105 分钟'))
          }
        }
        const views = tabs[route as keyof typeof tabs] ?? [['', '']]
        for (const [key, name] of views) {
          if (key) {
            await archived.locator('[data-' + (route === 'plan' ? 'pv' : 'vv') + '="' + key + '"]').click()
            await react.getByRole('button', { name, exact: true }).click()
          }
          const close = react.locator('.app:visible').getByRole('button', { name: '关闭保存提示' })
          if (await close.isVisible()) await close.click()
          await Promise.all([archived.mouse.move(1, 1), react.mouse.move(1, 1)])
          const stem = [width, theme, route, key].filter(Boolean).join('-')
          const measure = async (page: typeof react, kind: string) => {
            await page.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0) })
            await page.screenshot({ path: resolve(output, stem + '-' + kind + '.png'), fullPage: true, animations: 'disabled' })
            return page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight,
              headings: [...document.querySelectorAll('h1,h2,h3')].filter(el => el.getBoundingClientRect().width).slice(0, 14).map(el => el.textContent) }))
          }
          const [reference, app] = await Promise.all([measure(archived, 'prototype'), measure(react, 'react')])
          metrics.push({ stem, reference, app })
        }
      }
      await Promise.all([archived.evaluate(() => { location.hash = 'today' }), react.evaluate(() => { location.hash = 'today' })])
    }
    await context.close()
  }
  await writeFile(resolve(output, 'metrics.json'), JSON.stringify(metrics, null, 2))
  await writeFile(resolve(output, 'index.html'), '<!doctype html><meta charset="UTF-8"><title>Unfinished parity</title><style>body{background:#181824;color:#fff;font:16px system-ui}section div{display:flex;gap:12px}img{width:48%;object-fit:contain;object-position:top;border:1px solid #555}</style>' +
    metrics.map(({ stem }) => '<section><h2>' + stem + '</h2><div><img loading="lazy" src="' + stem + '-prototype.png"><img loading="lazy" src="' + stem + '-react.png"></div></section>').join(''))
})

test('capture the reference task and focus animation frames', async ({ page }) => {
  test.skip(!capture, 'Set PARITY_CAPTURE=1 to generate the comparison report')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.clock.install({ time })
  await page.goto(prototype)
  await page.locator('#demo').click()
  const output = resolve(process.env.PARITY_DIR ?? 'parity-results')
  await mkdir(output, { recursive: true })
  const task = page.locator('#tasks .chk').first()
  await task.hover()
  await page.mouse.down()
  await page.screenshot({ path: resolve(output, '1440-dark-prototype-task-pressed.png') })
  await page.mouse.up()
  await expect(page.locator('.task.pop')).toBeVisible()
  await expect(page.locator('.spark').first()).toBeVisible()
  await page.screenshot({ path: resolve(output, '1440-dark-prototype-task-completed.png') })
  const active = page.locator('#tasks .task:not(.done) .chk')
  for (let count = await active.count(); count > 0; count--) await active.first().click()
  await expect(page.locator('body')).toHaveClass(/party/)
  await page.clock.runFor(800)
  await page.screenshot({ path: resolve(output, '1440-dark-prototype-fireworks.png') })
  await page.locator('#theme').click()
  await page.mouse.click(1, 1)
  await page.clock.runFor(700)
  await page.screenshot({ path: resolve(output, '1440-light-prototype-fireworks.png') })
  await page.locator('#pstart').click()
  await expect(page.locator('body')).toHaveClass(/focusing/)
  await page.screenshot({ path: resolve(output, '1440-light-prototype-focus.png') })
})

test('record the public preview baseline', async ({ page, request }) => {
  test.skip(!capture, 'Set PARITY_CAPTURE=1 to generate the comparison report')
  await page.setViewportSize({ width: 390, height: 844 })
  const release = await request.get(preview + 'release.json')
  expect(release.ok()).toBeTruthy()
  await page.goto(preview)
  const output = resolve(process.env.PARITY_DIR ?? 'parity-results')
  await mkdir(output, { recursive: true })
  const links = await page.getByRole('navigation', { name: '页面' }).getByRole('link').allTextContents()
  await page.screenshot({ path: resolve(output, 'published-preview-baseline.png'), fullPage: true })
  const stable = await request.get('https://zhangzuyue.github.io/unfinished-life-os/')
  expect(stable.ok()).toBeTruthy()
  const productionSha256 = createHash('sha256').update(await stable.body()).digest('hex')
  await writeFile(resolve(output, 'published-preview-baseline.json'), JSON.stringify({ links, productionSha256, release: await release.json() }, null, 2))
})
