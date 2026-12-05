import { expect, test } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

test('spotlight, progress, focus, habit, project, planning and review use live motion', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.clock.setFixedTime(new Date('2026-12-02T01:00:00Z'))
  await page.addInitScript(() => {
    const original = Element.prototype.animate
    Element.prototype.animate = function (...args) {
      if (this instanceof HTMLElement) {
        const type = this.matches('[data-project-id]') ? 'project' : this.matches('[data-plan-task]') ? 'plan'
          : this.matches('.completion-sparks i') ? 'spark' : undefined
        if (type) document.documentElement.dataset['animated' + type] = String(Number(document.documentElement.dataset['animated' + type] ?? 0) + 1)
      }
      return original.apply(this, args)
    }
  })
  const capture = process.env.PARITY_CAPTURE === '1'
  if (capture) await mkdir(resolve('parity-results'), { recursive: true })
  const frame = async (name: string) => {
    if (capture) await page.screenshot({ path: resolve('parity-results', '1440-dark-react-' + name + '.png') })
  }
  await page.goto('/')
  await page.getByRole('button', { name: '看示例' }).click()
  await expect(page.getByRole('button', { name: '回到我的数据' })).toBeVisible()
  const hero = page.getByRole('region', { name: '今日进度' })
  await hero.hover({ position: { x: 50, y: 30 } })
  await expect.poll(() => hero.evaluate(node => ({
    aligned: Math.abs(Number.parseFloat((node as HTMLElement).style.getPropertyValue('--x')) - 50) < 2,
    opacity: getComputedStyle(node, '::before').opacity,
  }))).toEqual({ aligned: true, opacity: '1' })
  await frame('spotlight')
  const check = page.getByRole('checkbox', { name: '日语口语：练一个日常话题' })
  await check.click()
  await expect(check).toBeChecked()
  await expect.poll(() => hero.locator('.arc').evaluate(node =>
    node.getAnimations().some(animation => animation instanceof CSSTransition && animation.transitionProperty === 'stroke-dashoffset'))).toBe(true)
  await expect(hero.locator('output')).toHaveText(/20%/)
  await page.getByRole('button', { name: '开始专注' }).click()
  await page.mouse.move(1, 1)
  await expect.poll(() => hero.evaluate(node => Number(getComputedStyle(node).opacity))).toBeLessThan(.5)
  await frame('focus')
  await page.getByRole('button', { name: '重置', exact: true }).click()

  const navigate = async (label: string) => page.getByRole('link', { name: label, exact: true }).click()
  const animationCount = async (type: string) => Number(await page.locator('html').getAttribute('data-animated' + type) ?? 0)
  await navigate('习惯')
  const habits = page.locator('.app:visible').filter({ has: page.getByRole('button', { name: '显示连续天数' }) })
  const beforeCheckIn = await animationCount('spark')
  await habits.getByRole('button', { name: '一句话回顾 2026-12-02' }).click()
  await expect.poll(() => animationCount('spark')).toBeGreaterThan(beforeCheckIn)
  await frame('habit-check')

  await navigate('项目')
  const project = page.getByRole('region', { name: '电子琴', exact: true })
  await project.getByRole('button', { name: '休眠', exact: true }).click()
  await project.getByRole('button', { name: '确认休眠' }).click()
  await expect.poll(() => animationCount('project')).toBeGreaterThan(0)
  await frame('project-sleep')
  await project.getByRole('button', { name: '恢复', exact: true }).click()
  const moves = await animationCount('project')
  await project.getByRole('button', { name: '继续', exact: true }).click()
  await expect.poll(() => animationCount('project')).toBeGreaterThan(moves)
  await frame('project-resume')

  await navigate('计划')
  await page.getByLabel('移动「散步」').selectOption('postpone')
  await expect.poll(() => animationCount('plan')).toBeGreaterThan(0)
  await frame('plan-move')

  await navigate('复盘')
  const metrics = page.locator('.review-live .review-metric')
  await expect(metrics).toHaveCount(4)
  const delays = await metrics.evaluateAll(nodes => nodes.map(node => getComputedStyle(node).animationDelay))
  expect(delays).toEqual(['0s', '0.08s', '0.16s', '0.24s'])
  await frame('review-stagger')
})
