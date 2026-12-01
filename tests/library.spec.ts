import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { emptyState, identity } from '../src/domain/model'
import { loadFixture, start } from './helpers'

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
    await expect(card.getByRole('listitem')).toHaveText(['实践甲', '实践丁', '实践丙'])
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
  for (const [, title] of resources) await expect(page.getByRole('region', { name: title }).getByRole('listitem')).toHaveText(['实践甲', '实践丁', '实践丙'])
})
