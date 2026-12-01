import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'
import type { State } from '../src/domain/model'
import { captureEvidence, loadFixture, start } from './helpers'

async function captureFromToday(page: Page, fields: { title?: string; description?: string; url?: string }) {
  await page.goto('/#today')
  await page.getByRole('link', { name: '快速记录' }).click()
  const dialog = page.getByRole('dialog', { name: '添加记录' })
  if (fields.title) await dialog.getByLabel('名称', { exact: true }).fill(fields.title)
  if (fields.description) await dialog.getByLabel('内容', { exact: true }).fill(fields.description)
  if (fields.url) await dialog.getByLabel('链接', { exact: true }).fill(fields.url)
  await dialog.getByRole('button', { name: '保存', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(/#inbox$/)
}

test('Quick inbox capture accepts ideas and links and preserves the first version', async ({ page }) => {
  await start(page)
  await captureFromToday(page, { description: '练习录音复述\n下次尝试两分钟。' })
  await captureFromToday(page, { url: 'https://example.com/reading?q=ideas' })
  await captureFromToday(page, { title: 'https://example.org/class#week-2' })
  await page.reload()
  await expect(page.getByText('练习录音复述', { exact: true })).toBeVisible()
  await expect(page.getByText('下次尝试两分钟。', { exact: false })).toBeVisible()
  await expect(page.locator('a[href="https://example.com/reading?q=ideas"]')).toBeVisible()
  await expect(page.locator('a[href="https://example.org/class#week-2"]')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  const idea = page.getByRole('listitem').filter({ has: page.getByText('练习录音复述', { exact: true }) })
  await idea.getByRole('button', { name: '编辑' }).click()
  await page.getByLabel('名称', { exact: true }).fill('复述计划')
  await page.getByLabel('内容', { exact: true }).fill('改为先做一分钟。')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '编辑记录' })).toBeHidden()
  await page.reload()
  const edited = page.getByRole('listitem').filter({ has: page.getByText('复述计划', { exact: true }) })
  await expect(edited.getByText('改为先做一分钟。')).toBeVisible()
  await edited.getByText('首次记录', { exact: true }).click()
  await expect(edited.getByText('下次尝试两分钟。', { exact: false })).toBeVisible()

  await page.getByRole('button', { name: '添加记录' }).click()
  const dialog = page.getByRole('dialog', { name: '添加记录' })
  await dialog.getByRole('button', { name: '保存', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText('请填写想法或链接')
  await dialog.getByLabel('链接', { exact: true }).fill('ftp://example.com/somewhere')
  await dialog.getByRole('button', { name: '保存', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText('请输入有效的 HTTP 或 HTTPS 链接')
})


test('All four inbox conversions preserve the source and typed history across backup restore', async ({ page }) => {
  await start(page)
  const targets = [['任务', '拆解练习'], ['项目', '学习计划'], ['梦想', '参加演出'], ['资料', '访谈参考']] as const
  for (const [kind, title] of targets) {
    await captureFromToday(page, { title, description: title + '的原始记录', url: 'https://example.org/' + encodeURIComponent(title) })
    if (kind === '资料') {
      await page.getByRole('listitem').filter({ has: page.getByText(title, { exact: true }) }).getByRole('button', { name: '编辑' }).click()
      const dialog = page.getByRole('dialog', { name: '编辑记录' })
      await dialog.getByLabel('内容', { exact: true }).fill('转换前补充的问题。')
      await dialog.getByRole('button', { name: '保存', exact: true }).click()
      await expect(dialog).toBeHidden()
    }
    await page.getByRole('button', { name: '转为' + kind, exact: true }).click()
    await expect(page.getByText('暂无待分类的记录。')).toBeVisible()
  }

  await page.reload()
  await page.getByRole('button', { name: '转换记录', exact: true }).click()
  const history = page.getByRole('region', { name: '转换记录', exact: true })
  await expect(history.getByRole('listitem')).toHaveCount(4)
  for (const [kind, title] of targets) {
    const row = history.getByRole('listitem').filter({ has: page.getByText(title, { exact: true }) })
    await expect(row.getByText('转为' + kind)).toBeVisible()
    await expect(row.locator('time')).toHaveAttribute('datetime', '2026-12-01T03:00:00.000Z')
    await expect(row.locator('a').first()).toHaveAttribute('href', 'https://example.org/' + encodeURIComponent(title))
  }
  await history.getByRole('link', { name: '打开资料库' }).click()
  const resource = page.getByRole('region', { name: '访谈参考' })
  await resource.getByRole('button', { name: '编辑资料' }).click()
  await page.getByLabel('资料名称').fill('已整理的访谈参考')
  await page.getByLabel('摘要与笔记').fill('下游独立笔记')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.goto('/#inbox')
  await page.getByRole('button', { name: '转换记录', exact: true }).click()
  const resourceSource = history.getByRole('listitem').filter({ has: page.getByText('访谈参考', { exact: true }) })
  await expect(resourceSource.getByText('转换前补充的问题。')).toBeVisible()
  await expect(resourceSource.getByText('目标 · 已整理的访谈参考')).toBeVisible()
  await resourceSource.getByText('首次记录', { exact: true }).click()
  await expect(resourceSource.getByText('访谈参考的原始记录')).toBeVisible()
  await expect(resourceSource.getByText('下游独立笔记')).toHaveCount(0)

  await page.goto('/#settings')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 JSON' }).click()
  const backup: State = JSON.parse(await readFile((await (await download).path())!, 'utf8')).data
  const archived = backup.entries.filter(entry => entry.kind === 'inbox')
  expect(archived.map(entry => entry.inboxConversion?.kind)).toEqual(['task', 'project', 'dream', 'library'])
  expect(backup.tasks[0].notes).toContain('https://example.org/')
  expect(backup.projects[0].notes).toContain('https://example.org/')
  expect(backup.vision[0].description).toContain('https://example.org/')
  expect(backup.entries.find(entry => entry.kind === 'library')?.url).toBe('https://example.org/' + encodeURIComponent('访谈参考'))

  const first = archived[0]
  const foreign = { ...backup, entries: backup.entries.map(entry => entry.id === first.id
    ? { ...entry, convertedEntityId: backup.projects[0].id } : entry) }
  await page.getByLabel('选择 JSON 备份').setInputFiles({
    name: 'invalid-conversion.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ schemaVersion: 1, exportedAt: new Date().toISOString(), data: foreign })),
  })
  await expect(page.getByText('备份包含重复记录、无效关联或不一致的状态')).toBeVisible()

  // Older backups recorded only the target ID and the archive time.
  delete first.inboxOriginal
  delete first.inboxConversion
  await loadFixture(page, backup)
  await page.goto('/#inbox')
  await page.getByRole('button', { name: '转换记录', exact: true }).click()
  await expect(history.getByRole('listitem')).toHaveCount(4)
  await expect(history.getByRole('listitem').filter({ has: page.getByText('拆解练习', { exact: true }) })).toContainText('转为任务')
  await expect(resourceSource.getByText('转换前补充的问题。')).toBeVisible()
})

test('Concurrent classification saves one destination and keeps manual archive separate', async ({ page, context }) => {
  await start(page)
  await captureFromToday(page, { title: '可以归档的想法', description: '仍需保留文字' })
  await page.getByRole('button', { name: '归档', exact: true }).click()
  await expect(page.getByText('暂无待分类的记录。')).toBeVisible()
  await page.getByRole('button', { name: '归档记录', exact: true }).click()
  const archived = page.getByRole('region', { name: '归档记录', exact: true })
  await expect(archived.getByText('仍需保留文字')).toBeVisible()
  await archived.getByRole('button', { name: '恢复' }).click()
  await page.getByRole('button', { name: '待分类', exact: true }).click()
  await expect(page.getByText('可以归档的想法')).toBeVisible()

  const peer = await context.newPage()
  await start(peer)
  await peer.goto('/#inbox')
  const actions = await Promise.all([
    page.getByRole('button', { name: '转为任务' }).elementHandle(),
    peer.getByRole('button', { name: '转为项目' }).elementHandle(),
  ])
  await Promise.all(actions.map(action => action.evaluate(node => {
    if (node.isConnected) (node as HTMLButtonElement).click()
  })))
  await expect(page.getByText('暂无待分类的记录。')).toBeVisible()
  await page.getByRole('button', { name: '转换记录', exact: true }).click()
  await expect(page.getByRole('region', { name: '转换记录', exact: true }).getByRole('listitem')).toHaveCount(1)
  await page.goto('/#settings')
  const downloaded = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 JSON' }).click()
  const backup: State = JSON.parse(await readFile((await (await downloaded).path())!, 'utf8')).data
  expect(backup.tasks.length + backup.projects.length).toBe(1)
  expect(backup.entries[0].inboxConversion?.source.description).toBe('仍需保留文字')
  await peer.close()
})


test('Inbox capture and conversion history fit 320px and 375px touch viewports', async ({ browser }, testInfo) => {
  const context = await browser.newContext({ baseURL: 'http://127.0.0.1:4173', timezoneId: 'Asia/Tokyo', isMobile: true,
    hasTouch: true, viewport: { width: 375, height: 812 }, colorScheme: 'dark', reducedMotion: 'reduce' })
  const page = await context.newPage()
  await start(page)
  await page.getByRole('link', { name: '快速记录' }).tap()
  const dialog = page.getByRole('dialog', { name: '添加记录' })
  const title = '收集这篇关于如何安排日常练习的长文章并挑选可在本周试做的一个步骤'
  const url = 'https://example.org/reading/' + 'very-long-path'.repeat(12) + '?ref=local'
  await dialog.getByLabel('名称', { exact: true }).fill(title)
  await dialog.getByLabel('链接', { exact: true }).fill(url)
  await dialog.getByLabel('内容', { exact: true }).fill('先提炼一个动作，再决定是否需要安排任务。')
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 812 })
    expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  }
  await dialog.getByRole('button', { name: '保存', exact: true }).tap()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(/#inbox$/)
  await expect(page.getByText(title, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '转为资料', exact: true }).tap()
  await expect(page.getByText('暂无待分类的记录。')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: '转换记录', exact: true }).tap()
  const history = page.getByRole('region', { name: '转换记录', exact: true })
  await expect(history.getByText(title, { exact: true })).toBeVisible()
  await expect(history.getByRole('link', { name: '打开链接', exact: true })).toHaveAttribute('href', url)
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 812 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    expect(await history.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  }
  const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(audit.violations.map(violation => violation.id)).toEqual([])
  await captureEvidence(page, testInfo, 'inbox-mobile-375')
  await context.close()
})
