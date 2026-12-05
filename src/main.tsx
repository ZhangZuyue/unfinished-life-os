import { EditUndoProvider } from './EditUndoContext'
import { DemoMode } from './DemoMode'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/bricolage-grotesque'
import { Today } from './Today'
import { PlanPage } from './PlanPage'
import { ProjectsPage } from './ProjectsPage'
import { HabitsPage } from './HabitsPage'
import { useCurrentPage } from './PageNav'
import { ReviewPage } from './ReviewPage'
import { VisionPage } from './VisionPage'
import { SettingsPage } from './SettingsPage'
import './style.css'

function App() {
  const page = useCurrentPage()
  return <>
    <div hidden={page !== 'today'}><Today /></div>
    {page === 'habits' && <HabitsPage />}
    {page === 'projects' && <ProjectsPage />}
    {page === 'plan' && <PlanPage />}
    {page === 'vision' && <VisionPage />}
    {page === 'settings' && <SettingsPage />}
    {page === 'review' && <ReviewPage />}
  </>
}

createRoot(document.getElementById('root')!).render(<DemoMode>{key => <EditUndoProvider key={key}><App /></EditUndoProvider>}</DemoMode>)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register(new URL('./sw.js', document.baseURI), { updateViaCache: 'none' })
    .catch(error => console.warn('离线缓存启动失败', error))
}
