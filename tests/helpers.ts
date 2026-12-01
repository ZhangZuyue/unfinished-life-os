import { expect, type Page, type TestInfo } from '@playwright/test'
import { resolve } from 'node:path'
export const testDate = '2026-12-01'
export const noon = '2026-12-01T12:00:00+09:00'
export async function start(page: Page, date = noon) {
  await page.clock.setFixedTime(new Date(date))
  await page.goto('/')
  await expect(page.getByRole('region', { name: '今日进度' })).toBeVisible()
}
export async function addTask(page: Page, title: string, fields: Record<string, string> = {}) {
  await page.getByRole('button', { name: '快速添加', exact: true }).click()
  const modal = page.getByRole('dialog', { name: '添加任务' })
  await modal.getByLabel('任务名称').fill(title)
  if (Object.keys(fields).length) await modal.getByText('更多任务设置', { exact: true }).click()
  for (const [label, value] of Object.entries(fields)) {
    const input = modal.getByLabel(label, { exact: true })
    const type = await input.evaluate(node => node.tagName)
    if (type === 'SELECT') await input.selectOption(value)
    else await input.fill(value)
  }
  await modal.getByRole('button', { name: '保存', exact: true }).click()
  await expect(modal).toBeHidden()
}
export async function loadFixture(page: Page, state: unknown) {
  await page.goto('/#settings')
  await page.getByLabel('选择 JSON 备份').setInputFiles({
    name: 'fixture.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ schemaVersion: 1, exportedAt: new Date().toISOString(), data: state })),
  })
  const dialog = page.getByRole('dialog', { name: '预览备份' })
  await dialog.getByRole('button', { name: '备份并替换' }).click()
  await expect(dialog).toBeHidden()
  await page.goto('/#today')
}



export async function captureEvidence(page: Page, testInfo: TestInfo, name: string, animations: 'allow' | 'disabled' = 'disabled') {
  const file = name + '.png'
  const path = process.env.UPDATE_VERIFICATION_IMAGES === '1' ? resolve('docs/verification', file) : testInfo.outputPath(file)
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await page.screenshot({ path, fullPage: true, animations })
  await testInfo.attach(name, { path, contentType: 'image/png' })
}
