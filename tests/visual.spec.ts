import { test, expect, type Page } from '@playwright/test'
import { mkdir, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { emptyState, identity, type Project } from '../src/domain/model'
import { loadFixture, start, testDate } from './helpers'

const require = createRequire(import.meta.url)
const photos = resolve('docs/verification')
function fixture() {
  const state = emptyState()
  const stamp = Date.parse('2026-12-01T10:00:00+09:00')
  function project(title: string, nextAction: string, color: string, status: Project['status'] = 'active') {
    const item: Project = { ...identity(stamp), title, nextAction, color, status, pauseReason: status === 'dormant' ? '等待资源' : '',
      lastProgress: '', resources: '', notes: '', outcomes: '', progressMode: 'tasks', progress: 0, target: 0, milestones: [] }
    state.projects.push(item)
    return item.id
  }
  const language = project('日语口语', '练习一个日常主题 5 分钟', '#A78BFA')
  const keys = project('电子琴', '练习两小节', '#F472B6')
  project('缝纫', '等待资源', '#34D399', 'dormant')
  const tasks = [
    ['日语口语：练一个日常话题', 15, '跟读一句话 1 分钟', 1, language],
    ['电子琴：练习副歌', 20, '弹两小节', 3, keys],
    ['Unfinished：做完 Today 页面', 45, '改一个按钮样式', 5],
    ['散步', 30, '出门走 10 分钟', 10],
    ['写一句话回顾', 3, '只写一个词', 1],
  ] as const
  tasks.forEach(([title, estimateMinutes, minimumAction, minimumEstimateMinutes, projectId], index) => {
    const task = { ...identity(stamp), title, estimateMinutes, minimumAction, minimumEstimateMinutes, projectId,
      status: 'open' as const, priority: 0, extraGoalIds: [], notes: '' }
    state.tasks.push(task)
    state.items.push({ ...identity(stamp), taskId: task.id, localDate: testDate, timezone: state.settings.timezone, status: 'planned', order: index, pinned: false })
  })
  for (const [title, target, unit] of [['日语练习', 3, 'check'], ['电子琴', 2, 'check'], ['散步', 150, 'minutes']] as const) {
    const habit = { ...identity(stamp), title, target, unit, weekdays: [], frequency: 'weekly' as const, startDate: '2026-11-30', minimum: '' }
    state.habits.push(habit)
    state.habitLogs.push({ ...identity(stamp), habitId: habit.id, localDate: '2026-11-30', value: unit === 'minutes' ? 30 : 1, status: 'done', manual: true, sourceEventIds: [] })
  }
  state.energy.push({ localDate: testDate, level: 'normal', updatedAt: new Date(stamp).toISOString() })
  return state
}
async function capture(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await page.screenshot({ path: resolve(photos, name + '.png'), fullPage: true, animations: 'allow' })
}
async function bounds(page: Page, selector: string) {
  return page.locator(selector).evaluateAll(nodes => nodes.map(node => {
    const rect = node.getBoundingClientRect()
    return { x: rect.x, y: rect.y, width: rect.width }
  }))
}
test('A12 A16 · compare production and original at 1440px and 375px, and capture Today state evidence', async ({ page, browser }) => {
  await mkdir(photos, { recursive: true })
  await page.setViewportSize({ width: 1440, height: 900 })
  await start(page)
  await capture(page, '01-app-desktop-empty')
  await loadFixture(page, fixture())
  await expect(page.getByText('0 / 5 完成')).toBeVisible()
  const app = await bounds(page, '.dashboard .card')
  expect(app).toHaveLength(5)
  expect(app[0].x).toBeLessThan(app[1].x)
  expect(app[1].x).toBeLessThan(app[3].x)
  expect(Math.abs(app[0].y - app[3].y)).toBeLessThan(2)
  await page.mouse.move(2, 2)
  await capture(page, '02-app-desktop-dark-zero')

  const referenceContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Tokyo', serviceWorkers: 'block' })
  const reference = await referenceContext.newPage()
  const html = await readFile(resolve('docs/prototypes/today.html'), 'utf8')
  const fonts = dirname(require.resolve('@fontsource-variable/bricolage-grotesque/package.json'))
  const font = await readFile(resolve(fonts, 'files/bricolage-grotesque-latin-wght-normal.woff2'))
  await reference.route('https://fonts.googleapis.com/**', route => route.fulfill({
    contentType: 'text/css',
    body: "@font-face{font-family:'Bricolage Grotesque';font-weight:200 800;src:url('/reference-font.woff2') format('woff2')}",
  }))
  await reference.route('**/reference-font.woff2', route => route.fulfill({ contentType: 'font/woff2', headers: { 'access-control-allow-origin': '*' }, body: font }))
  await reference.route('**/reference.html', route => route.fulfill({ contentType: 'text/html', body: html }))
  await reference.clock.setFixedTime(new Date('2026-12-01T12:00:00+09:00'))
  await reference.goto('http://127.0.0.1:4173/reference.html')
  const original = await bounds(reference, 'main .card')
  for (let i = 0; i < app.length; i++) {
    expect(Math.abs(app[i].x - original[i].x)).toBeLessThan(5)
    expect(Math.abs(app[i].width - original[i].width)).toBeLessThan(7)
  }
  await capture(reference, '03-prototype-desktop-dark-zero')
  await reference.getByRole('button', { name: '浅色版' }).click()
  await page.getByRole('button', { name: '浅色版' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await reference.getByRole('button', { name: '完成：日语口语：练一个日常话题', exact: true }).click()
  await page.getByRole('button', { name: '完成：日语口语：练一个日常话题', exact: true }).click()
  await expect(page.getByText('20%', { exact: true })).toBeVisible()
  await capture(reference, '04-prototype-desktop-light-partial')
  await capture(page, '05-app-desktop-light-partial')
  await page.getByRole('button', { name: '深色版' }).click()
  await page.getByRole('button', { name: '低', exact: true }).click()
  await expect(page.locator('.task.focus')).toContainText('只写一个词')
  await capture(page, '06-app-desktop-low')
  const focus = page.getByRole('region', { name: '专注', exact: true })
  await focus.getByRole('button', { name: '开始专注' }).click()
  await expect(focus.getByRole('button', { name: '暂停' })).toBeVisible()
  await capture(page, '07-app-desktop-focus-running')
  await focus.getByRole('button', { name: '暂停' }).click()
  await expect(focus.getByRole('button', { name: '继续' })).toBeVisible()
  await capture(page, '08-app-desktop-focus-paused')
  await page.getByRole('button', { name: '充沛', exact: true }).click()
  await expect(page.getByRole('button', { name: '充沛', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await capture(page, '13-app-desktop-high')
  await reference.getByRole('button', { name: '深色版' }).click()
  await reference.getByRole('button', { name: '低', exact: true }).click()
  await reference.getByRole('button', { name: '开始专注' }).click()
  await capture(reference, '14-prototype-desktop-low-focus')
  await reference.getByRole('button', { name: '暂停' }).click()
  await capture(reference, '15-prototype-desktop-focus-paused')
  await page.getByRole('button', { name: '普通', exact: true }).click()
  await expect(page.getByRole('button', { name: '普通', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await focus.getByRole('button', { name: '重置' }).click()
  await page.getByRole('button', { name: '取消本次会话' }).click()
  await expect(focus.getByRole('button', { name: '开始专注' })).toBeVisible()
  await page.reload()

  await reference.setViewportSize({ width: 375, height: 812 })
  await reference.reload()
  await page.setViewportSize({ width: 375, height: 812 })
  await capture(reference, '09-prototype-mobile-dark-zero')
  await reference.getByRole('button', { name: '完成：日语口语：练一个日常话题', exact: true }).click()
  await expect(reference.getByText('20%', { exact: true })).toBeVisible()
  await capture(reference, '16-prototype-mobile-dark-partial')
  const mobile = await bounds(page, '.dashboard .card')
  expect(mobile.every(rect => Math.abs(rect.x - mobile[0].x) < 1)).toBe(true)
  await capture(page, '10-app-mobile-dark-partial')
  const openButtons = page.locator('.task:not(.done) .chk')
  while (await openButtons.count()) {
    const before = await openButtons.count()
    await openButtons.first().click()
    await expect(openButtons).toHaveCount(before - 1)
  }
  await expect(page.getByText('100%', { exact: true })).toBeVisible()
  await capture(page, '11-app-mobile-dark-full')
  await page.getByRole('button', { name: '减少动效' }).click()
  await page.getByRole('button', { name: '浅色版' }).click()
  await expect(page.locator('.spark')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await capture(page, '12-app-mobile-light-full-reduced')
  for (const width of [375, 768, 1000, 1100, 1160, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  await referenceContext.close()
})

