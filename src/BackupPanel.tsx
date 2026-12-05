import { useEditUndo } from './EditUndoContext'
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './tasks'
import { exportBackup, importPreview, previewFile, restorePrevious } from './importStorage'
import type { BackupPreview } from './importStorage'

export function BackupPanel() {
  const undo = useEditUndo()
  const [json, setJson] = useState('')
  const [plan, setPlan] = useState<BackupPreview>()
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [restore, setRestore] = useState(false)
  const recovery = useLiveQuery(() => db.table('recovery').count())
  async function preview(file?: Blob) {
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
      undo.clear()
      setStatus(restore ? '已恢复本地副本' : plan?.format === 'native' ? '已导入原生备份' : '已导入 v1 备份')
      setRestore(false)
      setPlan(undefined)
      setJson('')
    } catch { setStatus('写入失败，原有记录已保留。') }
    finally { setBusy(false) }
  }

  async function download() {
    setBusy(true)
    setStatus('')
    try {
      const { blob, filename } = await exportBackup(db)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setStatus('已生成完整备份')
    } catch {
      setStatus('无法生成备份，请检查本地数据和文件大小。')
    } finally { setBusy(false) }
  }

  return <>
    <section className="card settings-backup" aria-label="备份">
      <h2>备份</h2>
      <p className="muted period-note">数据只存在这台设备的这个浏览器里，清除站点数据会一并删除。建议偶尔下载一份备份保存到别处。</p>
      <button className="prototype-button" disabled={busy} onClick={() => void download()}>下载完整备份</button>
    </section>
    <section className="card teal settings-backup" aria-label="恢复">
    <h2>恢复</h2>
    <p className="muted period-note">粘贴备份内容，或选择 .json 文件。导入前会先校验，出错不会改动现有数据；导入成功后可以撤销。</p>
    <fieldset disabled={busy}>
    <label>选择 JSON 备份<input type="file" accept=".json,application/json" onChange={e => {
      const file = e.target.files?.[0]
      e.target.value = ''
      void preview(file)
    }} /></label>
    <details className="backup-paste">
      <summary>粘贴备份 JSON</summary>
      <label htmlFor="backup-json">备份 JSON</label>
      <textarea id="backup-json" rows={5} value={json} onChange={event => setJson(event.target.value)} />
      <button className="prototype-button" disabled={!json.trim()} onClick={() => void preview(new Blob([json]))}>校验粘贴的备份</button>
    </details>
    {Boolean(recovery) && <button className="prototype-button" onClick={() => { setRestore(true); setPlan(undefined); setStatus('') }}>恢复上次替换前的副本</button>}
    {plan && <div><p>{plan.exportedAt ? `原生备份 · 导出于 ${plan.exportedAt}` : '原型 v1 备份'}</p><p>任务 {plan.rows.tasks.length} 项 · 项目 {plan.rows.projects.length} 个 · 习惯 {plan.rows.habits.length} 个</p>
      <p>逐日记录 {plan.rows.habitLogs.length} 条 · 历史周汇总 {plan.rows.habitWeeks.length} 条（无逐日明细） · 复盘快照 {plan.rows.reviews.length} 份</p>
      <p>角色 {plan.rows.roles.length} 个 · 价值观 {plan.rows.values.length} 条 · 梦想 {plan.rows.dreams.length} 个 · 愿景 {plan.rows.vision.length} 条 · 资源 {plan.rows.resources.length} 个</p>
      {plan.warnings.map(message => <p key={message}>{message}</p>)}</div>}
    {(plan || restore) && <div><p>确认后将替换当前全部工程数据。替换前会自动保存本地副本。</p>
      <button className="prototype-button primary" onClick={() => void confirm()}>{restore ? '确认恢复' : '确认替换并导入'}</button>
      <button className="prototype-button" onClick={() => { setRestore(false); setPlan(undefined); setStatus('') }}>取消</button></div>}
  </fieldset><p aria-live="polite">{status}</p></section></>
}