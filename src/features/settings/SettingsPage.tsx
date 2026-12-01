import { useState } from 'react'
import { setSettings } from '../../application/actions'
import { Card, Dialog, Field, Fields, number, string } from '../../components/ui'
import { readState, replaceState } from '../../data/repository'
import { emptyState, type State } from '../../domain/model'
import { download, markdown, serialize, validateBackup } from '../../lib/backup'

export function SettingsPage({ state, today, notify, report }: { state: State; today: string; notify: (message: string) => void; report: (error: unknown) => void }) {
  const [imported, setImported] = useState<State>()
  const [erase, setErase] = useState(false)
  const [fileError, setFileError] = useState('')
  const [reading, setReading] = useState(false)
  const s = state.settings
  const exportJson = (data: State, kind = 'backup') => download('unfinished-' + today + '.' + kind + '.json', serialize(data), 'application/json')
  return <main className="wrap secondary"><header className="page-heading"><h1>设置</h1></header>
    <div className="secondary-grid">
      <Card title="日期、外观与专注" className="c2"><Fields submit={async form => {
        await setSettings({ timezone: string(form, 'zone'), weekStart: number(form, 'week') as 0 | 1,
          theme: string(form, 'theme') as typeof s.theme, motionLevel: form.has('motion') ? 'reduced' : 'full',
          celebrationEnabled: form.has('celebration'), focusDimmingEnabled: form.has('dimming'), focusDurationMinutes: number(form, 'duration') })
        notify('已保存设置')
      }}>
        <Field label="时区"><input name="zone" defaultValue={s.timezone} list="zones" required /><datalist id="zones">{['Asia/Tokyo', 'Asia/Shanghai', 'Europe/London', 'America/New_York', 'UTC'].map(zone => <option value={zone} key={zone} />)}</datalist></Field>
        <Field label="一周从"><select name="week" defaultValue={s.weekStart}><option value="1">星期一</option><option value="0">星期日</option></select></Field>
        <Field label="主题"><select name="theme" defaultValue={s.theme}><option value="dark">深色</option><option value="light">浅色</option><option value="system">跟随系统</option></select></Field>
        <Field label="专注时长（分钟）"><input type="number" name="duration" min="1" max="180" required defaultValue={s.focusDurationMinutes} /></Field>
        <Field label="减少动效"><input name="motion" type="checkbox" defaultChecked={s.motionLevel === 'reduced'} /></Field>
        <Field label="完成庆祝"><input name="celebration" type="checkbox" defaultChecked={s.celebrationEnabled} /></Field>
        <Field label="专注时弱化其他卡片"><input name="dimming" type="checkbox" defaultChecked={s.focusDimmingEnabled} /></Field>
      </Fields></Card>
      <Card title="本地数据" className="c5"><p>记录存放在当前浏览器。使用 JSON 备份迁移或恢复完整记录。</p>
        <div className="inline-actions"><button className="pill" onClick={() => { void readState().then(data => exportJson(data)).catch(report) }}>导出 JSON</button>
          <button className="pill" onClick={() => download('unfinished-' + today + '.md', markdown(state), 'text/markdown')}>导出 Markdown</button></div>
        <Field label="选择 JSON 备份"><input type="file" accept=".json,application/json" disabled={reading} onChange={async event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (!file) return
          setImported(undefined); setFileError(''); setReading(true)
          try { setImported(await validateBackup(file)) } catch (e) { setFileError(e instanceof Error ? e.message : '读取备份失败') }
          finally { setReading(false) }
        }} /></Field>
        <p role="alert" className="form-error">{fileError}</p>
        <button className="pill" onClick={() => setErase(true)}>清空所有数据</button>
      </Card>
    </div>
    {imported && <Dialog title="预览备份" close={() => setImported(undefined)}>
      <p>{imported.tasks.length} 项任务 · {imported.projects.length} 个项目 · {imported.habits.length} 个习惯 · {imported.reviews.length} 份复盘</p>
      <p>确认后会下载当前数据的备份，并用选中的备份替换本地数据。</p>
      <Fields label="备份并替换" submit={async () => { await replaceState(imported, old => exportJson(old, 'before-import')); setImported(undefined); notify('已恢复备份') }} />
    </Dialog>}
    {erase && <Dialog title="清空所有数据" close={() => setErase(false)}><p>此操作会清空当前应用的本地记录。输入「清空」以确认。</p>
      <Fields label="确认清空" submit={async f => {
        if (string(f, 'confirm') !== '清空') throw new Error('请输入「清空」确认')
        await replaceState(emptyState(), old => exportJson(old, 'before-clear')); setErase(false); notify('已清空本地数据')
      }}><Field label="确认文字"><input name="confirm" required autoFocus /></Field></Fields>
    </Dialog>}
  </main>
}

