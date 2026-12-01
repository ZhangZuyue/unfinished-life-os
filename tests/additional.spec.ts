import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { emptyState, identity } from '../src/domain/model'
import { addTask, start } from './helpers'

test('A05 A25 · repeated action generation is unique and skips dormant projects', async ({ page }) => {
  await start(page)
  await page.goto('/#projects')
  await page.getByRole('button', { name: '添加项目' }).click()
  await page.getByLabel('项目名称').fill('日常项目')
  await page.getByLabel('下一步', { exact: true }).fill('从一分钟开始')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByRole('heading', { name: '日常项目' })).toBeVisible()
  const project = page.url()
  await page.goto('/#plan')
  await page.getByRole('button', { name: '添加重复规则' }).click()
  await page.getByLabel('行动名称').fill('每日练习')
  await page.getByLabel('开始时间', { exact: true }).fill('08:30')
  await page.getByLabel('关联项目', { exact: true }).selectOption({ label: '日常项目' })
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await page.goto('/#today')
  await expect(page.getByRole('button', { name: '完成：每日练习' })).toHaveCount(1)
  await page.reload()
  await expect(page.getByRole('button', { name: '完成：每日练习' })).toHaveCount(1)
  await page.getByRole('button', { name: '时间轴' }).click()
  await expect(page.locator('.task').filter({ hasText: '每日练习' })).toContainText('08:30')
  await page.goto(project)
  await page.getByRole('button', { name: '编辑项目' }).click()
  await page.getByLabel('休眠原因').fill('暂停')
  await page.getByLabel('休眠前最后进度').fill('已经启动')
  await page.getByLabel('状态', { exact: true }).selectOption('dormant')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByText('休眠 · 任务完成率 · 0%')).toBeVisible()
  await page.clock.setFixedTime(new Date('2026-12-03T12:00:00+09:00'))
  await page.goto('/#today')
  await expect(page.getByRole('region', { name: '今日进度' }).getByText('尚未安排')).toBeVisible()
  await page.goto(project)
  await page.getByRole('button', { name: '恢复项目' }).click()
  await page.getByRole('button', { name: '继续项目' }).click()
  await expect(page.getByText('进行中 · 任务完成率 · 0%')).toBeVisible()
  await page.goto('/#today')
  await expect(page.getByRole('button', { name: '完成：每日练习' })).toHaveCount(1)
  await page.goto('/#plan')
  await expect(page.getByRole('button', { name: /每日练习/ })).toHaveCount(2)
})

test('A14 · v1 IndexedDB upgrade preserves task history', async ({ page }) => {
  await page.route('**/prepare-db', route => route.fulfill({ body: '<!doctype html><title>Prepare database</title>', contentType: 'text/html' }))
  await page.goto('/prepare-db')
  const { routines: _routines, dailyReflections: _reflections, growthEvidence: _evidence, ...older } = emptyState()
  expect(_routines).toEqual([])
  expect(_reflections).toEqual([])
  expect(_evidence).toEqual([])
  const task = { ...identity(), title: '迁移前的记录', status: 'open', priority: 0, extraGoalIds: [], minimumAction: '', notes: '' } as const
  older.tasks.push({ ...task, extraGoalIds: [] })
  older.items.push({ ...identity(), localDate: '2026-12-01', taskId: task.id, status: 'planned',
    timezone: older.settings.timezone, order: 0, pinned: false })
  await page.evaluate(state => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('UnfinishedLifeOS', 10)
    open.onerror = () => reject(open.error)
    open.onupgradeneeded = () => open.result.createObjectStore('documents', { keyPath: 'key' })
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('documents', 'readwrite')
      tx.objectStore('documents').put({ key: 'local', state })
      tx.oncomplete = () => { db.close(); resolve() }
      tx.onerror = () => reject(tx.error)
    }
  }), older)
  await start(page)
  await expect(page.getByRole('button', { name: '完成：迁移前的记录' })).toBeVisible()
  await page.getByRole('button', { name: '完成：迁移前的记录' }).click()
  await expect(page.getByText('1 / 1 完成')).toBeVisible()
})

test('A12 A23 · axe scan in dark and light and accessible focus interaction', async ({ page }) => {
  await start(page)
  await addTask(page, '可访问任务', { 最小行动: '做一步', 最小行动预计分钟: '1' })
  await page.getByRole('button', { name: '低', exact: true }).click()
  await expect(page.getByText('做一步')).toBeVisible()
  for (const theme of ['dark', 'light']) {
    if (theme === 'light') await page.getByRole('button', { name: '浅色版' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
    expect(audit.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => ({ target: n.target, summary: n.failureSummary })) }))).toEqual([])
  }
  await page.getByRole('button', { name: '开始专注' }).click()
  const action = page.getByRole('button', { name: '完成：可访问任务' })
  await action.focus()
  await expect(action).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: '撤销完成：可访问任务' })).toBeFocused()
  await expect(page.getByRole('button', { name: '暂停' })).toBeVisible()
})

test('Phase 2/3 · vision and goal links, cycle validation, and quick inbox conversion', async ({ page }) => {
  await start(page)
  await page.goto('/#vision')
  await page.getByRole('button', { name: '添加角色' }).click()
  await page.getByLabel('角色名称').fill('创作者')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await page.getByRole('button', { name: '3 年后', exact: true }).click()
  await page.getByLabel('名称', { exact: true }).fill('三年愿景')
  await page.getByLabel('角色', { exact: true }).selectOption({ label: '创作者' })
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByText('2029 · 三年愿景')).toBeVisible()
  await page.goto('/#plan')
  for (const title of ['上层目标', '下层目标']) {
    await page.getByRole('button', { name: '添加目标' }).click()
    await page.getByLabel('目标名称').fill(title)
    await page.getByLabel('关联愿景').selectOption({ label: '三年愿景' })
    if (title === '下层目标') await page.getByLabel('上级目标').selectOption({ label: '上层目标' })
    await page.getByRole('button', { name: '保存', exact: true }).click()
  }
  await page.getByRole('button', { name: '编辑 上层目标' }).click()
  await page.getByLabel('上级目标').selectOption({ label: '下层目标' })
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByText('目标层级不能循环引用')).toBeVisible()
  await page.getByRole('button', { name: '关闭', exact: true }).click()
  await page.goto('/#today')
  await page.getByRole('link', { name: '快速记录' }).click()
  await page.getByLabel('名称', { exact: true }).fill('待整理想法')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await page.getByRole('button', { name: '转为任务' }).click()
  await page.goto('/#plan')
  await expect(page.getByRole('region', { name: '待安排任务' }).getByText('待整理想法')).toBeVisible()
})


test('A02 A25 · overlapping completions in two tabs commit only one completion event', async ({ page, context }) => {
  await page.goto('/')
  await addTask(page, '只完成一次')
  const second = await context.newPage()
  await second.goto('/')
  await expect(second.getByText('0 / 1 完成')).toBeVisible()
  const buttons = await Promise.all([page, second].map(tab => tab.getByRole('button', { name: '完成：只完成一次', exact: true }).elementHandle()))
  await Promise.all(buttons.map(button => button.evaluate(node => {
    // A peer commit can change this same button into Undo before the click executes.
    if (node.getAttribute('aria-pressed') === 'false') (node as HTMLButtonElement).click()
  })))
  const completionCount = () => page.evaluate(() => new Promise<{ completed: number; undone: number }>((resolve, reject) => {
    const open = indexedDB.open('UnfinishedLifeOS')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const request = db.transaction('documents').objectStore('documents').get('local')
      request.onsuccess = () => {
        const events = request.result.state.events as { type: string }[]
        db.close()
        resolve({ completed: events.filter(event => event.type === 'task-completed').length,
          undone: events.filter(event => event.type === 'completion-undone').length })
      }
      request.onerror = () => { db.close(); reject(request.error) }
    }
  }))
  await expect.poll(completionCount).toEqual({ completed: 1, undone: 0 })
  await expect(page.getByText('1 / 1 完成')).toBeVisible()
  await expect(second.getByText('1 / 1 完成')).toBeVisible()
  await second.close()
})

test('A12 A16 · touch viewport supports quick add and completion', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: 'http://127.0.0.1:4173', isMobile: true, hasTouch: true,
    viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 })
  const page = await context.newPage()
  await start(page)
  await page.getByRole('button', { name: '快速添加' }).tap()
  await page.getByLabel('任务名称').fill('触屏行动')
  await page.getByRole('button', { name: '保存', exact: true }).tap()
  await page.getByRole('button', { name: '完成：触屏行动' }).tap()
  await expect(page.getByText('1 / 1 完成')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  await context.close()
})
