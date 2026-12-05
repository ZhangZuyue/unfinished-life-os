import { createRoot } from 'react-dom/client'
import '@fontsource-variable/bricolage-grotesque'
import { Today } from './Today'
import './style.css'

createRoot(document.getElementById('root')!).render(<Today />)
