import { useState } from 'react'
import type { PlanUndo } from './planUndo'

export function PlanUndoNotice({ notice, dismiss, message }: { notice: PlanUndo; dismiss: () => void; message?: string }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return <div className="undo-toast"><span role="status">{error || message || '已删除「' + notice.title + '」'}</span>
    <button className="pill" disabled={busy} onClick={async () => {
      setBusy(true)
      try { await notice.restore(); dismiss() }
      catch { setError('无法撤销，记录已变化。'); setBusy(false) }
    }}>撤销</button>
    <button className="pill" aria-label="关闭提示" onClick={dismiss}>×</button>
  </div>
}
