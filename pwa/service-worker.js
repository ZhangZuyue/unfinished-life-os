const version = 'PWA_VERSION_TOKEN'
const files = [] /* PWA_FILES_TOKEN */
const scope = self.registration.scope
const prefix = 'unfinished-shell:' + scope + ':'
const cacheName = prefix + version
const shell = new URL('index.html', scope).href
const assets = new Set(files.map(file => new URL(file, scope).href))
const entryPaths = new Set([new URL(scope).pathname, new URL(shell).pathname])

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName)
    await cache.addAll([...assets].map(url => new Request(url, { cache: 'reload' })))
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName).map(name => caches.delete(name)))
    await self.clients.claim()
  })())
})

async function cached(key, request) {
  const cache = await caches.open(cacheName)
  return (await cache.match(key)) ?? fetch(request)
}

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (request.mode === 'navigate' && url.origin === self.location.origin && entryPaths.has(url.pathname)) {
    event.respondWith(cached(shell, request))
  } else if (assets.has(url.href)) {
    event.respondWith(cached(url.href, request))
  }
})
