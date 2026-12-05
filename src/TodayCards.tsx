import type { ReactNode } from 'react'
import type { readToday } from './todayData'

export function Card({ children, className = '', label }: { children: ReactNode; className?: string; label: string }) {
  return <section className={'card ' + className} aria-label={label} onPointerMove={event => {
    if (event.pointerType === 'touch') return
    const rect = event.currentTarget.getBoundingClientRect()
    event.currentTarget.style.setProperty('--x', (event.clientX - rect.left) + 'px')
    event.currentTarget.style.setProperty('--y', (event.clientY - rect.top) + 'px')
  }}>{children}</section>
}

export function ProgressRing({ percent, done, total, loading }: { percent: number | null; done: number; total: number; loading: boolean }) {
  return <div className="ring">
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <circle className="track" cx="60" cy="60" r="54" />
      <circle className="arc" cx="60" cy="60" r="54" pathLength="100" strokeDashoffset={percent == null || percent === 0 ? 101 : 100 - percent} />
    </svg>
    <div className="ring-text"><output>{percent == null ? '—' : percent + '%'}</output>
      <small>{loading ? '读取中' : total ? done + ' / ' + total + ' 完成' : '尚未安排'}</small>
    </div>
  </div>
}

export function TodayContext({ data, day }: { data?: Awaited<ReturnType<typeof readToday>>; day: string }) {
  const projects = data?.projects ?? []
  const habits = data?.habits.filter(h => h.type !== 'qty' && !projects.some(p => p.id === h.projectId && p.st === 'dormant')) ?? []
  const markers = ['', '✓', '休', '—']
  return <div className="today-column">
    <Card label="本周习惯" className="teal"><h2>本周习惯</h2>
      {!habits.length ? <p className="muted">本周还没有习惯。</p> : <table className="habit-grid">
        <thead><tr><th scope="col" aria-label="习惯" />{data?.dates.map((date, i) =>
          <th scope="col" className={date === day ? 'today-date' : ''} key={date}>{'一二三四五六日'[i]}</th>)}</tr></thead>
        <tbody>{habits.map(habit => <tr key={habit.id}><th scope="row">{habit.n}<small>{habit.g}</small></th>
          {data?.dates.map(date => {
            const value = data.logs.find(log => log.habitId === habit.id && log.date === date)?.value ?? 0
            return <td key={date}><span className={'habit-cell state-' + value}>{markers[value]}</span></td>
          })}
        </tr>)}</tbody>
      </table>}
    </Card>
    <Card label="项目" className="teal"><h2>项目</h2>
      {!projects.length ? <p className="muted">还没有项目。</p> : <ul className="project-list">{projects.map(project =>
        <li key={project.id} className={project.st === 'dormant' ? 'dormant' : ''}>
          <span className="task-dot" style={{ backgroundColor: project.c }} />
          <div><strong>{project.n}</strong><small>{project.st === 'dormant' ? '休眠中' : project.nx}</small></div>
        </li>)}</ul>}
    </Card>
  </div>
}
