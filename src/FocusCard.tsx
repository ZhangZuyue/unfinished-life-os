import { useEffect, useRef, useState } from 'react'
import { Card } from './TodayCards'
import { breakDurations, changeTimer, focusDurations, minute, remainingTime, type FocusSession, type FocusTimer } from './focusTimer'
import { db, isCompleted, type Task } from './tasks'
import { savePreference, type Preferences } from './todayData'

type Props = {
  timer: FocusTimer | null | undefined
  tasks: Task[]
  sessions: FocusSession[]
  saved: Preferences | undefined
  onTaskCompletion: (task: Task, completed: boolean, sessionId: string) => void
}

export function FocusCard({ timer, tasks, sessions, saved, onTaskCompletion }: Props) {
  const [selection, setSelection] = useState<string>()
  const [now, setNow] = useState(Date.now)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const settling = useRef(false)
  const deadline = timer?.deadline ?? null
  useEffect(() => {
    if (deadline === null) return
    function refresh() {
      const time = Date.now()
      setNow(time)
      if (deadline === null || time < deadline || settling.current) return
      settling.current = true
      void changeTimer(db, { type: 'tick' }, time)
        .then(() => setError(''))
        .catch(() => setError('专注记录保存失败，稍后会重试。'))
        .finally(() => { settling.current = false })
    }

    const interval = window.setInterval(refresh, 250)
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(interval)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [deadline])

  const focusMin = focusDurations.find(value => value === saved?.focusMin) ?? 25
  const breakMin = breakDurations.find(value => value === saved?.breakMin) ?? 5
  const activeTasks = tasks.filter(task => !isCompleted(task))
  const selected = selection === '' || activeTasks.some(task => task.id === selection) ? selection : activeTasks[0]?.id
  const duration = timer?.duration ?? focusMin * minute
  const remaining = timer ? remainingTime(timer, now) : duration
  const resting = timer?.phase === 'break'
  const running = deadline !== null
  const seconds = Math.ceil(remaining / 1000)
  const clock = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0')

  useEffect(() => {
    if (!running) return
    const before = document.title
    document.title = clock + (resting ? ' · 休息中' : ' · 专注中')
    return () => { document.title = before }
  }, [clock, resting, running])

  async function perform(command: Parameters<typeof changeTimer>[1]) {
    setBusy(true)
    const time = Date.now()
    setNow(time)
    try {
      await changeTimer(db, command, time)
      setError('')
    } catch { setError('计时状态保存失败，请重试。') }
    finally { setBusy(false) }
  }

  async function changeDuration(key: 'focusMin' | 'breakMin', value: number) {
    setBusy(true)
    try { await savePreference({ [key]: value }); setError('') }
    catch { setError('计时偏好保存失败，请重试。') }
    finally { setBusy(false) }
  }

  const latest = sessions.reduce<FocusSession | undefined>((newest, session) =>
    !newest || Date.parse(session.at) >= Date.parse(newest.at) ? session : newest, undefined)
  const linkedTask = tasks.find(task => task.id === latest?.taskId)
  const canUndo = Boolean(linkedTask && isCompleted(linkedTask) && linkedTask.completedByFocusSessionId === latest?.id)
  const taskId = (timer ? timer.taskId : selected) ?? ''
  return <Card label="专注记录" className={'focus-card' + (resting ? ' teal resting' : '') + (running ? ' running' : '')}>
    <h2>{resting ? '休息' : '专注'}</h2>
    <div className="focus-number" role="timer" aria-label="剩余时间">{clock}</div>
    <div className="focus-track" aria-hidden="true"><i style={{ width: (100 * (duration - remaining) / duration) + '%' }} /></div>
    {timer && <p className="muted">{resting ? '休息中，放松一下' :
      (running ? '专注中：' : '已暂停：') + (timer.taskTitle ?? '自由练习')}</p>}
    <fieldset className="focus-controls" disabled={busy || timer === undefined}>
      <label className="focus-task">专注任务<select disabled={Boolean(timer)} value={taskId}
        onChange={e => setSelection(e.target.value)}>
        <option value="">自由练习（不关联任务）</option>
        {timer?.taskId && !activeTasks.some(task => task.id === timer.taskId) &&
          <option value={timer.taskId}>{timer.taskTitle}</option>}
        {activeTasks.map(task => <option key={task.id} value={task.id}>{task.title}</option>)}
      </select></label>
      <label>专注时长<select disabled={Boolean(timer)} value={focusMin}
        onChange={e => void changeDuration('focusMin', Number(e.target.value))}>
        {focusDurations.map(value => <option key={value} value={value}>{value} 分钟</option>)}
      </select></label>
      <label>休息时长<select disabled={Boolean(timer)} value={breakMin}
        onChange={e => void changeDuration('breakMin', Number(e.target.value))}>
        {breakDurations.map(value => <option key={value} value={value}>{value ? value + ' 分钟' : '不休息'}</option>)}
      </select></label>
      <div className="focus-buttons">
        <button className="pill focus-start" onClick={() => void perform(timer
          ? { type: running ? 'pause' : 'resume', timer }
          : { type: 'start', focusMin, breakMin, taskId: selected || null })}>
          {running ? '暂停' : timer ? '继续' : '开始专注'}
        </button>
        {timer && !resting && duration - remaining >= minute &&
          <button className="pill" onClick={() => void perform({ type: 'finish', timer })}>提前结束并记录</button>}
        {timer && <button className="pill" onClick={() => void perform({ type: 'reset', timer })}>{resting ? '跳过休息' : '重置'}</button>}
      </div>
    </fieldset>
    {timer === null && latest && linkedTask && (canUndo || !isCompleted(linkedTask)) &&
      <button className="pill" onClick={() => onTaskCompletion(linkedTask, !canUndo, latest.id)}>
        {canUndo ? '撤销完成「' + linkedTask.title + '」' : '标记「' + linkedTask.title + '」已完成'}
      </button>}
    <p className="muted focus-total">今天专注 {sessions.reduce((sum, session) => sum + session.min, 0)} 分钟 · {sessions.length} 个番茄</p>
    {error && <p role="alert">{error}</p>}
  </Card>
}
