import { chromium, expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { resolve, sep } from 'node:path'
import { build } from 'vite'

const mount = '/life-os/'
const types: Record<string, string> = {
  html: 'text/html; charset=utf-8', js: 'application/javascript', css: 'text/css',
  webmanifest: 'application/manifest+json', png: 'image/png', woff2: 'font/woff2',
}

async function release(directory: string, revision: string) {
  await build({
    logLevel: 'warn',
    build: { outDir: directory, emptyOutDir: false },
    plugins: [{
      name: 'pwa-test-build-marker',
      transform(source, id) {
        if (id.endsWith('/src/main.tsx')) return source + '\ndocument.documentElement.dataset.release = ' + JSON.stringify(revision)
      },
    }],
  })
}

async function addTask(page: Page, title: string) {
  await page.getByRole('button', { name: '快速添加' }).click()
  await page.getByLabel('行动名称').fill(title)
  await page.getByRole('button', { name: '添加行动' }).click()
  return page.getByRole('checkbox', { name: title })
}

test('375 px production PWA survives offline browser restart and upgrades without losing IndexedDB', async ({ browserName }, testInfo) => {
  test.skip(browserName !== 'chromium', 'Uses Chromium DevTools to check installability')
  const first = testInfo.outputPath('release-1')
  const second = testInfo.outputPath('release-2')
  await release(first, '1')
  await release(second, '2')

  let root = first
  const server = createServer(async (request, response) => {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
    const relative = pathname.startsWith(mount) ? pathname.slice(mount.length) || 'index.html' : null
    const file = relative && resolve(root, relative)
    if (!file || !file.startsWith(root + sep)) {
      response.writeHead(404).end()
      return
    }
    try {
      const data = await readFile(file)
      response.writeHead(200, { 'Content-Type': types[file.split('.').at(-1) ?? ''] ?? 'application/octet-stream', 'Cache-Control': 'no-store' })
      response.end(data)
    } catch { response.writeHead(404).end() }
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('没有可用的测试端口')
  const url = 'http://127.0.0.1:' + address.port + mount
  const profile = testInfo.outputPath('profile')
  const options = { viewport: { width: 375, height: 800 } }
  let browser = await chromium.launchPersistentContext(profile, options)
  try {
    let page = browser.pages()[0]
    await page.goto(url)
    await expect(page.locator('html')).toHaveAttribute('data-release', '1')
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
    const manifest = await page.evaluate(async () => {
      const link = document.querySelector<HTMLLinkElement>('link[rel=manifest]')!
      return (await fetch(link.href)).json()
    })
    expect(manifest).toMatchObject({ start_url: './', scope: './', display: 'standalone' })
    expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual(['192x192', '512x512'])
    const devtools = await browser.newCDPSession(page)
    try {
      expect((await devtools.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([])
    } finally { await devtools.detach() }
    await expect(await addTask(page, '在线创建')).toBeVisible()
    const firstCache = await page.evaluate(async () => {
      await caches.open('other-app-cache')
      return (await caches.keys()).find(key => key.startsWith('unfinished-shell:'))
    })
    expect(firstCache).toBeTruthy()
    await browser.close()

    browser = await chromium.launchPersistentContext(profile, { ...options, offline: true })
    page = browser.pages()[0]
    await page.goto(url)
    expect(await page.evaluate(() => navigator.onLine)).toBe(false)
    await expect(page.getByRole('checkbox', { name: '在线创建' })).toBeVisible()
    const offline = await addTask(page, '离线创建')
    await offline.click()
    await expect(offline).toBeChecked()
    await page.getByRole('link', { name: '设置', exact: true }).click()
    await expect(page.getByRole('button', { name: '下载完整备份' })).toBeVisible()
    await page.getByRole('link', { name: '复盘', exact: true }).click()
    await expect(page.getByRole('region', { name: '任务完成' })).toContainText('1 / 2')
    await page.getByRole('link', { name: '今日', exact: true }).click()
    await page.reload()
    await expect(offline).toBeChecked()

    root = second
    await browser.setOffline(false)
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready
      await registration.update()
    })
    await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.ready).waiting))).toBe(true)
    await expect(page.locator('html')).toHaveAttribute('data-release', '1')
    await page.close()
    page = await browser.newPage()
    await page.goto(url)
    await expect.poll(async () => {
      if (await page.locator('html').getAttribute('data-release') !== '2') await page.reload()
      return page.locator('html').getAttribute('data-release')
    }).toBe('2')
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).filter(key => key.startsWith('unfinished-shell:')).length)).toBe(1)
    const names = await page.evaluate(() => caches.keys())
    expect(names).not.toContain(firstCache)
    expect(names).toContain('other-app-cache')
    await expect(page.getByRole('checkbox', { name: '离线创建' })).toBeChecked()

    await browser.setOffline(true)
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-release', '2')
    await expect(page.getByRole('checkbox', { name: '在线创建' })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: '离线创建' })).toBeChecked()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  } finally {
    await browser.close()
    await new Promise<void>(resolve => server.close(() => resolve()))
  }
})
