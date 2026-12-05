import { expect, type Page } from '@playwright/test'

export async function importPrototype(page: Page) {
  await page.getByRole('link', { name: '设置', exact: true }).click()
  await page.getByLabel('选择 JSON 备份').setInputFiles('tests/fixtures/prototype-v1.json')
  await page.getByRole('button', { name: '确认替换并导入' }).click()
  await expect(page.getByText('已导入 v1 备份')).toBeVisible()
  await page.getByRole('link', { name: '今日', exact: true }).click()
}
