import { lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/bricolage-grotesque'
import { Today } from './Today'
import { PlanPage } from './PlanPage'
import { ProjectsPage } from './ProjectsPage'
import { HabitsPage } from './HabitsPage'
import { useCurrentPage } from './PageNav'
import './style.css'

const ReviewPage = lazy(() => import('./ReviewPage').then(module => ({ default: module.ReviewPage })))

function App() {
  const page = useCurrentPage()
  return <>
    <div hidden={page !== 'today'}><Today /></div>
    {page === 'habits' && <HabitsPage />}
    {page === 'projects' && <ProjectsPage />}
    {page === 'plan' && <PlanPage />}
    {page === 'review' && <Suspense fallback={<p>读取复盘...</p>}><ReviewPage /></Suspense>}
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
