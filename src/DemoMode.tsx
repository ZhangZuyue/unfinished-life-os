import { createContext, useContext, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { db, selectDatabase, userDatabase } from './tasks'

const Mode = createContext({ demo: false, busy: false, error: '', switchMode: () => {} })

export function DemoMode({ children }: { children: (key: string) => ReactNode }) {
  const [demo, setDemo] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const previous = useRef<{ hash: string; scroll: number }>(null)
  const locked = useRef(false)

  async function switchMode() {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setError('')
    try {
      if (demo) {
        const sample = db
        const saved = previous.current
        if (saved) history.replaceState(null, '', location.pathname + location.search + saved.hash)
        flushSync(() => {
          selectDatabase(userDatabase)
          setDemo(false)
        })
        sample.close()
        if (saved) requestAnimationFrame(() => scrollTo(0, saved.scroll))
      } else {
        const { createDemoDatabase } = await import('./demoData')
        const sample = await createDemoDatabase(userDatabase)
        previous.current = { hash: location.hash, scroll: scrollY }
        flushSync(() => {
          selectDatabase(sample)
          setDemo(true)
        })
      }
    } catch { setError('未能载入示例，请重试。') }
    finally { locked.current = false; setBusy(false) }
  }

  return <Mode.Provider value={{ demo, busy, error, switchMode: () => void switchMode() }}>
    {children(demo ? 'demo' : 'mine')}
  </Mode.Provider>
}

export function useDemoMode() {
  return useContext(Mode)
}
