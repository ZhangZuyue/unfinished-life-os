import { useRef, useState } from 'react'
import { useEditUndo } from './EditUndoContext'
import { saveWithUndo, type EditReceipt } from './editUndo'
import { db, type LifeDatabase } from './tasks'

export function PeriodThemeField({ label, value, table, id, save }: { label: string; value: string; table: 'weekThemes' | 'monthThemes'; id: string; save: (database: LifeDatabase, value: string) => Promise<void> }) {
  const undo = useEditUndo()
  const input = useRef<HTMLInputElement>(null)
  const edits = useRef<{ chain: Promise<EditReceipt | undefined> }>({ chain: Promise.resolve(undefined) })
  const [status, setStatus] = useState('')
  const revision = useRef(0)
  async function persist(value: string) {
    const write = ++revision.current
    setStatus('保存中')
    try {
      const database = db
      const target = edits.current
      const pending = target.chain.catch(() => undefined).then(previous =>
        saveWithUndo(database, [table], [{ table, id }], () => save(database, value), previous))
      target.chain = pending
      const receipt = await pending
      if (write !== revision.current) return
      if (receipt?.changes?.length) undo.offer(label, { restore: async () => {
        await receipt.restore()
        const row = await database.table<{ value: string }>(table).get(id)
        if (input.current) input.current.value = row?.value ?? ''
        setStatus(label + '已撤销保存')
        edits.current = { chain: Promise.resolve(undefined) }
      } })
      setStatus(label + '已保存')
    } catch {
      if (write === revision.current) setStatus(label + '保存失败')
    }
  }
  return <div className="plan-theme">
    <label><span className="sr-only">{label}</span><input placeholder={table === 'weekThemes' ? '本周主题（可选）' : '本月主题（可选）'} ref={input} defaultValue={value} onFocus={() => { edits.current = { chain: Promise.resolve(undefined) } }} onChange={e => void persist(e.currentTarget.value)} /></label>
    <small className="muted" role="status">{status}</small>
  </div>
}

export function PeriodNav({ unit, label, current, move, reset }: {
  unit: string; label: string; current: boolean; move: (step: number) => void; reset: () => void
}) {
  return <div className="plan-week-nav">
    <button className="pill period-arrow" aria-label={'上一' + unit} onClick={() => move(-1)}>‹</button>
    <strong>{label}</strong>
    <button className="pill period-arrow" aria-label={'下一' + unit} onClick={() => move(1)}>›</button>
    {!current && <button className="pill" onClick={reset}>回到本{unit}</button>}
  </div>
}
