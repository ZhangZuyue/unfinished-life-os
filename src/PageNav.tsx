import { EditUndoBanner } from './EditUndoContext'
import { QuickEntry } from './QuickEntry'
import { Masthead } from './Masthead'
import { useSyncExternalStore } from 'react'

const labels = { today: '今日', projects: '项目', habits: '习惯', plan: '计划', vision: '愿景', review: '复盘', settings: '设置' }
type Page = keyof typeof labels

function subscribe(listener: () => void) {
  window.addEventListener('hashchange', listener)
  return () => window.removeEventListener('hashchange', listener)
}

function currentPage(): Page {
  const hash = location.hash
  if (hash === '#habits') return 'habits'
  if (hash === '#projects') return 'projects'
  if (hash === '#plan') return 'plan'
  if (hash === '#vision') return 'vision'
  if (hash === '#review') return 'review'
  if (hash === '#settings') return 'settings'
  return 'today'
}

export function useCurrentPage() {
  return useSyncExternalStore(subscribe, currentPage)
}

export function PageNav({ page, quickAdd }: { page: Page; quickAdd?: () => void }) {
  return <><Masthead /><nav className="page-nav" aria-label="页面">
    {Object.entries(labels).map(([route, label]) =>
      <a key={route} href={'#' + route} aria-current={page === route ? 'page' : undefined}>{label}</a>)}
  </nav>
    <EditUndoBanner />
    {page !== 'today' && <QuickEntry key={page} initial={page === 'projects' ? 'project' : page === 'habits' ? 'habit' : 'task'} shortcut={quickAdd} />}
  </>
}
