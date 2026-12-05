import { useEditUndo } from './EditUndoContext'
import { saveWithUndo } from './editUndo'
import { RoleInput } from './RoleInput'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { saveHabit } from './habits'
import type { Habit } from './habitLogs'
import { removeHabit } from './entityRemoval'
import type { PlanUndo } from './planUndo'
import { db } from './tasks'
import type { Project } from './todayData'

export function HabitEditor({ habit, projects, close, tabs, onRemove }: { habit?: Habit; projects: Project[]; close: () => void; tabs?: ReactNode; onRemove?: (notice: PlanUndo) => void }) {
  const undo = useEditUndo()
  const dialog = useRef<HTMLDialogElement>(null)
  const [type, setType] = useState<Habit['type']>(habit?.type ?? 'daily')
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => { dialog.current?.showModal() }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    setBusy(true)
    try {
      const database = db
      const save = () => saveHabit(database, {
        n: String(values.get('name') ?? ''), role: String(values.get('role') ?? '').trim(),
        min: String(values.get('minimum') ?? '').trim(), projectId: String(values.get('project') ?? '') || null,
        type, target: Number(values.get('target')),
      }, habit?.id)
      if (habit) undo.offer(String(values.get('name')), await saveWithUndo(database, ['habits', 'projects', 'roles'], [{ table: 'habits', id: habit.id }], save))
      else await save()
      dialog.current?.close()
    } catch (e) { setError(e instanceof Error ? e.message : '习惯保存失败') }
    finally { setBusy(false) }
  }

  return <dialog ref={dialog} className="quick-dialog habit-editor" aria-labelledby="habit-editor-title" onClose={close}>
    <div className="quick-heading"><h2 id="habit-editor-title" aria-label={habit ? '编辑习惯' : '新建习惯'}>{habit ? '编辑' : tabs ? '快速添加' : '新建习惯'}</h2>
    {tabs}</div>
    <form onSubmit={submit}>
      <label>名称<input name="name" aria-label="习惯名称" required defaultValue={habit?.n} /></label>
      <label>记录方式<select value={type} disabled={Boolean(habit)} onChange={e => setType(e.target.value as Habit['type'])}>
        <option value="daily">每日打卡</option><option value="week">每周次数</option><option value="qty">累计分钟</option>
      </select></label>
      {type !== 'daily' && <label key={type}>每周目标（{type === 'qty' ? '分钟' : '次'}）
        <input name="target" type="number" required min={1} max={type === 'week' ? 7 : undefined}
          defaultValue={habit?.target || (type === 'qty' ? 60 : 3)} />
      </label>}
      <label>关联项目<select name="project" defaultValue={habit?.projectId ?? ''}><option value="">不关联</option>
        {projects.map(project => <option key={project.id} value={project.id}>{project.n}</option>)}
      </select></label>
      <label>角色<RoleInput value={habit?.role} /></label>
      <label>最小版本<input name="minimum" defaultValue={habit?.min} /></label>
      <div className="tools"><button className="primary" type="submit" disabled={busy}>保存习惯</button>
        <button className="pill" type="button" onClick={() => dialog.current?.close()}>取消</button>
        {habit && onRemove && <button type="button" className="pill" disabled={busy} onClick={async () => {
          if (!deleting) { setDeleting(true); return }
          setBusy(true)
          try { onRemove(await removeHabit(db, habit.id)); dialog.current?.close() }
          catch { setError('习惯删除失败'); setBusy(false) }
        }}>{deleting ? '确认删除习惯及打卡记录' : '删除'}</button>}</div>
      {error && <p role="alert">{error}</p>}
    </form>
  </dialog>
}
