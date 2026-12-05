import { expect, test, type Page } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

test('capture matching empty states, dialogs and interactive controls', async ({ browser, baseURL }) => {
  test.skip(process.env.PARITY_CAPTURE !== '1', 'Set PARITY_CAPTURE=1 to save interaction states')
  test.setTimeout(90_000)
  const output = resolve(process.env.PARITY_DIR ?? 'parity-results')
  const original = pathToFileURL(resolve(process.env.PARITY_REFERENCE_FILE ?? 'reference/latest/unfinished-today-v2.html')).href
  const names: string[] = []
  await mkdir(output, { recursive: true })
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1, timezoneId: 'Asia/Tokyo' })
    const [archived, app] = await Promise.all([context.newPage(), context.newPage()])
    for (const page of [archived, app]) await page.clock.setFixedTime(new Date('2026-12-02T01:00:00Z'))
    await Promise.all([archived.goto(original), app.goto(baseURL!)])
    async function route(name: string) {
      for (const page of [archived, app]) await page.evaluate(route => { location.hash = route }, name)
      await archived.locator('#pg-' + name).waitFor({ state: 'visible' })
      await app.locator('.app:visible a[aria-current=page][href="#' + name + '"]').waitFor()
    }
    async function pair(state: string, fullPage = true) {
      names.push(width + '-' + state)
      const shoot = async (page: Page, suffix: string) => {
        await page.evaluate(() => document.fonts.ready.then(() => undefined))
        await page.screenshot({ path: resolve(output, width + '-' + state + '-' + suffix + '.png'), fullPage, animations: 'disabled' })
      }
      await Promise.all([shoot(archived, 'prototype'), shoot(app, 'react')])
    }
    for (const name of ['today', 'projects', 'habits', 'plan', 'vision', 'review', 'settings']) {
      await route(name)
      await pair('empty-' + name)
    }
    await route('today')
    await archived.locator('#fab').click()
    await app.getByRole('button', { name: '快速添加', exact: true }).click()
    await pair('quick-add-task', false)
    await archived.locator('#qtabs [data-k=project]').click()
    await app.getByRole('dialog').getByRole('button', { name: '项目', exact: true }).click()
    await pair('quick-add-project', false)
    await archived.locator('#qtabs [data-k=habit]').click()
    await app.getByRole('dialog').getByRole('button', { name: '习惯', exact: true }).click()
    await pair('quick-add-habit', false)
    await archived.keyboard.press('Escape')
    await app.keyboard.press('Escape')
    await archived.locator('#demo').click()
    await app.getByRole('button', { name: '看示例', exact: true }).click()
    await app.getByRole('button', { name: '回到我的数据' }).waitFor()
    await route('vision')
    await archived.locator('#vt [data-vv=vision]').click()
    await app.getByRole('button', { name: '十年愿景', exact: true }).click()
    await archived.locator('.vc.has').first().hover()
    const filled = app.locator('.vision-cell[data-filled=true]').first()
    await filled.hover()
    await pair('vision-hover')
    await archived.locator('.vc.has').first().focus()
    await filled.focus()
    await archived.keyboard.press('ArrowLeft')
    await app.keyboard.press('ArrowLeft')
    await pair('vision-focus')
    await archived.locator('.vc.has').first().click()
    await filled.click()
    await pair('edit-vision', false)
    await archived.keyboard.press('Escape')
    await app.keyboard.press('Escape')
    await route('today')
    await archived.locator('#tasks .chk').first().click()
    await app.getByRole('checkbox', { name: '日语口语：练一个日常话题' }).click()
    await expect(app.getByRole('button', { name: '撤销', exact: true })).toBeVisible()
    await pair('task-toast', false)
    await context.close()
  }
  await writeFile(resolve(output, 'states.html'), '<!doctype html><meta charset="utf-8"><title>Interaction states</title>' +
    '<style>body{background:#181824;color:#fff;font:16px system-ui}img{width:48%;vertical-align:top}</style>' +
    names.map(name => '<h2>' + name + '</h2><img loading="lazy" src="' + name + '-prototype.png"><img loading="lazy" src="' + name + '-react.png">').join(''))
})
