import { createRoot } from 'react-dom/client'
import '@fontsource-variable/bricolage-grotesque'
import { Today } from './Today'
import { PlanPage } from './PlanPage'
import { ProjectsPage } from './ProjectsPage'
import { HabitsPage } from './HabitsPage'
import { useCurrentPage } from './PageNav'
import './style.css'

function App() {
  const page = useCurrentPage()
  return <>
    <div hidden={page !== 'today'}><Today /></div>
    {page === 'habits' && <HabitsPage />}
    {page === 'projects' && <ProjectsPage />}
    {page === 'plan' && <PlanPage />}
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
