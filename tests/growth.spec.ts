import { expect, test } from '@playwright/test'
import { emptyState, identity } from '../src/domain/model'
import { addTask, loadFixture, start } from './helpers'

test('Skill practice counts actual linked logs once and keeps legacy minutes separate', async ({ page }) => {
  await start(page)
  const fixture = emptyState()
  const end = Date.parse('2026-12-01T01:00:00+09:00')
  const practice = { ...identity(end), title: '归档练习任务', status: 'done' as const, notes: '', minimumAction: '', priority: 0,
    extraGoalIds: [], estimateMinutes: 300, archivedAt: new Date(end).toISOString() }
  const estimate = { ...practice, ...identity(end), title: '仅估时任务', archivedAt: undefined }
  fixture.tasks.push(practice, estimate)
  fixture.entries.push({ ...identity(end), kind: 'growth', title: '听写技能', category: '', description: '旧成果笔记',
    url: '', author: '', rating: 0, metric: 600, taskIds: [practice.id, practice.id, estimate.id] })
  const midnight = Date.parse('2026-12-01T00:00:00+09:00')
  const started = midnight - 300000, deadline = midnight + 600000
  const session = { ...identity(started), label: '听写专注', taskId: practice.id, status: 'completed' as const, plannedSeconds: 900,
    segments: [{ start: started, end: deadline }], localDate: '2026-11-30', timezone: 'Asia/Tokyo', endedAt: new Date(deadline).toISOString() }
  fixture.focus.push(session)
  function log(localDate: string, start: number, end: number, taskId?: string, focusSessionId?: string) {
    fixture.timeLogs.push({ ...identity(end), localDate, taskId, focusSessionId, actualMinutes: (end - start) / 60000,
      startAt: new Date(start).toISOString(), endAt: new Date(end).toISOString() })
  }
  log('2026-11-30', started, midnight, practice.id, session.id)
  log('2026-12-01', midnight, deadline, practice.id, session.id)
  log('2026-12-01', end, end + 720000, practice.id)
  log('2026-12-01', end, end + 3600000)
  log('2026-12-08', end + 604800000, end + 608400000, practice.id)
  await loadFixture(page, fixture)
  await page.goto('/#growth')
  const skill = page.getByRole('region', { name: '听写技能' })
  await expect(skill.getByText('27 分钟', { exact: true })).toBeVisible()
  await expect(skill.getByText('3 条', { exact: true })).toBeVisible()
  await expect(skill.getByText('早期手填累计 600 分钟，单独保留。')).toBeVisible()
  await expect(skill.getByText('旧成果笔记')).toBeVisible()
  await expect(skill.locator('[data-date="2026-11-30"]')).toContainText('5 分钟')
  await expect(skill.locator('[data-date="2026-12-01"]')).toContainText('22 分钟')
  await expect(skill.locator('[data-date="2026-11-29"]')).toContainText('无记录')
  await skill.getByRole('button', { name: '编辑技能' }).click()
  await expect(page.getByLabel('归档练习任务（已归档）')).toBeChecked()
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await page.reload()
  await expect(skill.getByText('27 分钟', { exact: true })).toBeVisible()
})

test('New skills reflect actual task investments made through Today', async ({ page }) => {
  await start(page)
  await addTask(page, '跟读练习', { 预计分钟: '45' })
  await page.goto('/#growth')
  await page.getByRole('button', { name: '添加技能' }).click()
  await page.getByLabel('技能名称').fill('发音')
  await page.getByLabel('跟读练习').check()
  await page.getByRole('button', { name: '保存', exact: true }).click()
  const skill = page.getByRole('region', { name: '发音' })
  await expect(skill.getByText('暂无记录')).toBeVisible()
  await page.goto('/#today')
  await page.getByRole('button', { name: '操作：跟读练习' }).click()
  await page.getByRole('button', { name: '编辑任务' }).click()
  await page.getByRole('button', { name: '记录实际投入' }).click()
  await page.getByLabel('实际分钟').fill('6')
  await page.getByRole('button', { name: '保存投入' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.goto('/#growth')
  await expect(skill.locator('dd').first()).toHaveText('6 分钟')
  await expect(skill.getByText('1 条', { exact: true })).toBeVisible()
})
