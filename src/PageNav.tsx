import { useSyncExternalStore } from 'react'

const labels = { today: '今日', projects: '项目', habits: '习惯' }
type Page = keyof typeof labels

function subscribe(listener: () => void) {
  window.addEventListener('hashchange', listener)
  return () => window.removeEventListener('hashchange', listener)
}

function currentPage(): Page {
  const hash = location.hash
  if (hash === '#habits') return 'habits'
  if (hash === '#projects') return 'projects'
  return 'today'
}

export function useCurrentPage() {
  return useSyncExternalStore(subscribe, currentPage)
}

export function PageNav({ page }: { page: Page }) {
  return <nav className="page-nav" aria-label="页面">
    {Object.entries(labels).map(([route, label]) =>
      <a key={route} href={'#' + route} aria-current={page === route ? 'page' : undefined}>{label}</a>)}
  </nav>
}
