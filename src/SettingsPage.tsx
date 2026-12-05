import { useEditUndo } from './EditUndoContext'
import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { BackupPanel } from './BackupPanel'
import { FocusDurationFields, focusDefaults } from './FocusDurationFields'
import { PageNav } from './PageNav'
import { Card } from './TodayCards'
import { clearLocalData } from './importStorage'
import { db } from './tasks'
import { readPreferences, savePreferenceWithUndo } from './todayData'

declare const __BUILD_INFO__: { version: string; commit: string; prototypePath: string; prototypeSha: string }

export function SettingsPage() {
  const undo = useEditUndo()
  const saved = useLiveQuery(async () => (await readPreferences()) ?? null)
  const [preferenceStatus, setPreferenceStatus] = useState('')
  const [clearStatus, setClearStatus] = useState('')
  const [clearing, setClearing] = useState(false)
  const clearBusy = useRef(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const defaults = focusDefaults(saved ?? undefined)
  const light = saved?.theme === 'light'
  const calm = saved?.calm ?? false

  async function update(patch: Parameters<typeof savePreferenceWithUndo>[0]) {
    setPreferenceStatus('正在保存偏好')
    try { undo.offer('偏好', await savePreferenceWithUndo(patch)); setPreferenceStatus('偏好已保存') }
    catch { setPreferenceStatus('偏好保存失败，请重试。') }
  }

  async function confirmClear() {
    if (clearBusy.current) return
    clearBusy.current = true
    setClearing(true)
    try {
      const cleared = await clearLocalData(db)
      undo.clear()
      setPreferenceStatus('')
      setClearStatus(cleared ? '本地数据已清空' : '当前没有需要清空的数据')
      dialog.current?.close()
    } catch {
      setClearStatus('清空失败，原有记录已保留。')
      dialog.current?.close()
    } finally {
      clearBusy.current = false
      setClearing(false)
    }
  }

  return <div className="app" data-theme={light ? 'light' : 'dark'} data-calm={calm}>
    <main className="wrap">
      <PageNav page="settings" />
      <header className="section-header"><div><h1>设置</h1><p>偏好与记录保存在当前设备的浏览器中。</p></div></header>
      <div className="settings-grid">
        <Card label="偏好">
          <h2>偏好</h2>
          <fieldset className="settings-fields" disabled={saved === undefined || clearing}>
            <label>主题<select value={light ? 'light' : 'dark'}
              onChange={event => void update({ theme: event.target.value === 'light' ? 'light' : 'dark' })}>
              <option value="dark">深色</option><option value="light">浅色</option>
            </select></label>
            <label className="settings-check"><input type="checkbox" checked={calm}
              onChange={event => void update({ calm: event.target.checked })} />减少动效</label>
            <FocusDurationFields {...defaults} change={(key, value) => void update({ [key]: value })} />
          </fieldset>
          <p className="muted">时长设置在下一次专注开始时生效。</p>
          <p className="muted" role="status">{preferenceStatus}</p>
        </Card>
        {db.isDemo ? <Card label="示例数据"><h2>示例数据</h2><p className="muted">请回到我的数据后使用备份与恢复。</p></Card> : <>
        <div className="backup settings-backup"><BackupPanel /></div>
        <Card label="清空数据">
          <h2>清空数据</h2>
          <p className="muted">清空任务、计划、复盘、打卡、专注记录和偏好，并停止正在进行的计时。清空前会保存一份本机恢复副本。</p>
          <button className="pill settings-danger" onClick={() => { setClearStatus(''); dialog.current?.showModal() }}>
            清空我的全部数据
          </button>
          <p role="status">{clearStatus}</p>
        </Card>
        </>}
      </div>
      <Card label="构建信息" className="build-info teal">
        <h2>构建信息</h2>
        <dl><div><dt>原型基准</dt><dd>{__BUILD_INFO__.version}</dd></div>
          <div><dt>Git Commit</dt><dd><code data-build-commit>{__BUILD_INFO__.commit}</code></dd></div>
          <div><dt>原型文件</dt><dd><code>{__BUILD_INFO__.prototypePath}</code></dd></div>
          <div><dt>原型 SHA-256</dt><dd><code data-prototype-sha>{__BUILD_INFO__.prototypeSha}</code></dd></div></dl>
      </Card>
      <dialog ref={dialog} className="quick-dialog settings-confirm" aria-labelledby="clear-title"
        onCancel={event => { if (clearBusy.current) event.preventDefault() }}>
        <h2 id="clear-title">确认清空本地数据</h2>
        <p>操作完成后应用会回到初始状态。备份与恢复中可找回清空前的记录和偏好。</p>
        <div className="tools">
          <button className="pill" autoFocus disabled={clearing} onClick={() => dialog.current?.close()}>取消</button>
          <button className="pill settings-danger" disabled={clearing} onClick={() => void confirmClear()}>确认清空</button>
        </div>
      </dialog>
    </main>
  </div>
}
