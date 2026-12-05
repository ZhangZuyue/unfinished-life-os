import { useEditUndo } from './EditUndoContext'
import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useDemoMode } from './DemoMode'
import { dayKey } from './tasks'
import { readPreferences, savePreferenceWithUndo } from './todayData'

const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'short', timeZone: 'UTC' })
const greeting = {
  low: '低精力：只做最小的一步就算数。',
  mid: '先做一件小事，剩下的会跟上来。',
  high: '状态不错，先啃最大的那块。',
}

export function Masthead() {
  const [date, setDate] = useState(() => dayKey(new Date()))
  const [error, setError] = useState('')
  const undo = useEditUndo()
  const mode = useDemoMode()
  const prefs = useLiveQuery(readPreferences)
  useEffect(() => {
    const refresh = () => setDate(dayKey(new Date()))
    const interval = setInterval(refresh, 1000)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', refresh) }
  }, [])

  function update(patch: Parameters<typeof savePreferenceWithUndo>[0]) {
    void savePreferenceWithUndo(patch).then(receipt => { undo.offer('偏好', receipt); setError('') }).catch(() => setError('偏好保存失败，请重试。'))
  }
  return <>
    <header className="today-header"><div><h1>{Number(date.slice(5, 7))}月{Number(date.slice(8))}日 {weekday.format(new Date(date))}</h1><p>{greeting[prefs?.energy ?? 'mid']}</p></div>
      <div className="tools">
        <button className="pill" aria-pressed={mode.demo} disabled={mode.busy} onClick={mode.switchMode}>{mode.demo ? '退出示例' : '看示例'}</button>
        <button className="pill" onClick={() => update({ theme: prefs?.theme === 'light' ? 'dark' : 'light' })}>{prefs?.theme === 'light' ? '深色版' : '浅色版'}</button>
        <button className="pill" aria-pressed={prefs?.calm ?? false} onClick={() => update({ calm: !prefs?.calm })}>减少动效</button>
      </div>
    </header>
    {mode.demo && <aside className="demo-banner"><span>正在看示例数据，这里的任何修改都不会保存，也不会影响你的数据。</span>
      <button className="prototype-button primary" disabled={mode.busy} onClick={mode.switchMode}>回到我的数据</button></aside>}
    {(mode.error || error) && <p role="alert">{mode.error || error}</p>}
  </>
}
