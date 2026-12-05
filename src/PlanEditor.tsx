import { useLiveQuery } from 'dexie-react-hooks'
import type { Habit } from './habitLogs'
import type { Project } from './projects'
import { removeGoal, removePlannedTask, type PlanUndo } from './planUndo'
import { useEditUndo } from './EditUndoContext'
import { saveWithUndo } from './editUndo'
import { RoleInput } from './RoleInput'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { db, type Task } from './tasks'
import { savePlanTask, saveWeeklyGoal, type Goal } from './plan'

export type PlanEdit =
  | { kind: 'task'; date: string | null; task?: Task }
  | { kind: 'goal'; week: string; goal?: Goal }

export function PlanEditor({ edit, parents, close, onRemove, tabs }: { edit: PlanEdit; parents: Goal[]; close: () => void; onRemove?: (notice: PlanUndo) => void; tabs?: ReactNode }) {
  const undo = useEditUndo()
  const dialog = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const projects = useLiveQuery(() => db.table<Project>('projects').toArray()) ?? []
  const habits = useLiveQuery(() => db.table<Habit>('habits').toArray()) ?? []
  useEffect(() => { dialog.current?.showModal() }, [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const text = (key: string) => String(fields.get(key) ?? '')
    setBusy(true)
    try {
      const database = db
      if (edit.kind === 'task') {
        const save = () => savePlanTask(database, { title: text('title'), minutes: Number(text('minutes')),
          date: text('date') || null, mini: text('mini'), projectId: text('project') || null,
          habitId: text('habit') || null }, edit.task?.id)
        if (edit.task) undo.offer(text('title'), await saveWithUndo(database, ['tasks', 'projects', 'habits'], [{ table: 'tasks', id: edit.task.id }], save))
        else await save()
      } else {
        const save = () => saveWeeklyGoal(database, edit.week, text('title'), text('role'), text('parent') || null, edit.goal?.id)
        if (edit.goal) undo.offer(text('title'), await saveWithUndo(database, ['goals', 'roles'], [{ table: 'goals', id: edit.goal.id }], save))
        else await save()
      }
      dialog.current?.close()
    } catch (e) { setError(e instanceof Error ? e.message : '保存失败，请重试。') }
    finally { setBusy(false) }
  }

  const title = edit.kind === 'task' ? edit.task ? '编辑任务' : '添加任务' : edit.goal ? '编辑周目标' : '添加周目标'
  return <dialog className="quick-dialog plan-editor" ref={dialog} aria-labelledby="plan-editor-title" onClose={close}>
    <h2 id="plan-editor-title">{title}</h2>
    {tabs}
    <form onSubmit={save}>
      <label>{edit.kind === 'task' ? '行动名称' : '目标内容'}<input name="title" required
        defaultValue={edit.kind === 'task' ? edit.task?.title : edit.goal?.t} /></label>
      {edit.kind === 'task'
        ? <>
          <label>计划分钟<input name="minutes" type="number" required min={1} defaultValue={edit.task?.min ?? 20} /></label>
          <label>日期（可选）<input name="date" type="date" defaultValue={edit.date ?? ''} /></label>
          <label>最小版本（可选）<input name="mini" defaultValue={edit.task?.mini} /></label>
          <label>所属项目<select name="project" key={projects.length} defaultValue={edit.task?.projectId ?? ''}>
            <option value="">未分类</option>{projects.map(project => <option key={project.id} value={project.id}>{project.n}</option>)}
          </select></label>
          <label>关联习惯<select name="habit" key={habits.length} defaultValue={edit.task?.habitId ?? ''}>
            <option value="">不关联</option>{habits.filter(habit => habit.type !== 'qty').map(habit => <option key={habit.id} value={habit.id}>{habit.n}</option>)}
          </select></label>
        </>
        : <>
          <label>角色（可选）<RoleInput value={edit.goal?.role} /></label>
          {parents.length > 0 && <label>上级目标（可选）<select name="parent" defaultValue={edit.goal?.parentId ?? ''}>
            <option value="">无</option>
            {parents.map(parent => <option key={parent.id} value={parent.id}>{parent.t}</option>)}
          </select></label>}
        </>}
      <div className="tools"><button className="primary" type="submit" disabled={busy}>保存</button>
        <button className="pill" type="button" onClick={() => dialog.current?.close()}>取消</button>
        {onRemove && (edit.kind === 'task' ? edit.task : edit.goal) &&
          <button className="pill" type="button" disabled={busy} onClick={async () => {
            if (!confirmDelete) { setConfirmDelete(true); return }
            setBusy(true)
            try {
              onRemove(await (edit.kind === 'task' ? removePlannedTask(db, edit.task!.id) : removeGoal(db, edit.goal!.id)))
              dialog.current?.close()
            } catch (cause) { setError(cause instanceof Error ? cause.message : '删除失败。') }
            finally { setBusy(false) }
          }}>{confirmDelete ? '确认删除' : '删除'}</button>}</div>
      {error && <p role="alert">{error}</p>}
    </form>
  </dialog>
}
