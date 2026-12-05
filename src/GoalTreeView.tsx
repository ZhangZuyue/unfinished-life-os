import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Card } from './TodayCards'
import { useEditUndo } from './EditUndoContext'
import { saveWithUndo } from './editUndo'
import { PlanUndoNotice } from './PlanUndoNotice'
import { removeGoal, type PlanUndo } from './planUndo'
import { PeriodNav } from './PlanControls'
import { RoleInput } from './RoleInput'
import { goalLevels, goalLevelLabels, goalTree, saveGoal, setGoalDone, type Goal } from './plan'
import { db } from './tasks'
import { weekDates } from './todayData'

type GoalEdit = { goal?: Goal; parent?: Goal }
function initialDate(day: string, year: number, parent?: Goal) {
  if (parent?.lv === 'month') return day.startsWith(parent.pk + '-') ? day : parent.pk + '-07'
  if (parent?.lv === 'quarter') {
    const start = (Number(parent.pk.slice(-1)) - 1) * 3 + 1
    return parent.pk.slice(0, 4) + '-' + String(start).padStart(2, '0') + '-01'
  }
  const targetYear = parent?.pk.slice(0, 4) ?? String(year)
  return day.startsWith(targetYear + '-') ? day : targetYear + '-01-07'
}

export function GoalTreeView({ day, year, change }: { day: string; year: number; change: (year: number) => void }) {
  const goals = useLiveQuery(() => db.table<Goal>('goals').toArray()) ?? []
  const tree = goalTree(goals)
  const roots = tree.roots(String(year))
  const [removed, setRemoved] = useState<PlanUndo>()
  const [editing, setEditing] = useState<GoalEdit>()
  const [error, setError] = useState('')
  const thisYear = Number(day.slice(0, 4))

  function renderGoal(goal: Goal) {
    const children = tree.children.get(goal.id) ?? []
    const fraction = tree.fractions.get(goal.id) ?? 0
    return <li key={goal.id}>
      <div className="goal-tree-row" role="group" aria-label={goal.t}>
        {children.length > 0 ? <strong className="goal-percent">{Math.round(fraction * 100)}%</strong>
          : <input type="checkbox" checked={goal.done} aria-label={goal.t}
            onChange={e => void setGoalDone(db, goal.id, e.target.checked).catch(() => setError('目标保存失败。'))} />}
        <div className="goal-copy"><strong>{goal.t}</strong>
          <small>{goalLevelLabels[goal.lv]} · {goal.pk}{goal.role && ' · ' + goal.role}</small>
          {children.length > 0 && <div className="focus-track" aria-hidden="true"><i style={{ width: fraction * 100 + '%' }} /></div>}
        </div>
        <div className="tools goal-tree-actions">
          {goal.lv !== 'week' && <button className="pill" onClick={() => setEditing({ parent: goal })}>+ 子目标</button>}
          <button className="pill" onClick={() => setEditing({ goal })}>编辑</button>
        </div>
      </div>
      {children.length > 0 && <ul>{children.map(renderGoal)}</ul>}
    </li>
  }

  return <>
    <div className="plan-toolbar">
      <PeriodNav unit="年" label={year + ' 年'} current={year === thisYear} move={step => change(year + step)} reset={() => change(thisYear)} />
      <button className="pill" onClick={() => setEditing({})}>添加目标</button>
    </div>
    <Card label="目标树" className="teal goal-tree">
      <h2>目标树</h2>
      {roots.length ? <ul>{roots.map(renderGoal)}</ul> : <p className="muted">这一年还没有目标。点右上角“添加目标”，先从一个年度目标开始；没有愿景也可以直接用。</p>}
      {error && <p role="alert">{error}</p>}
    </Card>
    {removed && <PlanUndoNotice notice={removed} dismiss={() => setRemoved(undefined)} />}
    {editing && <GoalEditor onRemove={setRemoved} edit={editing} day={day} year={year} goals={goals} close={() => setEditing(undefined)} />}
  </>
}

function GoalEditor({ edit, day, year, goals, close, onRemove }: { edit: GoalEdit; day: string; year: number; goals: Goal[]; close: () => void; onRemove: (notice: PlanUndo) => void }) {
  const undo = useEditUndo()
  const dialog = useRef<HTMLDialogElement>(null)
  const [level, setLevel] = useState(edit.goal?.lv ?? (edit.parent ? goalLevels[goalLevels.indexOf(edit.parent.lv) + 1] : 'year'))
  const [parent, setParent] = useState(edit.goal?.parentId ?? edit.parent?.id ?? '')
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const date = initialDate(day, year, edit.parent)
  const options = goals.filter(goal => goal.id !== edit.goal?.id && goalLevels.indexOf(goal.lv) < goalLevels.indexOf(level))
  useEffect(() => { dialog.current?.showModal() }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = (key: string) => String(form.get(key) ?? '')
    setBusy(true)
    try {
      const pk = level === 'week' ? weekDates(value('period'))[0]
        : level === 'quarter' ? value('year') + '-Q' + value('quarter')
          : level === 'year' ? value('year') : value('period')
      const database = db
      const save = () => saveGoal(database, { lv: level, pk, t: value('title'), role: value('role'), parentId: parent || null }, edit.goal?.id)
      if (edit.goal) undo.offer(value('title'), await saveWithUndo(database, ['goals', 'roles'], [{ table: 'goals', id: edit.goal.id }], save))
      else await save()
      dialog.current?.close()
    } catch (e) { setError(e instanceof Error ? e.message : '目标保存失败。') }
    finally { setBusy(false) }
  }

  const existingKey = edit.goal?.lv === level ? edit.goal.pk : ''
  const label = edit.goal ? '编辑目标' : '添加目标'
  return <dialog className="quick-dialog plan-editor" ref={dialog} aria-labelledby="goal-editor-title" onClose={close}>
    <h2 id="goal-editor-title">{label}</h2>
    <form onSubmit={submit}>
      <label>目标层级<select value={level} onChange={e => {
        const next = e.target.value as Goal['lv']
        setLevel(next)
        if (!goals.some(goal => goal.id === parent && goalLevels.indexOf(goal.lv) < goalLevels.indexOf(next))) setParent('')
      }}>{goalLevels.map(item => <option key={item} value={item}>{goalLevelLabels[item]}</option>)}</select></label>
      <div className="goal-period-fields" key={level}>
        {(level === 'year' || level === 'quarter') && <label>年份<input name="year" type="number" min={1000} max={9999}
          required defaultValue={existingKey.slice(0, 4) || date.slice(0, 4)} /></label>}
        {level === 'quarter' && <label>季度<select name="quarter" defaultValue={existingKey.slice(-1) ||
          String(Math.floor((Number(date.slice(5, 7)) - 1) / 3) + 1)}>
          {[1, 2, 3, 4].map(value => <option key={value} value={value}>第 {value} 季度</option>)}</select></label>}
        {level === 'month' && <label>月份<input name="period" type="month" required defaultValue={existingKey || date.slice(0, 7)} /></label>}
        {level === 'week' && <label>周内日期<input name="period" type="date" required defaultValue={existingKey || date} /></label>}
      </div>
      <label>目标内容<input name="title" required defaultValue={edit.goal?.t} /></label>
      <label>角色（可选）<RoleInput value={edit.goal?.role ?? edit.parent?.role} /></label>
      <label>上级目标（可选）<select value={parent} onChange={e => setParent(e.target.value)}>
        <option value="">无</option>{options.map(goal => <option key={goal.id} value={goal.id}>{goal.t}</option>)}
      </select></label>
      <div className="tools"><button className="primary" disabled={busy}>保存</button>
        <button className="pill" type="button" onClick={() => dialog.current?.close()}>取消</button>
        {edit.goal && <button className="pill" type="button" disabled={busy} onClick={async () => {
          if (!confirmDelete) { setConfirmDelete(true); return }
          setBusy(true)
          try { onRemove(await removeGoal(db, edit.goal!.id)); dialog.current?.close() }
          catch { setError('目标删除失败。') }
          finally { setBusy(false) }
        }}>{confirmDelete ? '确认删除' : '删除'}</button>}</div>
      {error && <p role="alert">{error}</p>}
    </form>
  </dialog>
}
