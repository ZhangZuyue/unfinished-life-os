import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { canCheckHabit, habitValue, setManualCheck, type Habit, type HabitLog } from './habitLogs'
import { projectStatus } from './projects'
import { db, dayKey } from './tasks'
import type { readToday } from './todayData'

export function Card({ children, className = '', label }: { children: ReactNode; className?: string; label: string }) {
  return <section className={'card ' + className} aria-label={label} onPointerMove={event => {
    if (event.pointerType === 'touch') return
    const rect = event.currentTarget.getBoundingClientRect()
    event.currentTarget.style.setProperty('--x', (event.clientX - rect.left) + 'px')
    event.currentTarget.style.setProperty('--y', (event.clientY - rect.top) + 'px')
  }}>{children}</section>
}

export function ProgressRing({ percent, done, total, loading, reduced }: { percent: number | null; done: number; total: number; loading: boolean; reduced: boolean }) {
  const output = useRef<HTMLOutputElement>(null)
  const shown = useRef(0)
  useEffect(() => {
    const node = output.current
    if (!node) return
    const target = percent ?? 0
    if (reduced || percent === null || target === shown.current) {
      shown.current = target
      node.textContent = percent === null ? '—' : target + '%'
      return
    }
    const from = shown.current
    const start = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      const progress = Math.min(1, (now - start) / 550)
      shown.current = Math.round(from + (target - from) * progress)
      node!.textContent = shown.current + '%'
      if (progress < 1) frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [percent, reduced])
  return <div className={'ring' + (percent === 100 ? ' full' : '')}>
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <circle className="track" cx="60" cy="60" r="54" />
      <circle className="arc" data-empty={!percent} cx="60" cy="60" r="54" pathLength="100" strokeDashoffset={100 - (percent ?? 0)} />
    </svg>
    <div className="ring-text"><output ref={output} aria-live="off" aria-label={percent == null ? '尚未安排' : percent + '%'}>—</output>
      <small>{loading ? '读取中' : total ? done + ' / ' + total + ' 完成' : '尚未安排'}</small>
    </div>
  </div>
}

export function TodayContext({ data, day, onCheck }: { data?: Awaited<ReturnType<typeof readToday>>; day: string; onCheck: (button: HTMLElement) => void }) {
  const projects = data?.projects ?? []
  const habits = data?.habits.filter(habit => canCheckHabit(habit, projects)) ?? []
  const [error, setError] = useState('')
  const pending = useRef(new Set<string>())
  async function check(habit: Habit, date: string, button: HTMLElement, log?: HabitLog) {
    const key = habit.id + '/' + date
    if (pending.current.has(key)) return
    pending.current.add(key)
    try {
      await setManualCheck(db, habit.id, date, log?.value !== 1)
      if (log?.value !== 1) onCheck(button)
      setError('')
    } catch { setError('习惯打卡保存失败，请重试。') }
    finally { pending.current.delete(key) }
  }

  return <div className="today-column">
    <Card label="本周习惯" className="teal"><h2>本周习惯</h2>
      {!habits.length ? <p className="muted">本周还没有习惯。</p> : <table className="habit-grid">
        <thead><tr><th scope="col" aria-label="习惯" />{data?.dates.map((date, i) =>
          <th scope="col" className={date === day ? 'today-date' : ''} key={date}>{'一二三四五六日'[i]}</th>)}</tr></thead>
        <tbody>{habits.map(habit => <tr key={habit.id}><th scope="row">{habit.n}<small>{habit.g} · 已 {data?.dates.filter(date => habitValue(data.logs.find(log => log.habitId === habit.id && log.date === date)) === 1).length}</small></th>
          {data?.dates.map(date => {
            const log = data.logs.find(log => log.habitId === habit.id && log.date === date)
            const value = habitValue(log)
            const automatic = Boolean(log?.taskIds?.length)
            const description = date > day ? '未到' : log?.value === 1 ? '已手动打卡，点击取消' : automatic
              ? '已自动打卡，点击另存手动打卡' : value === 2 ? '计划休息' : value === 3 ? '不适用' : '未记录'
            return <td key={date}><button type="button" className={'habit-cell state-' + value}
              data-manual={log?.value === 1} disabled={date > day} aria-label={habit.n + ' ' + date}
              aria-pressed={value === 1} aria-description={description} title={description}
              onClick={event => void check(habit, date, event.currentTarget, log)}>{['', '✓', '休', '—'][value]}</button></td>
          })}
        </tr>)}</tbody>
      </table>}
      {error && <p role="alert">{error}</p>}
    </Card>
    <Card label="项目" className="teal"><h2>项目</h2>
      {!projects.length ? <p className="muted">还没有项目。</p> : <ul className="project-list">{projects.filter(project => project.st !== 'completed').slice(0, 5).map(project =>
        <li key={project.id} className={project.st === 'dormant' ? 'dormant' : project.st !== 'active' ? 'inactive-project' : ''}>
          <span className="task-dot" style={{ backgroundColor: project.c }} />
          <div><strong>{project.n}</strong><small>{project.st === 'dormant' ? '休眠中' : projectStatus[project.st]}{project.nx && ' · ' + project.nx}</small>
            {project.lastActivityAt
              ? <small>最近活动 <time dateTime={project.lastActivityAt}>{dayKey(new Date(project.lastActivityAt)) === day
                ? '今天' : dayKey(new Date(project.lastActivityAt))}</time></small>
              : project.last && project.last !== '—' && <small>最近活动 {project.last}</small>}
          </div>
        </li>)}</ul>}
    </Card>
  </div>
}
