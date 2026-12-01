import { expect, test, type Page } from '@playwright/test'
import { start } from './helpers'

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
