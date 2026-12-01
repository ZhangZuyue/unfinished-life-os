import { defineConfig } from 'vite'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

export default defineConfig({
  base: './',
  build: { rollupOptions: { output: { manualChunks: { validation: ['zod'] } } } },
  plugins: [{
    name: 'offline-shell',
    enforce: 'post',
    async generateBundle(_options, bundle) {
      const publicAssets = ['manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png']
      const assets = [...Object.keys(bundle), ...publicAssets]
      const hash = createHash('sha256')
      for (const asset of Object.values(bundle)) hash.update(asset.type === 'chunk' ? asset.code : asset.source)
      for (const asset of publicAssets) hash.update(await readFile('public/' + asset))
      const key = 'unfinished-shell-' + hash.digest('hex').slice(0, 16)
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `
const key = ${JSON.stringify(key)};
const assets = ${JSON.stringify(assets)};
const scope = self.registration.scope;
const urls = assets.map(path => new URL(path, scope).href);
const home = new URL('index.html', scope).href;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(key).then(cache => cache.addAll(urls)));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(name => name.startsWith('unfinished-shell-') && name !== key).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(scope)) return;
  const url = event.request.mode === 'navigate' ? home : event.request.url;
  if (!urls.includes(url)) return;
  event.respondWith(caches.open(key).then(async cache => (await cache.match(url)) || fetch(event.request)));
});
` })
    },
  }],
})

