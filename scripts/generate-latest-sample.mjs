import { chromium } from '@playwright/test'
import { writeFile } from 'node:fs/promises'

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ timezoneId: 'Asia/Tokyo' })
  await page.route('https://**/*', route => route.abort())
  await page.clock.install({ time: new Date('2026-12-02T01:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-02T01:00:01Z'))
  await page.goto(new URL('../reference/latest/unfinished-today-v2.html', import.meta.url).href)
  await page.locator('#demo').dispatchEvent('click')
  const snapshot = await page.evaluate(() => window.snap())
  if (!snapshot.reviews.length || !snapshot.goals.length || !snapshot.roles.length || !snapshot.vision.length) throw Error('Missing prototype sample')
  await writeFile(new URL('../src/prototypeSample.json', import.meta.url), JSON.stringify(snapshot, null, 2) + '\n')
} finally {
  await browser.close()
}