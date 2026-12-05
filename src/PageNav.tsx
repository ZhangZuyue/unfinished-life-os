import { useSyncExternalStore } from 'react'

function subscribe(listener: () => void) {
  window.addEventListener('hashchange', listener)
  return () => window.removeEventListener('hashchange', listener)
}

export function useCurrentPage() {
  return useSyncExternalStore(subscribe, () => location.hash === '#habits' ? 'habits' : 'today')
}

export function PageNav({ page }: { page: 'today' | 'habits' }) {
  return <nav className="page-nav" aria-label="页面">
    <a href="#today" aria-current={page === 'today' ? 'page' : undefined}>今日</a>
    <a href="#habits" aria-current={page === 'habits' ? 'page' : undefined}>习惯</a>
  </nav>
}
