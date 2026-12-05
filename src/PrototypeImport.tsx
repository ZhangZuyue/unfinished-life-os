import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './tasks'
import { importPreview, previewFile, restorePrevious } from './importStorage'
import type { BackupPreview } from './importStorage'

export function PrototypeImport() {
  const [plan, setPlan] = useState<BackupPreview>()
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [restore, setRestore] = useState(false)
  const recovery = useLiveQuery(() => db.table('recovery').count())
  async function preview(file?: File) {
    setPlan(undefined)
    setRestore(false)
    setStatus('')
    if (!file) return
    setBusy(true)
    try { setPlan(await previewFile(file)) }
    catch (e) { setStatus(e instanceof SyntaxError ? 'JSON 格式错误' : String(e)) }
    finally { setBusy(false) }
  }
  async function confirm() {
    setBusy(true)
    try {
      if (restore) await restorePrevious(db)
      else if (plan) await importPreview(db, plan)
      setStatus(restore ? '已恢复本地副本' : '已导入 v1 备份')
      setRestore(false)
      setPlan(undefined)
    } catch { setStatus('写入失败，原有记录已保留。') }
    finally { setBusy(false) }
  }

  return <section><h2>原型数据迁移</h2><fieldset disabled={busy}>
    <label>选择 v1 备份<input type="file" accept=".json,application/json" onChange={e => {
      const file = e.target.files?.[0]
      e.target.value = ''
      void preview(file)
    }} /></label>
    {Boolean(recovery) && <button onClick={() => { setRestore(true); setPlan(undefined); setStatus('') }}>恢复上次替换前的副本</button>}
    {plan && <div><p>任务 {plan.rows.tasks.length} 项 · 项目 {plan.rows.projects.length} 个 · 习惯 {plan.rows.habits.length} 个</p>
      <p>逐日记录 {plan.rows.habitLogs.length} 条 · 历史周汇总 {plan.rows.habitWeeks.length} 条（无逐日明细） · 复盘快照 {plan.rows.reviews.length} 份</p>
      {plan.warnings.map(message => <p key={message}>{message}</p>)}</div>}
    {(plan || restore) && <div><p>确认后将替换当前全部工程数据。替换前会自动保存本地副本。</p>
      <button onClick={() => void confirm()}>{restore ? '确认恢复' : '确认替换并导入'}</button>
      <button onClick={() => { setRestore(false); setPlan(undefined); setStatus('') }}>取消</button></div>}
  </fieldset><p aria-live="polite">{status}</p></section>
}