import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { loadFixture, start } from './helpers'

async function reflect(page: Page, text: string) {
  await page.getByRole('button', { name: /^(写|编辑)一句话回顾$/ }).click()
  await page.getByLabel('今天想记住什么').fill(text)
  await page.getByRole('button', { name: '保存回顾' }).click()
  await expect(page.getByText('已保存回顾', { exact: true })).toBeVisible()
}

test('Daily reflection persists by Tokyo day and survives a JSON round trip', async ({ page }) => {
  await start(page, '2026-12-01T23:59:30+09:00')
  await reflect(page, '今天完成了一步')
  await page.reload()
  await page.getByRole('button', { name: '编辑一句话回顾' }).click()
  await expect(page.getByLabel('今天想记住什么')).toHaveValue('今天完成了一步')
  await page.getByRole('button', { name: '关闭', exact: true }).click()
  await reflect(page, '今天完成了两步')
  await page.clock.setFixedTime(new Date('2026-12-02T00:00:15+09:00'))
  await page.reload()
  await expect(page.getByRole('button', { name: '写一句话回顾' })).toBeVisible()
  await reflect(page, '新的日期')
  await page.goto('/#settings')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 JSON' }).click()
  const data = JSON.parse(await readFile((await (await download).path())!, 'utf8')).data
  expect(data.dailyReflections.map(({ localDate, text }: { localDate: string; text: string }) => [localDate, text])).toEqual([
    ['2026-12-01', '今天完成了两步'], ['2026-12-02', '新的日期'],
  ])
  await loadFixture(page, data)
  await page.getByRole('button', { name: '编辑一句话回顾' }).click()
  await expect(page.getByLabel('今天想记住什么')).toHaveValue('新的日期')
  await page.getByRole('button', { name: '清除回顾', exact: true }).click()
  await page.getByRole('button', { name: '确认清除' }).click()
  await expect(page.getByRole('button', { name: '写一句话回顾' })).toBeVisible()
})


test('Review snapshots keep the original daily reflection after edits', async ({ page }) => {
  await start(page)
  await reflect(page, '保存前的一句话')
  await page.goto('/#review/week/2026-12-01')
  const notes = page.getByRole('region', { name: '每日回顾' })
  await expect(notes.getByText('保存前的一句话')).toBeVisible()
  await page.getByRole('button', { name: '保存复盘快照' }).click()
  await expect(page.getByRole('region', { name: '已保存快照' })).toBeVisible()
  await page.goto('/#today')
  await reflect(page, '后来编辑的一句话')
  await page.goto('/#review/week/2026-12-01')
  await expect(notes.getByText('保存前的一句话')).toBeVisible()
  await expect(notes.getByText('后来编辑的一句话')).toHaveCount(0)
  await page.getByRole('button', { name: '查看实时统计' }).click()
  await expect(notes.getByText('后来编辑的一句话')).toBeVisible()
  await page.getByRole('button', { name: '月', exact: true }).click()
  await expect(notes.getByText('后来编辑的一句话')).toBeVisible()
  await page.getByRole('button', { name: '上一周期' }).click()
  await expect(notes).toHaveCount(0)
})
