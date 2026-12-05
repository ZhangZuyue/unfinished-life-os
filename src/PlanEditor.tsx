import { RoleInput } from './RoleInput'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { db, type Task } from './tasks'
import { savePlanTask, saveWeeklyGoal, type Goal } from './plan'

export type PlanEdit =
  | { kind: 'task'; date: string | null; task?: Task }
  | { kind: 'goal'; week: string; goal?: Goal }

export function PlanEditor({ edit, parents, close }: { edit: PlanEdit; parents: Goal[]; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { dialog.current?.showModal() }, [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const text = (key: string) => String(fields.get(key) ?? '')
    setBusy(true)
    try {
      if (edit.kind === 'task') {
        await savePlanTask(db, { title: text('title'), minutes: Number(text('minutes')),
          date: edit.task ? undefined : edit.date }, edit.task?.id)
      } else {
        await saveWeeklyGoal(db, edit.week, text('title'), text('role'), text('parent') || null, edit.goal?.id)
      }
      dialog.current?.close()
    } catch (e) { setError(e instanceof Error ? e.message : '保存失败，请重试。') }
    finally { setBusy(false) }
  }

  const title = edit.kind === 'task' ? edit.task ? '编辑任务' : '添加任务' : edit.goal ? '编辑周目标' : '添加周目标'
  return <dialog className="quick-dialog plan-editor" ref={dialog} aria-labelledby="plan-editor-title" onClose={close}>
    <h2 id="plan-editor-title">{title}</h2>
    <form onSubmit={save}>
      <label>{edit.kind === 'task' ? '行动名称' : '目标内容'}<input name="title" required
        defaultValue={edit.kind === 'task' ? edit.task?.title : edit.goal?.t} /></label>
      {edit.kind === 'task'
        ? <label>计划分钟<input name="minutes" type="number" required min={1} defaultValue={edit.task?.min ?? 20} /></label>
        : <>
          <label>角色（可选）<RoleInput value={edit.goal?.role} /></label>
          {parents.length > 0 && <label>上级目标（可选）<select name="parent" defaultValue={edit.goal?.parentId ?? ''}>
            <option value="">无</option>
            {parents.map(parent => <option key={parent.id} value={parent.id}>{parent.t}</option>)}
          </select></label>}
        </>}
      <div className="tools"><button className="primary" type="submit" disabled={busy}>保存</button>
        <button className="pill" type="button" onClick={() => dialog.current?.close()}>取消</button></div>
      {error && <p role="alert">{error}</p>}
    </form>
  </dialog>
}
