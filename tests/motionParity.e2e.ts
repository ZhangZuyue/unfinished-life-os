import { expect, test } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

test('press, check animation, bursts, background launch, light palette and reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const screenshots = process.env.PARITY_CAPTURE === '1'
  const output = resolve('parity-results')
  if (screenshots) await mkdir(output, { recursive: true })
  const frame = async (name: string) => { if (screenshots) await page.screenshot({ path: resolve(output, name + '.png') }) }
  await page.getByRole('button', { name: '快速添加' }).click()
  await expect.poll(() => page.locator('.quick-dialog[open]').evaluate(node =>
    node.getAnimations().some(item => item instanceof CSSAnimation && item.animationName === 'quick-enter'))).toBeTruthy()
  await page.getByLabel('行动名称').fill('检查动效')
  await page.getByRole('button', { name: '添加行动' }).click()
  const task = page.getByRole('checkbox', { name: '检查动效' })
  await task.hover()
  await page.mouse.down()
  await expect.poll(() => task.evaluate(node => getComputedStyle(node).transform)).not.toBe('none')
  await frame('1440-dark-task-pressed')
  await page.mouse.up()
  await expect(task).toBeChecked()
  await expect(page.locator('.completion-sparks i').first()).toBeVisible()
  await expect.poll(() => task.locator('..').locator('path').evaluate(node => node.getAnimations().length)).toBeGreaterThan(0)
  await frame('1440-dark-task-completed')
  const hasPixels = () => page.locator('.today-fireworks').evaluate(node => {
    const canvas = node as HTMLCanvasElement
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) return true
    return false
  })
  await expect.poll(hasPixels).toBe(true)
  await frame('1440-dark-fireworks')
  await page.getByRole('button', { name: '浅色版' }).click()
  await expect(page.locator('.app[data-theme=light]')).toBeVisible()
  await page.mouse.click(1, 1)
  await expect.poll(hasPixels).toBe(true)
  await frame('1440-light-fireworks')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('.today-fireworks')).toHaveCount(0)
  await expect(page.locator('.completion-sparks')).toHaveCount(0)
  await expect.poll(() => task.locator('..').locator('path').evaluate(node => node.getAnimations().length)).toBe(0)
})
