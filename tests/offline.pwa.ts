import { chromium, firefox, webkit, expect, test, type Page } from '@playwright/test'
import { mkdtemp, readFile } from 'node:fs/promises'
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
  const engine = { chromium, firefox, webkit }[browserName]
  const first = testInfo.outputPath('release-1')
  const second = testInfo.outputPath('release-2')
  await release(first, '1')
  await release(second, '2')

  let root = first
  let reachable = true
  const server = createServer(async (request, response) => {
    if (!reachable) { response.destroy(); return }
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
  const profile = await mkdtemp(resolve(testInfo.project.outputDir, 'pw-'))
  const options = { viewport: { width: 375, height: 800 } }
  let browser = await engine.launchPersistentContext(profile, options)
  try {
    let page = browser.pages()[0]
    await page.goto(url)
    await expect(page.locator('html')).toHaveAttribute('data-release', '1')
    try {
      await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker?.controller)), { timeout: 20_000 }).toBe(true)
    } catch (error) {
      await testInfo.attach('service-worker-state', { contentType: 'application/json', body: JSON.stringify(await page.evaluate(async () => {
        const worker = navigator.serviceWorker
        const registration = await worker?.getRegistration()
        return { secure: isSecureContext, supported: Boolean(worker), installing: registration?.installing?.state,
          waiting: registration?.waiting?.state, active: registration?.active?.state, controller: worker?.controller?.scriptURL }
      })) })
      throw error
    }
    const manifest = await page.evaluate(async () => {
      const link = document.querySelector<HTMLLinkElement>('link[rel=manifest]')!
      return (await fetch(link.href)).json()
    })
    expect(manifest).toMatchObject({ start_url: './', scope: './', display: 'standalone' })
    expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual(['192x192', '512x512'])
    if (browserName === 'chromium') {
      const devtools = await browser.newCDPSession(page)
      try {
        expect((await devtools.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([])
      } finally { await devtools.detach() }
    }
    await testInfo.attach('engine-user-agent', { body: await page.evaluate(() => navigator.userAgent), contentType: 'text/plain' })
    await expect(await addTask(page, '在线创建')).toBeVisible()
    const firstCache = await page.evaluate(async () => {
      await caches.open('other-app-cache')
      return (await caches.keys()).find(key => key.startsWith('unfinished-shell:'))
    })
    expect(firstCache).toBeTruthy()
    await browser.close()

    reachable = false
    browser = await engine.launchPersistentContext(profile, options)
    page = browser.pages()[0]
    await page.goto(url)
    expect(await page.evaluate(() => fetch('./network-probe').then(() => true, () => false))).toBe(false)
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
    reachable = true
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready
      await registration.update()
    })
    await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.ready).waiting))).toBe(true)
    await expect(page.locator('html')).toHaveAttribute('data-release', '1')
    if (browserName === 'chromium') {
      // Restart the profile so navigation cannot acquire the old worker while its last client closes.
      await browser.close()
      browser = await engine.launchPersistentContext(profile, options)
      page = browser.pages()[0] ?? await browser.newPage()
    } else {
      // Keep WebKit's cache storage process alive as the old worker releases its last client.
      const next = await browser.newPage()
      await page.close()
      page = next
    }
    await page.goto(url)
    await expect.poll(async () => {
      if (await page.locator('html').getAttribute('data-release') !== '2') await page.reload()
      return page.locator('html').getAttribute('data-release')
    }, { timeout: 20_000 }).toBe('2')
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).filter(key => key.startsWith('unfinished-shell:')).length)).toBe(1)
    const names = await page.evaluate(() => caches.keys())
    expect(names).not.toContain(firstCache)
    expect(names).toContain('other-app-cache')
    await expect(page.getByRole('checkbox', { name: '离线创建' })).toBeChecked()

    reachable = false
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-release', '2')
    await expect(page.getByRole('checkbox', { name: '在线创建' })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: '离线创建' })).toBeChecked()
    await expectNarrow(page, '今日')
    for (const title of ['项目', '习惯', '计划', '复盘', '设置']) {
      await page.getByRole('link', { name: title, exact: true }).click()
      await expect(page.getByRole('heading', { name: title, exact: true, level: 1 })).toBeVisible()
      await expectNarrow(page, title)
      if (title === '计划' || title === '复盘') {
        const modes = title === '计划' ? ['月', '季', '年', '目标'] : ['月复盘', '季复盘', '年复盘']
        for (const mode of modes) {
          const button = page.getByRole('button', { name: mode, exact: true })
          await button.click()
          await expect(button).toHaveAttribute('aria-pressed', 'true')
          await expectNarrow(page, title + ' · ' + mode)
        }
      }
    }
    const backup = testInfo.outputPath('downloaded.backup.json')
    const json = await downloadBackup(page, backup)
    expect(json.rows.tasks).toEqual(expect.arrayContaining([
      expect.objectContaining({ title: '离线创建', done: true }),
      expect.objectContaining({ title: '在线创建' }),
    ]))

    await page.getByRole('button', { name: '清空我的全部数据' }).click()
    await page.getByRole('dialog', { name: '确认清空本地数据' }).getByRole('button', { name: '确认清空' }).click()
    await expect(page.getByText('本地数据已清空')).toBeVisible()
    await page.getByRole('link', { name: '今日', exact: true }).click()
    await expect(page.getByRole('checkbox', { name: '离线创建' })).toHaveCount(0)
    await page.getByRole('link', { name: '设置', exact: true }).click()
    await page.getByLabel('选择 JSON 备份').setInputFiles(backup)
    await expect(page.getByText(/任务 2 项/)).toBeVisible()
    await page.getByRole('button', { name: '确认替换并导入' }).click()
    await expect(page.getByText('已导入原生备份')).toBeVisible()
    await page.getByRole('link', { name: '今日', exact: true }).click()
    await page.reload()
    await expect(page.getByRole('checkbox', { name: '离线创建' })).toBeChecked()
    await expect(page.getByRole('checkbox', { name: '在线创建' })).toBeVisible()
  } finally {
    await browser.close()
    await new Promise<void>(resolve => server.close(() => resolve()))
  }
})

async function expectNarrow(page: Page, label: string) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    { message: label + ' 页面级横向溢出' }).toBeLessThanOrEqual(0)
}
async function downloadBackup(page: Page, file: string) {
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 12000 }),
    page.getByRole('button', { name: '下载完整备份' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/^unfinished-.*\.json$/)
  await download.saveAs(file)
  return JSON.parse(await readFile(file, 'utf8'))
}