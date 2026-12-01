import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'
import { emptyState, identity, type Project, type State } from '../src/domain/model'
import { addTask, loadFixture, start } from './helpers'

const week = '/#review/week/2026-12-01'
const dateTime = (date: string, time = '09:00') => Date.parse(date + 'T' + time + ':00+09:00')
function fixture() {
  const state = emptyState()
  function event(date: string, entity: State['events'][number]['entity'], entityId: string, type: string, payload: Record<string, unknown>) {
    const result = { ...identity(dateTime(date)), localDate: date, entity, entityId, type, payload }
    state.events.push(result)
    return result
  }
  function complete(date: string, title: string, variant: 'minimum' | 'full' = 'full', extra = false) {
    const task = {
      ...identity(dateTime(date)), title, status: variant === 'full' ? 'done' as const : 'open' as const,
      priority: 0, extraGoalIds: [], estimateMinutes: 480, minimumAction: '做一步', minimumEstimateMinutes: 1, notes: '',
    }
    state.tasks.push(task)
    const item = identity(dateTime(date))
    const record = event(date, 'task', task.id, extra ? 'extra-completed' : 'task-completed', { itemId: extra ? undefined : item.id, version: variant })
    if (!extra) state.items.push({ ...item, taskId: task.id, localDate: date, timezone: 'Asia/Tokyo', status: 'completed',
      completedAt: item.updatedAt, eventId: record.id, variant, order: 0, pinned: false })
    return { task, record }
  }
  const november = complete('2026-11-30', '跨日人声练习')
  complete('2026-12-01', '最小阅读', 'minimum')
  const extra = complete('2026-12-01', '计划外整理', 'full', true)
  const reversed = complete('2026-11-24', '撤销的计划外任务', 'full', true)
  event('2026-12-01', 'task', reversed.task.id, 'completion-undone', { eventId: reversed.record.id })
  const oct = complete('2026-10-07', '存档的十月任务')
  state.tasks.find(t => t.id === oct.task.id)!.archivedAt = '2026-10-08T03:00:00.000Z'
  complete('2026-06-01', '六月任务')
  complete('2026-12-02', '当前业务日之后的记录')
  function log(date: string, startTime: number, endTime: number, taskId?: string) {
    state.timeLogs.push({ ...identity(endTime), localDate: date, taskId,
      startAt: new Date(startTime).toISOString(), endAt: new Date(endTime).toISOString(), actualMinutes: (endTime - startTime) / 60000 })
  }
  const midnight = dateTime('2026-12-01', '00:00')
  log('2026-11-30', midnight - 300000, midnight, november.task.id)
  log('2026-12-01', midnight, midnight + 300000, november.task.id)
  log('2026-12-01', dateTime('2026-12-01'), dateTime('2026-12-01', '09:07'), extra.task.id)
  log('2026-12-01', dateTime('2026-12-01', '10:00'), dateTime('2026-12-01', '10:04'))

  const project: Project = { ...identity(dateTime('2026-11-29')), title: '复盘项目', status: 'active', nextAction: '', color: '#a78bfa',
    pauseReason: '', lastProgress: '', resources: '', notes: '', outcomes: '', progressMode: 'milestones', milestones: [], progress: 0, target: 0 }
  const undoneProject = { ...project, ...identity(dateTime('2026-11-29')), title: '撤销项目休眠' }
  state.projects.push(project, undoneProject)
  event('2026-11-29', 'project', project.id, 'project-status', { from: null, to: 'active' })
  event('2026-11-30', 'project', project.id, 'project-status', { from: 'active', to: 'dormant' })
  event('2026-12-01', 'project', project.id, 'project-resumed', { from: 'dormant', to: 'active' })
  const milestoneId = crypto.randomUUID()
  event('2026-12-01', 'project', project.id, 'milestone-completed', { milestoneId })
  event('2026-12-01', 'project', project.id, 'milestone-completed', { milestoneId })
  const pause = event('2026-11-30', 'project', undoneProject.id, 'project-status', { from: 'active', to: 'dormant' })
  event('2026-12-01', 'project', undoneProject.id, 'project-status', { from: 'dormant', to: 'active', eventId: pause.id })

  const habit = (title: string, target: number, frequency: State['habits'][number]['frequency'], unit: State['habits'][number]['unit'], startDate: string) => {
    const result = { ...identity(dateTime(startDate)), title, target, frequency, unit, startDate, minimum: '', weekdays: [] }
    state.habits.push(result)
    return result.id
  }
  const weekly = habit('每周练习', 2, 'weekly', 'check', '2026-11-30')
  const monthly = habit('阅读分钟', 150, 'monthly', 'minutes', '2026-12-01')
  const daily = habit('每日阅读', 1, 'daily', 'check', '2026-11-30')
  const check = (habitId: string, date: string, value: number) => state.habitLogs.push({
    ...identity(dateTime(date)), localDate: date, habitId, value, status: value ? 'done' : 'rest', manual: true, sourceEventIds: [],
  })
  check(weekly, '2026-11-30', 1)
  check(weekly, '2026-12-01', 1)
  check(monthly, '2026-12-01', 45)
  check(monthly, '2026-12-01', 15)
  check(daily, '2026-11-30', 0)
  check(daily, '2026-12-01', 1)
  return state
}

const section = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const row = (page: Page, chart: string, date: string) => section(page, chart).locator('[data-label-key="' + date + '"]')
const stat = (page: Page, label: string) => page.locator('.review-summary > div').filter({ has: page.getByText(label, { exact: true }) }).locator('dd')

test('Review statistics use local records and correctly bucket weeks, months, quarters and years', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await start(page)
  await loadFixture(page, fixture())
  await page.goto(week)
  await expect(stat(page, '完成行动')).toHaveText('3 项')
  await expect(stat(page, '其中最小行动')).toHaveText('1 项')
  await expect(stat(page, '实际投入')).toHaveText('21 分钟')
  await expect(stat(page, '完成任务的时长覆盖')).toHaveText('2 / 3 项')
  await expect(stat(page, '项目状态变化')).toHaveText('2 次')
  await expect(stat(page, '重新启动')).toHaveText('1 次')
  await expect(stat(page, '里程碑')).toHaveText('1 个')
  await expect(row(page, '完成行动趋势', '2026-11-30')).toContainText('1 项')
  await expect(row(page, '完成行动趋势', '2026-12-01')).toContainText('最小 1 · 计划外 1')
  await expect(row(page, '实际投入趋势', '2026-11-30')).toContainText('5 分钟')
  await expect(row(page, '实际投入趋势', '2026-12-01')).toContainText('16 分钟')
  await expect(row(page, '实际投入趋势', '2026-12-02')).toContainText('未到')
  await expect(row(page, '项目动态趋势', '2026-11-30')).toContainText('1 次')
  await section(page, '项目动态趋势').getByRole('button', { name: '重新启动' }).click()
  await expect(row(page, '项目动态趋势', '2026-11-30')).toContainText('0 次')
  await expect(row(page, '项目动态趋势', '2026-12-01')).toContainText('1 次')
  const habits = section(page, '习惯达成率')
  await expect(habits.getByRole('listitem').filter({ hasText: '每周练习' })).toContainText('2 / 2 次')
  await expect(habits.getByRole('listitem').filter({ hasText: '阅读分钟' })).toContainText('40%')
  await expect(habits.getByRole('listitem').filter({ hasText: '每日阅读' })).toContainText('1 / 1 次')

  const period = page.getByRole('group', { name: '计划周期' })
  await period.getByRole('button', { name: '月', exact: true }).click()
  await expect(stat(page, '完成行动')).toHaveText('2 项')
  await expect(stat(page, '实际投入')).toHaveText('16 分钟')
  await expect(stat(page, '完成任务的时长覆盖')).toHaveText('1 / 2 项')
  await expect(row(page, '实际投入趋势', '2026-12-01')).toContainText('12/1–12/6')
  await expect(row(page, '实际投入趋势', '2026-12-07')).toContainText('未到')
  await period.getByRole('button', { name: '季度', exact: true }).click()
  await expect(section(page, '完成行动趋势').getByRole('listitem')).toHaveCount(3)
  await expect(stat(page, '完成行动')).toHaveText('4 项')
  await expect(row(page, '实际投入趋势', '2026-10-01')).toContainText('无记录')
  await expect(row(page, '实际投入趋势', '2026-11-01')).toContainText('5 分钟')
  await period.getByRole('button', { name: '年度', exact: true }).click()
  await expect(section(page, '完成行动趋势').getByRole('listitem')).toHaveCount(12)
  await expect(stat(page, '完成行动')).toHaveText('5 项')
  await expect(stat(page, '实际投入')).toHaveText('21 分钟')
  await expect(row(page, '完成行动趋势', '2026-06-01')).toContainText('1 项')
  await expect(row(page, '完成行动趋势', '2026-12-01')).toContainText('2 项')
  await page.screenshot({ path: 'docs/verification/review-desktop-year.png', fullPage: true, animations: 'disabled' })
})

test('Review snapshot freezes trends, notes and coverage after edits, reload and backup restore', async ({ page }) => {
  await start(page)
  await addTask(page, '写复盘测试', { 预计分钟: '90' })
  await page.getByRole('button', { name: '完成：写复盘测试' }).click()
  await expect(page.getByRole('button', { name: '撤销完成：写复盘测试' })).toBeVisible()
  await page.goto(week)
  await expect(stat(page, '实际投入')).toHaveText('无时长记录')
  await expect(stat(page, '完成任务的时长覆盖')).toHaveText('0 / 1 项')
  await page.getByLabel('做了什么').fill('第一版反思')
  await page.getByRole('button', { name: '保存复盘快照' }).click()
  await expect(section(page, '已保存快照')).toBeVisible()
  await page.goto('/#today')
  await page.getByRole('button', { name: '操作：写复盘测试' }).click()
  await page.getByRole('button', { name: '编辑任务' }).click()
  await page.getByRole('button', { name: '记录实际投入' }).click()
  await page.getByLabel('实际分钟').fill('10')
  await page.getByLabel(/结束时间/).fill('2026-12-01T00:05')
  await page.getByRole('button', { name: '保存投入' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.getByRole('button', { name: '撤销完成：写复盘测试' }).click()
  await expect(page.getByRole('button', { name: '完成：写复盘测试' })).toBeVisible()
  await page.goto(week)
  await expect(stat(page, '完成行动')).toHaveText('1 项')
  await expect(row(page, '实际投入趋势', '2026-12-01')).toContainText('无记录')
  await page.getByRole('button', { name: '查看实时统计' }).click()
  await expect(stat(page, '完成行动')).toHaveText('0 项')
  await expect(stat(page, '实际投入')).toHaveText('10 分钟')
  await expect(row(page, '实际投入趋势', '2026-11-30')).toContainText('5 分钟')
  await expect(row(page, '实际投入趋势', '2026-12-01')).toContainText('5 分钟')
  await page.getByLabel('做了什么').fill('第二版反思')
  await page.getByRole('button', { name: '保存复盘快照' }).click()
  const history = section(page, '历史快照')
  await expect(history.getByRole('button')).toHaveCount(2)
  await page.reload()
  await expect(stat(page, '实际投入')).toHaveText('10 分钟')
  await history.getByRole('button', { name: /版本 1/ }).click()
  await expect(history.getByText('第一版反思')).toBeVisible()
  await expect(stat(page, '实际投入')).toHaveText('无时长记录')
  await expect(row(page, '完成行动趋势', '2026-12-01')).toContainText('1 项')
  await page.goto('/#settings')
  const exported = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 JSON' }).click()
  const data = JSON.parse((await readFile((await (await exported).path())!, 'utf8')))
  expect(data.data.reviews.map((review: State['reviews'][number]) => review.snapshot.trends?.buckets[1].minutes)).toEqual([null, 5])
  await loadFixture(page, data.data)
  await page.goto(week)
  await history.getByRole('button', { name: /版本 1/ }).click()
  await expect(history.getByText('第一版反思')).toBeVisible()
  await expect(row(page, '实际投入趋势', '2026-12-01')).toContainText('无记录')
})

test('Old summary-only snapshots remain readable and never borrow current chart data', async ({ page }) => {
  await start(page)
  const state = fixture()
  state.reviews.push({ ...identity(dateTime('2026-12-01')), period: 'week', startDate: '2026-11-30', endDate: '2026-12-06',
    savedAt: '2026-12-01T02:00:00.000Z', answers: { 做了什么: '旧笔记' }, snapshot: {
      completed: 9, minimum: 0, minutes: 88, timed: 1, habits: [], projectChanges: 3, restarted: 0, milestones: 0,
    },
  })
  await loadFixture(page, state)
  await page.goto(week)
  await expect(stat(page, '完成行动')).toHaveText('9 项')
  await expect(stat(page, '实际投入')).toHaveText('88 分钟')
  await expect(section(page, '历史趋势')).toContainText('旧快照只保存了汇总数据')
  await expect(section(page, '实际投入趋势')).toHaveCount(0)
  await page.getByRole('button', { name: '查看实时统计' }).click()
  await expect(stat(page, '实际投入')).toHaveText('21 分钟')
})

test('Review charts fit touch viewports with readable values and reduced motion', async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: 'http://127.0.0.1:4173', isMobile: true, hasTouch: true,
    timezoneId: 'Asia/Tokyo', viewport: { width: 375, height: 812 }, reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  await start(page)
  const state = fixture()
  state.settings.theme = 'light'
  await loadFixture(page, state)
  await page.goto(week)
  await page.getByRole('button', { name: '年度', exact: true }).tap()
  await expect(section(page, '完成行动趋势').getByRole('listitem')).toHaveCount(12)
  await expect(row(page, '实际投入趋势', '2026-12-01')).toContainText('16 分钟')
  await expect.poll(() => page.locator('.review-bar-fill').first().evaluate(node => getComputedStyle(node).animationName)).toBe('none')
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 812 })
    const dimensions = await page.locator('.review-chart').evaluateAll(nodes => nodes.map(node => {
      const box = node.getBoundingClientRect()
      return { x: box.x, scroll: node.scrollWidth, client: node.clientWidth }
    }))
    expect(dimensions).toHaveLength(4)
    expect(new Set(dimensions.map(box => box.x)).size).toBe(1)
    expect(dimensions.every(box => box.scroll <= box.client)).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  await page.setViewportSize({ width: 375, height: 812 })
  const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(audit.violations.map(v => v.id)).toEqual([])
  await page.screenshot({ path: 'docs/verification/review-mobile-year.png', fullPage: true, animations: 'disabled' })
  await page.getByRole('button', { name: '写复盘', exact: true }).tap()
  await expect(page.getByRole('group', { name: '复盘填写区' })).toBeFocused()
  await context.close()
})

