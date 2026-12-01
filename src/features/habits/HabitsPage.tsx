import { useState } from 'react'
import { Card, displayMinutes } from '../../components/ui'
import type { Habit, State } from '../../domain/model'
import { habitProgress } from '../../domain/selectors'
import { addDays, periodBounds } from '../../lib/calendar'
import { HabitEditor, HabitMatrix } from './HabitMatrix'

export function HabitsPage({ state, today, report }: { state: State; today: string; report: (error: unknown) => void }) {
  const [date, setDate] = useState(today)
  const [editor, setEditor] = useState<{ habit?: Habit }>()
  const bounds = periodBounds(date, 'week', state.settings.weekStart)
  return <main className="wrap secondary"><header className="page-heading"><h1>习惯</h1><button className="pill primary" onClick={() => setEditor({})}>添加习惯</button></header>
    <Card title="每周记录" className="c4" action={<div className="inline-actions"><button className="pill" onClick={() => setDate(addDays(date, -7))}>上周</button><button className="pill" onClick={() => setDate(today)}>本周</button><button className="pill" onClick={() => setDate(addDays(date, 7))}>下周</button></div>}>
      <p className="muted">{bounds.start} — {bounds.end}</p><HabitMatrix state={state} today={today} anchor={date} full error={report} />
    </Card>
    <Card title="累计与近期趋势" className="c4"><ul className="clean-list">{state.habits.map(h => {
      const total = state.habitLogs.filter(l => l.habitId === h.id && l.status === 'done')
      const amount = h.unit === 'check' ? new Set(total.map(l => l.localDate)).size : total.reduce((sum, l) => sum + l.value, 0)
      const weeks = [21, 14, 7, 0].map(offset => {
        const b = periodBounds(addDays(today, -offset), 'week', state.settings.weekStart)
        return { date: b.start, ...habitProgress(state, h, b.start, b.end, today) }
      })
      return <li key={h.id} className="list-row"><div><b>{h.title}</b><p className="muted">累计 {displayMinutes(amount)} {h.unit === 'minutes' ? '分钟' : h.unit === 'quantity' ? '个' : '次'}{h.pausedAt ? ' · 已暂停' : ''}</p>
        {h.frequency === 'monthly' && (() => { const month = periodBounds(today, 'month'); const summary = habitProgress(state, h, month.start, month.end, today); return <p>本月 {displayMinutes(summary.achieved)} / {summary.target} {summary.unit}</p> })()}
        <div className="trend">{weeks.map(week => <div key={week.date}><span>{week.date.slice(5)}</span><progress max="100" value={week.target ? Math.min(100, week.achieved / week.target * 100) : 0} aria-label={week.date + ' 达成率'} /><span>{displayMinutes(week.achieved)} / {week.target || '—'}</span></div>)}</div>
      </div><button className="pill" onClick={() => setEditor({ habit: h })}>编辑 {h.title}</button></li>
    })}</ul>{!state.habits.length && <p className="muted">添加习惯后可查看实际记录。</p>}</Card>
    {editor && <HabitEditor habit={editor.habit} state={state} today={today} close={() => setEditor(undefined)} />}
  </main>
}

