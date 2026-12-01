import { useEffect, useRef, useState } from 'react'
import { finishFocus, resetFocus, toggleFocus } from '../../application/actions'
import { Card, Dialog, Field, Fields } from '../../components/ui'
import type { State, Task } from '../../domain/model'
import { remaining, session } from '../../domain/selectors'
import { localDate } from '../../lib/calendar'

const format = (ms: number) => {
  const seconds = Math.ceil(ms / 1000)
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
}
export function FocusTimer({ state, today, suggested, tasks, success, error, announce }: {
  state: State; today: string; suggested?: Task; tasks: Task[];
  success: (anchor: Element | null) => void; error: (error: unknown) => void;
  announce: (message: string) => void;
}) {
  const focus = session(state)
  const [selected, setSelected] = useState('recommended')
  const [now, setNow] = useState(Date.now)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const clock = useRef<HTMLDivElement>(null)
  const running = focus?.status === 'running'
  const deadline = focus?.deadlineAt
  const activeId = focus?.id
  useEffect(() => {
    if (!running || !activeId || deadline === undefined) return
    let committing = false
    let mounted = true
    function tick() {
      const time = Date.now()
      setNow(time)
      if (time >= deadline! && !committing) {
        committing = true
        void finishFocus(activeId!, time).then(done => { if (done && mounted) success(clock.current) })
          .catch(e => { if (mounted) error(e); committing = false })
      }
    }
    const timer = window.setInterval(tick, 200)
    tick()
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('pageshow', tick)
    return () => { mounted = false; clearInterval(timer); document.removeEventListener('visibilitychange', tick); window.removeEventListener('pageshow', tick) }
  }, [activeId, deadline, error, running, success])
  const total = (focus?.plannedSeconds ?? state.settings.focusDurationMinutes * 60) * 1000
  const left = focus ? remaining(focus, Math.max(now, focus.runningSince ?? 0)) : total
  const clockText = format(left)
  useEffect(() => {
    if (!running) return
    document.title = clockText + ' · 专注中'
    return () => { document.title = 'Unfinished · Today' }
  }, [clockText, running])
  const task = selected === 'recommended' ? suggested : tasks.find(t => t.id === selected)
  const count = state.focus.filter(f => f.status === 'completed' && f.endedAt && localDate(Date.parse(f.endedAt), f.timezone) === today).length
  return <Card title="专注" className={'pomo c1' + (running ? ' run' : '')}>
    <div className="clock" ref={clock} role="timer" aria-label="剩余时间">{clockText}</div>
    <div className="pbar" aria-hidden="true"><i style={{ width: 100 * (total - left) / total + '%' }} /></div>
    <div className="pmeta">{focus ? (running ? '专注中：' : '已暂停：') + focus.label : task ? '下一个：' + task.title : '自由专注'}</div>
    <div className="pbtns">
      <button className="pill pstart" aria-disabled={busy} onClick={async () => {
        if (busy) return
        setBusy(true)
        try { if (await toggleFocus(activeId, focus?.status, task?.id)) success(clock.current); setNow(Date.now()) }
        catch (e) { error(e) } finally { setBusy(false) }
      }}>{running ? '暂停' : focus ? '继续' : '开始专注'}</button>
      <button className="pill" disabled={!focus} onClick={() => setConfirm(true)}>重置</button>
      <select className="pill focus-picker" aria-label="下次专注任务" value={task || selected === 'recommended' ? selected : 'free'} onChange={e => setSelected(e.target.value)}>
        <option value="recommended">推荐任务</option><option value="free">自由专注</option>{tasks.map(t => <option value={t.id} key={t.id}>{t.title}</option>)}
      </select>
    </div>
    <div className="pcount">今天完成 {count} 个番茄</div>
    {confirm && focus && <Dialog title="重置专注" close={() => setConfirm(false)}>
      <Fields label="取消本次会话" submit={async form => {
        if (await resetFocus(focus.id, form.has('keep'))) success(clock.current)
        else announce('已重置专注')
        setConfirm(false)
      }}><Field label="保留已记录的有效时间"><input type="checkbox" name="keep" /></Field></Fields>
    </Dialog>}
  </Card>
}

