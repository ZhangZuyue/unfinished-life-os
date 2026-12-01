import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import { emptyState, identity } from '../src/domain/model'
import { addTask, captureEvidence, loadFixture, start } from './helpers'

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
  fixture.timeLogs.at(-1)!.skillId = fixture.entries[0].id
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


test('Dated skill outcomes and milestones survive edits, reload and backup restore', async ({ page }) => {
  await start(page)
  await addTask(page, '录音任务')
  await page.goto('/#growth')
  await page.getByRole('button', { name: '添加技能' }).click()
  await page.getByLabel('技能名称').fill('朗读')
  await page.getByRole('button', { name: '保存', exact: true }).click()

  await page.getByRole('button', { name: '添加成果' }).click()
  await page.getByLabel('成果名称').fill('完成第一段录音')
  await page.getByLabel('成果日期').fill('2026-11-30')
  await page.getByLabel('关联任务（可选）').selectOption({ label: '录音任务' })
  await page.getByLabel('说明').fill('保留了原音并复听')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  const results = page.getByRole('region', { name: '成果', exact: true })
  await expect(results.getByText('完成第一段录音')).toBeVisible()
  await expect(results.getByText('关联任务 · 录音任务')).toBeVisible()
  await expect(results.locator('time')).toHaveText('2026-11-30')

  await page.getByRole('button', { name: '添加里程碑' }).click()
  await page.getByLabel('里程碑名称').fill('一段无停顿录音')
  await page.getByLabel('目标日期').fill('2026-12-10')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  const milestones = page.getByRole('region', { name: '里程碑', exact: true })
  await expect(milestones.getByText('待达成', { exact: true })).toBeVisible()
  await milestones.getByRole('button', { name: '标为达成' }).click()
  await expect(milestones.getByText('达成于 2026-12-01')).toBeVisible()
  await expect(milestones.getByText('目标 2026-12-10')).toBeVisible()
  await page.reload()
  await expect(milestones.getByText('1 / 1 已达成')).toBeVisible()
  await milestones.getByRole('button', { name: '撤销达成' }).click()
  await expect(milestones.getByText('待达成', { exact: true })).toBeVisible()
  await milestones.getByRole('button', { name: '标为达成' }).click()
  await expect(milestones.getByText('达成于 2026-12-01')).toBeVisible()

  await results.getByRole('button', { name: '编辑完成第一段录音' }).click()
  await page.getByRole('button', { name: '归档记录' }).click()
  await expect(results.getByText('暂无成果。')).toBeVisible()
  await page.getByText('归档成果与里程碑（1）').click()
  await page.getByRole('button', { name: '恢复完成第一段录音' }).click()
  await expect(results.getByText('保留了原音并复听')).toBeVisible()

  await page.goto('/#settings')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 JSON' }).click()
  const backup = JSON.parse(await readFile((await (await download).path())!, 'utf8')).data
  expect(backup.growthEvidence).toHaveLength(2)
  const invalidBackup = { ...backup, growthEvidence: [{ ...backup.growthEvidence[0], skillId: crypto.randomUUID() }] }
  await page.getByLabel('选择 JSON 备份').setInputFiles({
    name: 'invalid-growth.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ schemaVersion: 1, exportedAt: new Date().toISOString(), data: invalidBackup })),
  })
  await expect(page.getByText('备份包含重复记录、无效关联或不一致的状态')).toBeVisible()
  await loadFixture(page, backup)
  await page.goto('/#growth')
  await expect(results.getByText('完成第一段录音')).toBeVisible()
  await expect(milestones.getByText('达成于 2026-12-01')).toBeVisible()
})

test('Skill growth fits 320px and 375px touch layouts with accessible milestone controls', async ({ browser }, testInfo) => {
  const context = await browser.newContext({ baseURL: 'http://127.0.0.1:4173', timezoneId: 'Asia/Tokyo',
    isMobile: true, hasTouch: true, viewport: { width: 375, height: 812 }, reducedMotion: 'reduce' })
  const page = await context.newPage()
  await start(page)
  const fixture = emptyState()
  fixture.settings.theme = 'light'
  const stamp = Date.parse('2026-12-01T09:00:00+09:00')
  const task = { ...identity(stamp), title: '会话录音练习', status: 'open' as const, notes: '', minimumAction: '', priority: 0, extraGoalIds: [] }
  fixture.tasks.push(task)
  const skill = { ...identity(stamp), kind: 'growth' as const, title: '日语会话', category: '', description: '复听录音，记录可以改善的地方。',
    url: '', author: '', rating: 0, metric: 0, taskIds: [task.id] }
  fixture.entries.push(skill, { ...skill, ...identity(stamp), title: '另一个名称特别长且需要自动换行才能完整展示的技能记录', taskIds: [] })
  fixture.timeLogs.push({ ...identity(stamp), localDate: '2026-12-01', taskId: task.id, actualMinutes: 20,
    startAt: new Date(stamp).toISOString(), endAt: new Date(stamp + 1200000).toISOString() })
  fixture.growthEvidence.push(
    { ...identity(stamp), kind: 'result', skillId: skill.id, title: '首次完成三分钟对话', description: '复听录音确认能够表达主要观点。',
      taskId: task.id, achievedOn: '2026-11-30' },
    { ...identity(stamp), kind: 'milestone', skillId: skill.id, title: '完成与陌生伙伴的一次完整会话', description: '会后写下两个应继续练习的表达。',
      targetDate: '2026-12-15' },
  )
  await loadFixture(page, fixture)
  await page.goto('/#growth')
  const card = page.getByRole('region', { name: '日语会话', exact: true })
  await expect(card.locator('dd').first()).toHaveText('20 分钟')
  await card.getByRole('button', { name: '标为达成' }).tap()
  await expect(card.getByText('达成于 2026-12-01')).toBeVisible()
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 812 })
    const boxes = await page.locator('.growth-skill').evaluateAll(nodes => nodes.map(node => ({
      x: node.getBoundingClientRect().x, scroll: node.scrollWidth, client: node.clientWidth,
    })))
    expect(boxes).toHaveLength(2)
    expect(new Set(boxes.map(box => box.x)).size).toBe(1)
    expect(boxes.every(box => box.scroll <= box.client)).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  await page.setViewportSize({ width: 375, height: 812 })
  const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(audit.violations.map(violation => violation.id)).toEqual([])
  await page.reload()
  await expect(card.getByText('达成于 2026-12-01')).toBeVisible()
  await captureEvidence(page, testInfo, 'growth-mobile-375')
  await context.close()
})


test('Standalone skill practice validates past time and splits across Tokyo midnight', async ({ page }) => {
  await start(page)
  await page.goto('/#growth')
  await page.getByRole('button', { name: '添加技能' }).click()
  await page.getByLabel('技能名称').fill('独立速写')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  const skill = page.getByRole('region', { name: '独立速写' })
  await skill.getByRole('button', { name: '记录练习' }).click()
  await page.getByLabel('实际分钟').fill('10')
  await page.getByLabel(/结束时间/).fill('2026-12-02T00:05')
  await page.getByRole('button', { name: '保存练习' }).click()
  await expect(page.getByRole('alert').filter({ hasText: '请输入有效的已发生时段' })).toBeVisible()
  await page.getByLabel(/结束时间/).fill('2026-12-01T00:05')
  await page.getByRole('button', { name: '保存练习' }).click()
  await expect(skill.locator('dd').first()).toHaveText('10 分钟')
  await expect(skill.getByText('2 条', { exact: true })).toBeVisible()
  await expect(skill.locator('[data-date="2026-11-30"]')).toContainText('5 分钟')
  await expect(skill.locator('[data-date="2026-12-01"]')).toContainText('5 分钟')
  await page.goto('/#review/week/2026-12-01')
  await expect(page.getByRole('region', { name: '实时统计' }).getByText('10 分钟', { exact: true })).toBeVisible()

  await page.goto('/#settings')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 JSON' }).click()
  const backup = JSON.parse(await readFile((await (await download).path())!, 'utf8')).data
  const skillId = backup.entries[0].id
  expect(backup.timeLogs.map(({ skillId, taskId }: { skillId?: string; taskId?: string }) => [skillId, taskId]))
    .toEqual([[skillId, undefined], [skillId, undefined]])
  await loadFixture(page, backup)
  await page.goto('/#growth')
  await expect(skill.locator('dd').first()).toHaveText('10 分钟')
})
