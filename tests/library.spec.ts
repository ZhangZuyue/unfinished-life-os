import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import { emptyState, identity } from '../src/domain/model'
import { addTask, captureEvidence, loadFixture, start } from './helpers'

async function addPractice(page: Page, task: string) {
  await page.getByLabel('可关联的任务').selectOption({ label: task })
  await page.getByRole('button', { name: '加入实践行动' }).click()
}

test('Books articles and courses save at most three ordered practice actions across reload and backup restore', async ({ page }) => {
  await start(page)
  const fixture = emptyState()
  for (const title of ['实践甲', '实践乙', '实践丙', '实践丁']) fixture.tasks.push({
    ...identity(), title, status: 'open', priority: 0, minimumAction: '', notes: '', extraGoalIds: [],
  })
  await loadFixture(page, fixture)
  await page.goto('/#library')
  const resources = [['书籍', '写作手册'], ['文章', '练习文章'], ['课程', '会话课程']]
  for (const [kind, title] of resources) {
    await page.getByRole('button', { name: '添加资料' }).click()
    const dialog = page.getByRole('dialog', { name: '添加资料' })
    await dialog.getByLabel('资料名称').fill(title)
    await dialog.getByLabel('资料类型').selectOption(kind)
    await dialog.getByLabel('资料日期').fill('2026-11-30')
    await dialog.getByLabel('作者').fill('示例作者')
    for (const task of ['实践甲', '实践乙', '实践丙']) await addPractice(page, task)
    await expect(dialog.getByText('已关联 3 / 3 项。')).toBeVisible()
    await expect(dialog.getByLabel('可关联的任务')).toHaveCount(0)
    await dialog.getByRole('button', { name: '解除关联实践乙' }).click()
    await addPractice(page, '实践丁')
    await dialog.getByRole('button', { name: '上移实践丁' }).click()
    await dialog.getByRole('button', { name: '保存', exact: true }).click()
    await expect(dialog).toBeHidden()
  }
  await page.reload()
  for (const [kind, title] of resources) {
    await page.getByRole('button', { name: kind, exact: true }).click()
    const card = page.getByRole('region', { name: title })
    await expect(card.getByRole('listitem').locator('b')).toHaveText(['实践甲', '实践丁', '实践丙'])
    await expect(card.getByText(kind + ' · 示例作者 · 2026-11-30')).toBeVisible()
  }
  await page.goto('/#settings')
  const downloaded = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 JSON' }).click()
  const backup = JSON.parse(await readFile((await (await downloaded).path())!, 'utf8')).data
  const ids = [0, 3, 2].map(index => fixture.tasks[index].id)
  expect(backup.entries.map((entry: typeof fixture.entries[number]) => entry.taskIds)).toEqual([ids, ids, ids])
  const invalid = { ...backup, entries: [{ ...backup.entries[0], taskIds: fixture.tasks.map(task => task.id) }] }
  await page.getByLabel('选择 JSON 备份').setInputFiles({
    name: 'invalid-library.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ schemaVersion: 1, exportedAt: new Date().toISOString(), data: invalid })),
  })
  await expect(page.getByText('备份包含重复记录、无效关联或不一致的状态')).toBeVisible()
  await loadFixture(page, backup)
  await page.goto('/#library')
  for (const [, title] of resources) await expect(page.getByRole('region', { name: title }).getByRole('listitem').locator('b')).toHaveText(['实践甲', '实践丁', '实践丙'])
})


test('Library tracks full and minimum completion and only actual linked time', async ({ page }) => {
  await start(page)
  await addTask(page, '练读段落', { 预计分钟: '90', 最小行动: '先试一句', 最小行动预计分钟: '2' })
  await addTask(page, '归纳段落', { 预计分钟: '60' })
  await addTask(page, '单独练习', { 预计分钟: '30' })
  await page.goto('/#library')
  await page.getByRole('button', { name: '添加资料' }).click()
  await page.getByLabel('资料名称').fill('朗读训练')
  await addPractice(page, '练读段落')
  await addPractice(page, '归纳段落')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  const card = page.getByRole('region', { name: '朗读训练' })
  const action = (title: string) => card.getByRole('listitem').filter({ has: page.getByText(title, { exact: true }) })
  await expect(card.locator('dd')).toHaveText(['0 / 2 项', '无时长记录'])
  await card.getByRole('button', { name: '打开任务：归纳段落' }).click()
  await page.getByRole('button', { name: '记录实际投入' }).click()
  await page.getByLabel('实际分钟').fill('10')
  await page.getByLabel(/结束时间/).fill('2026-12-01T00:05')
  await page.getByRole('button', { name: '保存投入' }).click()
  await expect(card.locator('dd')).toHaveText(['0 / 2 项', '10 分钟'])
  await page.goto('/#today')
  const lowEnergy = page.getByRole('button', { name: '低', exact: true })
  await lowEnergy.click()
  await expect(lowEnergy).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '完成：练读段落', exact: true }).click()
  await expect(page.getByRole('button', { name: '撤销完成：练读段落', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '完成：归纳段落', exact: true }).click()
  await expect(page.getByRole('button', { name: '撤销完成：归纳段落', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '操作：单独练习' }).click()
  await page.getByRole('button', { name: '编辑任务' }).click()
  await page.getByRole('button', { name: '记录实际投入' }).click()
  await page.getByLabel('实际分钟').fill('8')
  await page.getByRole('button', { name: '保存投入' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.goto('/#library')
  await page.reload()
  await expect(card.locator('dd')).toHaveText(['1 / 2 项', '10 分钟'])
  await expect(action('练读段落')).toContainText('最小行动已完成')
  await expect(action('归纳段落')).toContainText('实际投入 10 分钟')
  await page.goto('/#today')
  await page.getByRole('button', { name: '撤销完成：归纳段落', exact: true }).click()
  await expect(page.getByRole('button', { name: '完成：归纳段落', exact: true })).toBeVisible()
  await page.goto('/#library')
  await expect(card.locator('dd')).toHaveText(['0 / 2 项', '10 分钟'])
  await card.getByRole('button', { name: '打开任务：归纳段落' }).click()
  await page.getByRole('button', { name: '归档任务' }).click()
  await page.getByRole('button', { name: '确认归档' }).click()
  await expect(action('归纳段落')).toContainText('已归档')
  await expect(card.locator('dd').last()).toHaveText('10 分钟')
})

test('Library cards and priority editing fit 320px and 375px touch viewports', async ({ browser }, testInfo) => {
  const context = await browser.newContext({ baseURL: 'http://127.0.0.1:4173', timezoneId: 'Asia/Tokyo', isMobile: true,
    hasTouch: true, viewport: { width: 375, height: 812 }, reducedMotion: 'reduce' })
  const page = await context.newPage()
  await start(page)
  const fixture = emptyState()
  fixture.settings.theme = 'light'
  const stamp = Date.parse('2026-12-01T09:00:00+09:00')
  const finished = { ...identity(stamp), title: '复听并归纳访谈录音', status: 'done' as const, minimumAction: '', priority: 0, extraGoalIds: [], notes: '' }
  const next = { ...finished, ...identity(stamp), status: 'open' as const, title: '写一段适合课堂复述的会话梗概并试着用自己的表达读出来' }
  fixture.tasks.push(finished, next)
  const item = { ...identity(stamp), title: '会话课程', kind: 'library' as const, category: '课程', author: '示例作者',
    url: '', description: '学完后用自己的表达复述。', rating: 4.5, metric: 0, resourceDate: '2026-11-30', taskIds: [finished.id, next.id] }
  fixture.entries.push(item, { ...item, ...identity(stamp), category: '文章', title: '另一篇具有较长名称且需要在窄屏占用两行的文章', taskIds: [] })
  fixture.timeLogs.push({ ...identity(stamp), taskId: finished.id, localDate: '2026-12-01', actualMinutes: 15,
    startAt: new Date(stamp).toISOString(), endAt: new Date(stamp + 900000).toISOString() })
  await loadFixture(page, fixture)
  await page.goto('/#library')
  const card = page.getByRole('region', { name: '会话课程', exact: true })
  await expect(card.locator('dd')).toHaveText(['1 / 2 项', '15 分钟'])
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 812 })
    const cards = await page.locator('.library-item').evaluateAll(nodes => nodes.map(node => ({
      x: node.getBoundingClientRect().x, scroll: node.scrollWidth, client: node.clientWidth,
    })))
    expect(cards).toHaveLength(2)
    expect(new Set(cards.map(box => box.x)).size).toBe(1)
    expect(cards.every(box => box.scroll <= box.client)).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  await card.getByRole('button', { name: '编辑资料' }).tap()
  const dialog = page.getByRole('dialog', { name: '编辑资料' })
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await dialog.getByRole('button', { name: '上移' + next.title }).tap()
  await dialog.getByRole('button', { name: '保存', exact: true }).tap()
  await expect(card.getByRole('listitem').locator('b')).toHaveText([next.title, finished.title])
  await page.setViewportSize({ width: 375, height: 812 })
  await page.reload()
  await expect(card.getByRole('listitem').locator('b')).toHaveText([next.title, finished.title])
  const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(audit.violations.map(violation => violation.id)).toEqual([])
  await captureEvidence(page, testInfo, 'library-mobile-375')
  await context.close()
})


test('Creating a practice task links it atomically and respects the last slot across tabs', async ({ page, context }) => {
  await start(page)
  const fixture = emptyState()
  for (const title of ['原有行动', '并发关联', '后备任务']) fixture.tasks.push({
    ...identity(), title, status: 'open', priority: 0, minimumAction: '', notes: '', extraGoalIds: [],
  })
  fixture.entries.push({ ...identity(), title: '实践课程', kind: 'library', category: '课程', author: '', description: '', url: '',
    rating: 0, metric: 0, taskIds: [fixture.tasks[0].id] })
  await loadFixture(page, fixture)
  await page.goto('/#library')
  const card = page.getByRole('region', { name: '实践课程' })
  await card.getByRole('button', { name: '新建实践行动' }).click()
  await page.getByLabel('任务名称').fill('从资料新建')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(card.getByRole('listitem').locator('b')).toHaveText(['原有行动', '从资料新建'])
  await page.reload()
  await expect(card.getByRole('listitem').locator('b')).toHaveText(['原有行动', '从资料新建'])

  await card.getByRole('button', { name: '新建实践行动' }).click()
  const pending = page.getByRole('dialog', { name: '添加任务' })
  await pending.getByLabel('任务名称').fill('不应遗留的任务')
  const peer = await context.newPage()
  await start(peer)
  await peer.goto('/#library')
  await peer.getByRole('button', { name: '编辑资料' }).click()
  await addPractice(peer, '并发关联')
  await peer.getByRole('button', { name: '保存', exact: true }).click()
  await expect(peer.getByRole('region', { name: '实践课程' }).getByRole('listitem')).toHaveCount(3)
  await pending.getByRole('button', { name: '保存', exact: true }).click()
  await expect(pending.getByRole('alert')).toHaveText('一份资料最多关联三项优先实践行动')
  await pending.getByRole('button', { name: '关闭', exact: true }).click()
  await page.reload()
  await expect(card.getByRole('listitem').locator('b')).toHaveText(['原有行动', '从资料新建', '并发关联'])
  await expect(card.getByRole('button', { name: '新建实践行动' })).toHaveCount(0)
  await page.goto('/#plan')
  const backlog = page.getByRole('region', { name: '待安排任务' })
  await expect(backlog.getByText('从资料新建')).toBeVisible()
  await expect(backlog.getByText('不应遗留的任务')).toHaveCount(0)
  await peer.close()
})
