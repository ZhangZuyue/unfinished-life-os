import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

async function go(page: Page, label: string) {
  await page.getByRole('link', { name: label, exact: true }).click()
}

async function importSample(page: Page) {
  await page.goto('/#settings')
  await page.getByLabel('选择 JSON 备份').setInputFiles('src/prototypeSample.json')
  await page.getByRole('button', { name: '确认替换并导入' }).click()
  await expect(page.getByText('已导入 v1 备份')).toBeVisible()
}

async function backup(page: Page) {
  await go(page, '设置')
  const event = page.waitForEvent('download')
  await page.getByRole('button', { name: '下载完整备份' }).click()
  return JSON.parse(await readFile(await (await event).path(), 'utf8')).rows
}

async function undo(page: Page) {
  await page.locator('.app:visible').getByRole('button', { name: '撤销保存', exact: true }).click()
  await expect(page.locator('.app:visible').getByText('已撤销保存', { exact: true })).toBeVisible()
}

test('role rename undo across pages restores IDs, labels and persistence', async ({ page }) => {
  await importSample(page)
  const original = await backup(page)
  await go(page, '愿景')
  await page.getByRole('button', { name: '编辑语言学习者' }).click()
  await page.getByLabel('名称', { exact: true }).fill('外语计划')
  await page.getByRole('dialog').getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByRole('heading', { name: '外语计划' })).toBeVisible()
  await go(page, '项目')
  const project = page.getByRole('region', { name: '日语口语', exact: true })
  await expect(project).toContainText('外语计划')
  await undo(page)
  await expect(project).toContainText('语言学习者')
  await page.reload()
  await expect(project).toContainText('语言学习者')
  const restored = await backup(page)
  for (const table of ['roles', 'projects', 'habits', 'goals', 'vision', 'reviews']) {
    expect(restored[table], table).toEqual(original[table])
  }
})

test('project, habit and weekly task edits restore their linked rows after reload', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T01:00:00Z'))
  await importSample(page)
  const original = await backup(page)
  await go(page, '项目')
  await page.getByRole('region', { name: '日语口语', exact: true }).getByRole('button', { name: '编辑' }).click()
  await page.getByLabel('项目名称').fill('临时项目名')
  await page.getByRole('button', { name: '保存项目' }).click()
  await expect(page.getByRole('heading', { name: '临时项目名' })).toBeVisible()
  await undo(page)
  await go(page, '习惯')
  await page.getByRole('region', { name: '日语练习', exact: true }).getByRole('button', { name: '编辑' }).click()
  await page.getByLabel('关联项目').selectOption({ label: '电子琴' })
  await page.getByRole('button', { name: '保存习惯' }).click()
  await expect(page.getByRole('region', { name: '日语练习', exact: true })).toContainText('电子琴')
  await undo(page)
  await go(page, '计划')
  await page.getByLabel('移动「散步」').selectOption('edit')
  await page.getByRole('dialog').getByLabel('所属项目').selectOption({ label: '电子琴' })
  await page.getByRole('dialog').getByLabel('关联习惯').selectOption({ label: '电子琴' })
  await page.getByRole('dialog').getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByRole('article', { name: '散步', exact: true })).toContainText('电子琴')
  await undo(page)
  await page.reload()
  await expect(page.getByRole('article', { name: '散步', exact: true })).toContainText('体能训练')
  const restored = await backup(page)
  for (const table of ['projects', 'habits', 'tasks', 'habitLogs', 'sessions']) {
    expect(restored[table], table).toEqual(original[table])
  }
})

test('theme and review draft edits undo a whole typing session and persist', async ({ page }) => {
  await page.goto('/#plan')
  const theme = page.getByLabel('周主题', { exact: true })
  await theme.pressSequentially('new theme')
  await expect(page.getByText('周主题已保存')).toBeVisible()
  await undo(page)
  await expect(theme).toHaveValue('')
  await page.reload()
  await expect(theme).toHaveValue('')
  await go(page, '复盘')
  const answer = page.getByLabel('做了什么', { exact: true })
  await answer.pressSequentially('example draft')
  await expect(page.getByText('草稿已保存')).toBeVisible()
  await undo(page)
  await expect(answer).toHaveValue('')
  await page.reload()
  await expect(answer).toHaveValue('')
})
