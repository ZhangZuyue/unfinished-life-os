import { useEditUndo } from './EditUndoContext'
import { saveWithUndo } from './editUndo'
import { RoleInput } from './RoleInput'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { projectMode, progressModes, projectStatus, saveProject, type ProgressMode, type Project } from './projects'
import { removeProject } from './entityRemoval'
import type { PlanUndo } from './planUndo'
import { db } from './tasks'

export function ProjectEditor({ project, close, tabs, onRemove }: { project?: Project; close: () => void; tabs?: ReactNode; onRemove?: (notice: PlanUndo) => void }) {
  const undo = useEditUndo()
  const dialog = useRef<HTMLDialogElement>(null)
  const [mode, setMode] = useState<ProgressMode>(project ? projectMode(project) : 'none')
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => { dialog.current?.showModal() }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const get = (field: string) => String(values.get(field) ?? '')
    setBusy(true)
    try {
      const database = db
      const save = () => saveProject(database, {
        name: get('name'), role: get('role'), next: get('next'), start: get('start'), end: get('end'),
        initialStatus: get('status') as 'active' | 'blocked' | 'draft',
        mode, count: Number(get('count')), target: Number(get('target')),
        unit: get('unit'), percentage: Number(get('percentage')), items: get('milestones').split('\n'),
      }, project?.id)
      if (project) undo.offer(get('name'), await saveWithUndo(database, ['projects', 'roles'], [{ table: 'projects', id: project.id }], save))
      else await save()
      dialog.current?.close()
    } catch (e) { setError(e instanceof Error ? e.message : '项目保存失败') }
    finally { setBusy(false) }
  }

  return <dialog ref={dialog} className="quick-dialog project-editor" aria-labelledby="project-editor-title" onClose={close}>
    <div className="quick-heading"><h2 id="project-editor-title" aria-label={project ? '编辑项目' : '新建项目'}>{project ? '编辑' : tabs ? '快速添加' : '新建项目'}</h2>
    {tabs}</div>
    <form onSubmit={submit}>
      <label>名称<input name="name" aria-label="项目名称" required defaultValue={project?.n} /></label>
      <label>角色<RoleInput value={project?.r} /></label>
      <label className="project-field-wide">下一步<input name="next" defaultValue={project?.nx} /></label>
      <label>起始日期（可选）<input name="start" aria-label="开始日期" type="date" defaultValue={project?.ps} /></label>
      <label>结束日期（可选）<input name="end" aria-label="结束日期" type="date" defaultValue={project?.pe} /></label>
      {!project && <label>初始状态<select name="status" defaultValue="active">
        {(['active', 'blocked', 'draft'] as const).map(status => <option key={status} value={status}>{projectStatus[status]}</option>)}
      </select></label>}
      <label>进度方式<select value={mode} onChange={e => setMode(e.target.value as ProgressMode)}>
        {Object.entries(progressModes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      {mode === 'count' && <>
        <label>当前数量<input name="count" type="number" min={0} step="any" required defaultValue={project?.pcur ?? 0} /></label>
        <label>目标数量<input name="target" type="number" min={1} step="any" required defaultValue={project?.ptar || 1} /></label>
        <label>单位<input name="unit" defaultValue={project?.punit} /></label>
      </>}
      {mode === 'check' && <label className="project-field-wide">里程碑（每行一项）
        <textarea name="milestones" rows={4} defaultValue={project?.items?.map(item => item.t).join('\n')} />
      </label>}
      {mode === 'manual' && <label>完成百分比<input name="percentage" type="number" min={0} max={100} step="any"
        required defaultValue={(project?.pv ?? 0) * 100} /></label>}
      <div className="tools project-field-wide"><button className="primary" disabled={busy}>保存项目</button>
        <button type="button" className="pill" onClick={() => dialog.current?.close()}>取消</button>
        {project && onRemove && <button type="button" className="pill" disabled={busy} onClick={async () => {
          if (!deleting) { setDeleting(true); return }
          setBusy(true)
          try { onRemove(await removeProject(db, project.id)); dialog.current?.close() }
          catch { setError('项目删除失败'); setBusy(false) }
        }}>{deleting ? '确认删除' : '删除'}</button>}</div>
      {error && <p className="project-field-wide" role="alert">{error}</p>}
    </form>
  </dialog>
}
