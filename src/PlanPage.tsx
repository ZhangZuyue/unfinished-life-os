import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { PageNav } from './PageNav'
import { PlanEditor, type PlanEdit } from './PlanEditor'
import { Card } from './TodayCards'
import { addUnscheduledTask, movePlanTask, readWeekPlan, saveWeekTheme, setWeeklyGoalDone, type MoveDestination } from './plan'
import { db, dayKey, isCompleted, type Task } from './tasks'
import { preferences, weekDates } from './todayData'
import { habitValue } from './habitLogs'
import { useReducedMotion } from './todayMotion'

type Move = NonNullable<Awaited<ReturnType<typeof movePlanTask>>>
const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
function shortDate(date: string) {
  return Number(date.slice(5, 7)) + '/' + Number(date.slice(8, 10))
}
function labelFor(date: string, index: number) {
  return weekdays[index] + ' ' + shortDate(date)
}

export function PlanPage() {
  const [day, setDay] = useState(() => dayKey(new Date()))
  const [offset, setOffset] = useState(0)
  const [editor, setEditor] = useState<PlanEdit>()
  const [error, setError] = useState('')
  const [undo, setUndo] = useState<Move>()
  const [dropDate, setDropDate] = useState<string>()
  const dragged = useRef<Task>(null)
  const board = useRef<HTMLDivElement>(null)
  const previous = useRef(new Map<string, DOMRect>())
  const moves = useRef(new Set<string>())
  const poolInput = useRef<HTMLInputElement>(null)
  const savingPool = useRef(false)
  const saved = useLiveQuery(() => preferences.get('preferences'))
  const dates = weekDates(day, offset)
  const week = dates[0]
  const observed = useLiveQuery(() => readWeekPlan(day, offset), [day, offset])
  const data = observed?.week === week ? observed : undefined
  const reducedMotion = useReducedMotion()
  const reduced = saved?.calm || reducedMotion

  useEffect(() => {
    const refresh = () => setDay(dayKey(new Date()))
    const timer = window.setInterval(refresh, 1000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  useEffect(() => {
    if (!undo) return
    const timer = window.setTimeout(() => setUndo(undefined), 4500)
    return () => clearTimeout(timer)
  }, [undo])
  useLayoutEffect(() => {
    const positions = previous.current
    previous.current = new Map()
    if (reduced) return
    for (const card of board.current?.querySelectorAll<HTMLElement>('[data-plan-task]') ?? []) {
      const start = positions.get(card.dataset.planTask ?? '')
      if (!start) continue
      const end = card.getBoundingClientRect()
      const x = start.left - end.left
      const y = start.top - end.top
      if (Math.abs(x) + Math.abs(y) > 2) card.animate(
        [{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }],
        { duration: 320, easing: 'cubic-bezier(.2,.9,.3,1)' },
      )
    }
  }, [data, reduced])

  async function move(id: string, expected: Task['date'], destination: MoveDestination, reversing = false) {
    if (moves.current.has(id)) return
    moves.current.add(id)
    if (!reduced) {
      for (const card of board.current?.querySelectorAll<HTMLElement>('[data-plan-task]') ?? []) {
        previous.current.set(card.dataset.planTask ?? '', card.getBoundingClientRect())
      }
    }
    try {
      const change = await movePlanTask(db, id, expected, destination)
      if (change) {
        setError('')
        setUndo(reversing ? undefined : change)
      } else {
        previous.current.clear()
        if (reversing) setUndo(undefined)
      }
    } catch { setError('任务安排保存失败，请重试。') }
    finally { moves.current.delete(id) }
  }

  async function addToPool(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = poolInput.current
    if (!input?.value.trim() || savingPool.current) return
    savingPool.current = true
    try {
      await addUnscheduledTask(db, input.value)
      input.value = ''
      setError('')
    } catch { setError('任务保存失败，请重试。') }
    finally { savingPool.current = false }
  }

  function trackDrag(event: DragEvent, task: Task) {
    dragged.current = task
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', task.id)
  }

  function drop(event: DragEvent, date: string | null) {
    const task = dragged.current
    if (!task) return
    event.preventDefault()
    dragged.current = null
    setDropDate(undefined)
    void move(task.id, task.date, date)
  }

  const slots = [{ date: null, label: '待安排' }, ...dates.map((date, index) => ({ date, label: labelFor(date, index) }))]
  return <div className="app" data-theme={saved?.theme ?? 'dark'} data-calm={saved?.calm ?? false}>
    <main className="wrap">
      <header className="today-header"><div><h1>计划</h1><p>把想做的事安排到这一周。</p></div></header>
      <PageNav page="plan" />
      <div className="plan-toolbar">
        <div className="plan-week-nav">
          <button className="pill" onClick={() => setOffset(value => value - 1)}>上一周</button>
          <strong aria-label="当前计划周">{week} 至 {dates[6]}</strong>
          <button className="pill" onClick={() => setOffset(value => value + 1)}>下一周</button>
          {offset !== 0 && <button className="pill" onClick={() => setOffset(0)}>回到本周</button>}
        </div>
        {data && <WeekThemeField key={week} week={week} value={data.theme?.value ?? ''} />}
      </div>
      <div className="plan-scroll" role="region" aria-label="周计划看板" tabIndex={0}>
        <div className="plan-board" ref={board}>
          {slots.map(slot => {
            const tasks = data?.tasks.filter(task => task.date === slot.date) ?? []
            const key = slot.date ?? 'pool'
            return <section key={key} className="plan-column" aria-label={slot.label}
              data-today={slot.date === day} data-drop={dropDate === key}
              onDragOver={event => {
                if (!dragged.current) return
                event.preventDefault()
                event.dataTransfer.dropEffect = 'move'
                setDropDate(key)
              }} onDrop={event => drop(event, slot.date)}>
              <h2>{slot.label}<span>{tasks.length}</span></h2>
              {tasks.map(task => {
                const project = data?.projects.find(item => item.id === task.projectId)
                const done = isCompleted(task)
                const overdue = task.date && task.date < day && !done
                return <article key={task.id} className="plan-task" aria-label={task.title} data-plan-task={task.id}
                  data-done={done} data-dormant={project?.st === 'dormant'} data-overdue={Boolean(overdue)}
                  style={{ borderInlineStartColor: task.c || project?.c }} draggable
                  onDragStart={e => trackDrag(e, task)} onDragEnd={() => { dragged.current = null; setDropDate(undefined) }}>
                  <strong>{task.title}</strong>
                  <small>{[project?.n ?? '未分类', (task.min ?? 20) + ' 分钟',
                    overdue ? '已过期' : '', project?.st === 'dormant' ? '项目休眠' : ''].filter(Boolean).join(' · ')}</small>
                  <select aria-label={'移动「' + task.title + '」'} value="" onChange={e => {
                    const value = e.target.value
                    if (value === 'edit') setEditor({ kind: 'task', date: task.date, task })
                    else if (value) void move(task.id, task.date, value === 'pool' ? null : value === 'postpone' ? { postpone: true } : value)
                  }}>
                    <option value="">移动到…</option>
                    {task.date && <option value="postpone">延期一天</option>}
                    {dates.map((date, i) => <option key={date} value={date} disabled={task.date === date}>{labelFor(date, i)}</option>)}
                    <option value="pool" disabled={task.date === null}>待安排</option><option value="edit">编辑…</option>
                  </select>
                </article>
              })}
              {slot.date === null
                ? <form className="plan-pool" onSubmit={addToPool}>
                  <input ref={poolInput} aria-label="添加待安排任务" placeholder="添加待安排任务" required />
                  <button className="pill" type="submit">添加</button>
                </form>
                : <button className="plan-add" onClick={() => setEditor({ kind: 'task', date: slot.date })}>+ 添加任务</button>}
            </section>
          })}
        </div>
      </div>

      <div className="plan-context">
        <Card label="角色目标" className="teal">
          <h2>角色目标</h2>
          {!data?.goals.length && <p className="muted">这一周还没有角色目标。</p>}
          <ul className="plan-goals">{data?.goals.map(goal => <li key={goal.id}>
            <label><input type="checkbox" checked={goal.done} aria-label={goal.t}
              onChange={e => void setWeeklyGoalDone(db, goal.id, e.target.checked).catch(() => setError('目标保存失败。'))} />
              <span>{goal.t}<small>{goal.role || '未设角色'}</small></span></label>
            <button className="pill" onClick={() => setEditor({ kind: 'goal', week, goal })}>编辑</button>
          </li>)}</ul>
          <button className="pill" onClick={() => setEditor({ kind: 'goal', week })}>添加本周目标</button>
        </Card>
        <Card label="周习惯记录" className="teal">
          <h2>周习惯记录</h2>
          {data?.habits.length ? <table className="habit-grid"><thead><tr><th scope="col">习惯</th>{weekdays.map(name =>
            <th key={name} scope="col">{name.slice(1)}</th>)}</tr></thead>
            <tbody>{data.habits.map(habit => <tr key={habit.id}><th scope="row">{habit.n}</th>{dates.map(date => {
              const value = habitValue(data.logs.find(log => log.habitId === habit.id && log.date === date))
              return <td key={date}><span className={'habit-cell state-' + (habit.type === 'qty' ? Number(value > 0) : value)}>
                {habit.type === 'qty' ? value || '—' : ['', '✓', '休', '—'][value]}
              </span></td>
            })}</tr>)}</tbody>
          </table> : <p className="muted">还没有习惯。</p>}
        </Card>
      </div>
      {error && <p role="alert">{error}</p>}
      {undo && <div className="undo-toast"><span role="status">「{undo.title}」已移到{undo.to ? shortDate(undo.to) : '待安排'}</span>
        <button className="pill" onClick={() => void move(undo.id, undo.to, undo.from, true)}>撤销</button></div>}
      {editor && <PlanEditor edit={editor} parents={data?.parents ?? []} close={() => setEditor(undefined)} />}
    </main>
  </div>
}

function WeekThemeField({ week, value }: { week: string; value: string }) {
  const [status, setStatus] = useState('')
  const revision = useRef(0)

  async function persist(value: string) {
    const write = ++revision.current
    setStatus('保存中')
    try {
      await saveWeekTheme(db, week, value)
      if (write === revision.current) setStatus('周主题已保存')
    } catch {
      if (write === revision.current) setStatus('周主题保存失败')
    }
  }

  return <div className="plan-theme">
    <label>周主题<input defaultValue={value} onChange={e => void persist(e.currentTarget.value)} /></label>
    <small className="muted" role="status">{status}</small>
  </div>
}