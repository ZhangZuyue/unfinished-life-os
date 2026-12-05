import { useRef, useState } from 'react'

export function PeriodThemeField({ label, value, save }: { label: string; value: string; save: (value: string) => Promise<void> }) {
  const [status, setStatus] = useState('')
  const revision = useRef(0)
  async function persist(value: string) {
    const write = ++revision.current
    setStatus('保存中')
    try {
      await save(value)
      if (write === revision.current) setStatus(label + '已保存')
    } catch {
      if (write === revision.current) setStatus(label + '保存失败')
    }
  }
  return <div className="plan-theme">
    <label>{label}<input defaultValue={value} onChange={e => void persist(e.currentTarget.value)} /></label>
    <small className="muted" role="status">{status}</small>
  </div>
}

export function PeriodNav({ unit, label, current, move, reset }: {
  unit: string; label: string; current: boolean; move: (step: number) => void; reset: () => void
}) {
  return <div className="plan-week-nav">
    <button className="pill" onClick={() => move(-1)}>上一{unit}</button>
    <strong>{label}</strong>
    <button className="pill" onClick={() => move(1)}>下一{unit}</button>
    {!current && <button className="pill" onClick={reset}>回到本{unit}</button>}
  </div>
}
