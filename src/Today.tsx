import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addTask, db, dayKey, isCompleted, setCompleted, type Task } from './tasks'
import { preferences, readToday, savePreference, todayActions, type Energy } from './todayData'
import { PageNav } from './PageNav'
import { FocusCard } from './FocusCard'
import { setFocusTaskCompleted, timerTable } from './focusTimer'
import { canCheckHabit } from './habitLogs'
import { BackupPanel } from './BackupPanel'
import { TodayFireworks } from './TodayFireworks'
import { playTaskCompletion, useReducedMotion } from './todayMotion'
import { Card, ProgressRing, TodayContext } from './TodayCards'

const energyLabels = { low: '低', mid: '普通', high: '充沛' }
const greeting = {
  low: '低精力：只做最小的一步就算数。',
  mid: '先做一件小事，剩下的会跟上来。',
  high: '状态不错，先啃最大的那块。',
}
const dateHeading = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', weekday: 'short', timeZone: 'UTC' })

export function Today() {
  const [date, setDate] = useState(() => dayKey(new Date()))
  const [title, setTitle] = useState('')
  const [habitId, setHabitId] = useState('')
  const [projectId, setProjectId] = useState('')
  const [error, setError] = useState('')
  const [undo, setUndo] = useState<{ task: Task; sessionId?: string }>()
  const [celebration, setCelebration] = useState(false)
  const particles = useRef<HTMLDivElement>(null)
  const systemReduced = useReducedMotion()
  const dialog = useRef<HTMLDialogElement>(null)
  const pending = useRef(new Set<string>())
  useEffect(() => {
    const refresh = () => setDate(dayKey(new Date()))
    const interval = window.setInterval(refresh, 1000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  useEffect(() => {
    if (!undo) return
    const timer = window.setTimeout(() => setUndo(undefined), 4500)
    return () => clearTimeout(timer)
  }, [undo])
  const data = useLiveQuery(() => readToday(date), [date])
  const timer = useLiveQuery(async () => (await timerTable(db).get('current')) ?? null)
  const saved = useLiveQuery(() => preferences.get('preferences'))
  const energy = saved?.energy ?? 'mid'
  const light = saved?.theme === 'light'
  const calm = saved?.calm ?? false
  const reduced = calm || systemReduced
  const availableProjects = data?.projects.filter(project => project.st !== 'dormant' && project.st !== 'completed') ?? []
  const availableHabits = data?.habits.filter(habit => canCheckHabit(habit, data.projects)) ?? []
  const { tasks, percent, done } = todayActions(data?.tasks ?? [], data?.projects ?? [], energy)

  async function submit(event: FormEvent) {
    event.preventDefault()
    try {
      await addTask(db, title, new Date(), habitId || null, projectId || null)
      setTitle('')
      setHabitId('')
      setProjectId('')
      setError('')
      dialog.current?.close()
    } catch { setError('行动保存失败，请检查输入和浏览器存储。') }
  }

  async function toggle(task: Task, completed: boolean, button?: HTMLInputElement, sessionId?: string) {
    if (pending.current.has(task.id)) return
    pending.current.add(task.id)
    try {
      const changed = sessionId ? await setFocusTaskCompleted(db, sessionId, completed)
        : await setCompleted(db, task.id, completed)
      if (!changed) return
      setCelebration(completed && !reduced)
      if (completed && button && particles.current) playTaskCompletion(button, particles.current)
      setUndo(current => completed ? { task, sessionId } : current?.task.id === task.id ? undefined : current)
    } catch { setError('状态保存失败，请重试。') }
    finally { pending.current.delete(task.id) }
  }
  function update(patch: Parameters<typeof savePreference>[0]) {
    void savePreference(patch).catch(() => setError('偏好保存失败，请重试。'))
  }

  return <div className="app" data-theme={light ? 'light' : 'dark'} data-calm={calm} data-focusing={timer?.phase === 'focus' && timer.deadline !== null}>
    {!reduced && <div className="completion-sparks" ref={particles} aria-hidden="true" />}
    {!reduced && percent === 100 && <TodayFireworks light={light} celebrate={celebration} />}
    <main className="wrap">
      <header className="today-header"><div><h1>{dateHeading.format(new Date(date))}</h1><p>{greeting[energy]}</p></div>
        <div className="tools">
          <button className="pill" onClick={() => update({ theme: light ? 'dark' : 'light' })}>{light ? '深色版' : '浅色版'}</button>
          <button className="pill" aria-pressed={calm} onClick={() => update({ calm: !calm })}>减少动效</button>
        </div>
      </header>
      <PageNav page="today" />
      <div className="today-grid">
        <Card className="hero" label="今日进度">
          <h2>今日进度</h2>
          <ProgressRing percent={percent} done={done} total={tasks.length} loading={!data} reduced={reduced} />
          <p className="progress-message">{!tasks.length ? '点“快速添加”开始' : percent === 100 ? (reduced ? '今日清零。' : '今日清零。点一下背景放烟花。') : done ? '动起来了，再来一件？' : '从最上面那一件开始。'}</p>
          <div className="energy" role="group" aria-label="今天的精力">
            {(Object.keys(energyLabels) as Energy[]).map(level =>
              <button key={level} aria-pressed={level === energy} onClick={() => update({ energy: level })}>{energyLabels[level]}</button>)}
          </div>
        </Card>
        <div className="today-column">
          <Card label="今日行动">
            <h2>今日行动</h2>
            {data && !tasks.length && <p className="muted">今天还没有安排任务。</p>}
            <ul className="task-list">{tasks.map((task, index) => {
              const checked = isCompleted(task)
              const project = data?.projects.find(p => p.id === task.projectId)
              const habit = data?.habits.find(h => h.id === task.habitId)
              return <li key={task.id} data-fresh={undo?.task.id === task.id} className={'task' + (checked ? ' done' : index === 0 ? ' current' : '')}>
                <span className="task-dot" style={{ backgroundColor: task.c }} />
                <div className="task-copy"><div className="task-name">{energy === 'low' ? task.mini || task.title : task.title}</div>
                  <div className="task-meta">{energy === 'low' && <span className="minimum">最小行动</span>}
                    {project?.n ?? '未分类'} · 计划 {task.min ?? 20} 分钟{habit && ' · 关联习惯「' + habit.n + '」'}</div>
                </div>
                <label className="check"><input type="checkbox" aria-label={task.title} checked={checked}
                  onChange={e => void toggle(task, e.target.checked, e.currentTarget)} />
                  <svg viewBox="0 0 28 28" aria-hidden="true"><path d="M5 15 L12 22 L23 6" /></svg>
                </label>
              </li>
            })}</ul>
          </Card>
          <FocusCard timer={timer} tasks={tasks} sessions={data?.sessions ?? []} saved={saved}
            onTaskCompletion={(task, complete, sessionId) => void toggle(task, complete, undefined, sessionId)} />
        </div>
        <TodayContext data={data} day={date} />
      </div>
      <div className="backup"><BackupPanel /></div>
      <button type="button" className="quick-add" aria-label="快速添加" onClick={() => dialog.current?.showModal()}>+</button>
      <dialog ref={dialog} className="quick-dialog" aria-label="快速添加行动">
        <h2>快速添加行动</h2>
        <form onSubmit={submit}><label>行动名称<input required value={title} onChange={e => setTitle(e.target.value)} /></label>
          {availableProjects.length > 0 && <label>所属项目<select value={projectId} onChange={e => setProjectId(e.target.value)}>
            <option value="">未分类</option>
            {availableProjects.map(project => <option key={project.id} value={project.id}>{project.n}</option>)}
          </select></label>}
          {availableHabits.length > 0 && <label>关联习惯<select value={habitId} onChange={e => setHabitId(e.target.value)}>
            <option value="">不关联</option>
            {availableHabits.map(habit => <option key={habit.id} value={habit.id}>{habit.n}</option>)}
          </select></label>}
          <button className="primary" type="submit">添加行动</button>
          <button className="pill" type="button" onClick={() => dialog.current?.close()}>关闭</button>
        </form>
        {error && <p role="alert">{error}</p>}
      </dialog>
      {error && <p role="alert">{error}</p>}
      {undo && <div className="undo-toast"><span role="status">完成了「{undo.task.title}」</span>
        <button className="pill" onClick={() => void toggle(undo.task, false, undefined, undo.sessionId)}>撤销</button></div>}
    </main>
  </div>
}
