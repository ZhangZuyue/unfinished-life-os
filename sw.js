const version = "3097174ed32dcc18a459"
const files = ["index.html","assets/bricolage-grotesque-latin-ext-wght-normal-CcLUaPy7.woff2","assets/bricolage-grotesque-latin-wght-normal-DLoelf7F.woff2","assets/bricolage-grotesque-vietnamese-wght-normal-BUzh504Q.woff2","assets/demoData-icDiK6wc.js","assets/index-FOoOYIOs.css","assets/index-rYS4xHTa.js","assets/nativePlugins-Ctb43YHp.js","assets/rolldown-runtime-BLXQ4ufn.js","assets/validation-DWOrZIm_.js","assets/vendor-pPfJ08-K.js","assets/web-C4X9a8US.js","assets/web-CrK-U_hS.js","assets/web-D-kulVhb.js","assets/web-D_VzUyyg.js","assets/web-DuTA1cgq.js","chime.wav","icon-192.png","icon-512.png","manifest.webmanifest"]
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

// The page asks a waiting release to take over when the user accepts the update prompt.
self.addEventListener('message', event => {
  if (event.data?.type === 'skip-waiting') self.skipWaiting()
})

// Tapping a reminder brings the open app forward, or opens it.
self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const open = windows.find(client => client.url.startsWith(scope))
    if (open) return open.focus()
    return self.clients.openWindow(scope)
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
