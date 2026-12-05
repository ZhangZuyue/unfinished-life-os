import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Card } from './TodayCards'
import { PlanUndoNotice } from './PlanUndoNotice'
import type { PlanUndo } from './planUndo'
import { HabitEditor } from './HabitEditor'
import { PageNav } from './PageNav'
import { habitRule, habitStatistics, habitStreak, readHabits } from './habits'
import { adjustHabitMinutes, habitIsPaused, habitValue, setHabitStatus, type Habit } from './habitLogs'
import { db, dayKey } from './tasks'
import { playTaskCompletion, useReducedMotion } from './todayMotion'
import { readPreferences, type Project } from './todayData'

const statusLabels = ['未记录', '已完成', '计划休息', '不适用']
const marks = ['', '✓', '休', '—']

export function HabitsPage() {
  const [day, setDay] = useState(() => dayKey(new Date()))
  const [showStreak, setShowStreak] = useState(false)
  const particles = useRef<HTMLDivElement>(null)
  const systemReduced = useReducedMotion()
  const [removed, setRemoved] = useState<PlanUndo>()
  const [editor, setEditor] = useState<Habit | 'new'>()
  const saved = useLiveQuery(() => readPreferences())
  const data = useLiveQuery(() => readHabits(day), [day])
  useEffect(() => {
    const refresh = () => setDay(dayKey(new Date()))
    const interval = window.setInterval(refresh, 1000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  const cards = data?.habits.map(habit => ({
    habit, stats: habitStatistics(habit, day, data.logs, data.summaries),
    paused: habitIsPaused(habit, data.projects),
    project: data.projects.find(project => project.id === habit.projectId),
  }))
  const active = cards?.filter(card => !card.paused) ?? []
  return <div className="app" data-theme={saved?.theme ?? 'dark'} data-calm={saved?.calm ?? false}>
    <main className="wrap">
      <PageNav page="habits" />
      <header className="section-header"><div><h1>习惯</h1>
        <p>{cards ? '本周 ' + active.filter(card => card.stats.achieved).length + ' / ' + active.length + ' 个习惯已达标。没记录的日子不算失败。' : '读取中'}</p>
      </div><button className="pill" onClick={() => setEditor('new')}>新建习惯</button></header>
      {cards?.length === 0 && <p className="muted">还没有习惯。点右下角“+”添加，或点右上角“看示例”。</p>}
      {cards && <button className="pill habit-streak" aria-pressed={showStreak} onClick={() => setShowStreak(!showStreak)}>{showStreak ? '隐藏连续天数' : '显示连续天数'}</button>}
      {!systemReduced && !saved?.calm && <div className="completion-sparks" ref={particles} aria-hidden="true" />}
      {Boolean(cards?.length) && <p className="habit-legend muted">{'实心 = 完成\u3000斜纹 = 计划休息\u3000点线 = 不适用\u3000空 = 还没记录（不算失败）。点格子依次切换；分钟型点一下 +10，Shift+点 − 10。'}</p>}
      <div className="habits-board">{cards?.map(card => <HabitCard key={card.habit.id} {...card} day={day}
        showStreak={showStreak} spark={button => { if (particles.current) playTaskCompletion(button, particles.current, '#14D9C0') }}
        edit={() => setEditor(card.habit)} />)}</div>
      {removed && <PlanUndoNotice notice={removed} dismiss={() => setRemoved(undefined)} />}
      {editor && <HabitEditor onRemove={setRemoved} habit={editor === 'new' ? undefined : editor} projects={data?.projects ?? []}
        close={() => setEditor(undefined)} />}
    </main>
  </div>
}

function HabitCard({ habit, stats, project, paused, day, showStreak, spark, edit }: {
  habit: Habit; stats: ReturnType<typeof habitStatistics>; project?: Project; paused: boolean; day: string; showStreak: boolean; spark: (button: HTMLElement) => void; edit: () => void
}) {
  const [weekDetail, setWeekDetail] = useState('')
  const [subtract, setSubtract] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef(new Set<string>())
  const minutes = habit.type === 'qty'
  const step = habit.step || 10
  const scale = Math.max(1, stats.goal, ...stats.trend.map(week => week.value))

  async function logDay(date: string, reverse: boolean, button: HTMLElement) {
    if (pending.current.has(date)) return
    pending.current.add(date)
    try {
      if (minutes) {
        await adjustHabitMinutes(db, habit.id, date, reverse ? -step : step)
        if (!reverse) spark(button)
      }
      else {
        const value = stats.records.get(date)?.value ?? 0
        const next = ([1, 2, 3, 0] as const)[value] ?? 0
        await setHabitStatus(db, habit.id, date, next)
        if (next === 1) spark(button)
      }
      setError('')
    } catch { setError('记录保存失败，请重试。') }
    finally { pending.current.delete(date) }
  }

  return <Card label={habit.n} className={'teal habit-card' + (paused ? ' paused' : '')}>
    <header className="habit-card-header"><div><h2>{habit.n}</h2>
      <p className="muted">{[habit.role, habitRule(habit.type, habit.target ?? 0), project?.n,
        paused ? '休眠中' : '', habit.min ? '最小版本：' + habit.min : ''].filter(Boolean).join(' · ')}</p>
    </div><p className="habit-progress">{stats.current} / {stats.goal} {stats.unit}{!paused && stats.achieved && ' · 本周达标'}</p>
      <button className="prototype-button" onClick={edit}>编辑</button></header>
    <div className="focus-track habit-progress-track" aria-hidden="true"><i style={{
      width: (stats.goal ? Math.min(1, stats.current / stats.goal) * 100 : 0) + '%',
    }} /></div>
    <div className="habit-week" role="group" aria-label="本周逐日记录">
      {stats.dates.map((date, index) => {
        const log = stats.records.get(date)
        const value = habitValue(log)
        const automatic = !minutes && Boolean(log?.taskIds?.length)
        const description = minutes ? value + ' 分钟' : automatic && log?.value === 1 ? '已手动打卡' : statusLabels[value]
        return <div key={date}><span className={date === day ? 'today-date' : ''}>{'一二三四五六日'[index]}</span>
          <button className={'habit-cell state-' + (minutes ? Number(value > 0) : value)}
            aria-label={habit.n + ' ' + date} aria-description={description + (automatic ? ' · 含任务自动打卡' : '')}
            title={description} aria-pressed={minutes ? undefined : value === 1} disabled={paused || date > day}
            onClick={event => void logDay(date, subtract || event.shiftKey, event.currentTarget)}>
            {minutes ? value || '' : marks[value]}
          </button>
        </div>
      })}
    </div>
    <div className="habit-summary muted">
      <p>{showStreak && !minutes && '连续 ' + habitStreak(day, stats.dates, stats.records) + ' 天 · '}近 7 周累计 {stats.total} {stats.unit}</p>
      {minutes && !paused && <button className="pill habit-subtract" aria-pressed={subtract} onClick={() => setSubtract(!subtract)}>
        {subtract ? '点击日期 −' : '点击日期 +'}{step} 分钟
      </button>}
    </div>
    <ul className="habit-trend" aria-label="近 7 周趋势">{stats.trend.map(week => {
      const note = week.source === 'summary' ? '（周汇总）' : week.source === 'empty' ? '（无记录）' : ''
      const detail = week.week + ' ' + week.value + ' ' + stats.unit + note
      return <li key={week.week} aria-label={detail}>
        <button className="habit-bar" aria-label={detail} title={detail} aria-pressed={weekDetail === detail}
          onClick={() => setWeekDetail(weekDetail === detail ? '' : detail)}>
          <i aria-hidden="true" style={{ height: Math.max(3, 100 * week.value / scale) + '%' }} />
        </button>
      </li>
    })}</ul>
    {weekDetail && <p className="habit-trend-detail muted" role="status">{weekDetail}</p>}
    {error && <p role="alert">{error}</p>}
  </Card>
}
