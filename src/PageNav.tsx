import { useDemoMode } from './DemoMode'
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

export function PageNav({ page }: { page: Page }) {
  const mode = useDemoMode()
  return <><nav className="page-nav" aria-label="页面">
    {Object.entries(labels).map(([route, label]) =>
      <a key={route} href={'#' + route} aria-current={page === route ? 'page' : undefined}>{label}</a>)}
    <button className="pill demo-entry" aria-pressed={mode.demo} disabled={mode.busy} onClick={mode.switchMode}>{mode.demo ? '退出示例' : '看示例'}</button>
  </nav>
    {mode.demo && <aside className="demo-banner"><span>正在看示例数据，所有修改只在本次示例中生效。</span>
      <button className="pill primary" disabled={mode.busy} onClick={mode.switchMode}>回到我的数据</button></aside>}
    {mode.error && <p role="alert">{mode.error}</p>}
  </>
}
