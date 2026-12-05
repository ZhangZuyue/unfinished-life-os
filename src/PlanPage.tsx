import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { PageNav } from './PageNav'
import { GoalTreeView } from './GoalTreeView'
import { MonthView, QuarterView, YearView } from './PlanPeriodViews'
import { WeekPlan } from './WeekPlan'
import { dayKey } from './tasks'
import { readPreferences } from './todayData'
import { quarterKey } from './planPeriods'
import { useReducedMotion } from './todayMotion'

const views = { week: '周', month: '月', quarter: '季', year: '年', goals: '目标' }
type View = keyof typeof views

export function PlanPage() {
  const [day, setDay] = useState(() => dayKey(new Date()))
  const [view, setView] = useState<View>('week')
  const [offset, setOffset] = useState(0)
  const [month, setMonth] = useState(day.slice(0, 7))
  const [quarter, setQuarter] = useState(() => quarterKey(day))
  const [year, setYear] = useState(Number(day.slice(0, 4)))
  const [goalYear, setGoalYear] = useState(year)
  const preferencesRow = useLiveQuery(() => readPreferences())
  const systemReduced = useReducedMotion()
  useEffect(() => {
    const refresh = () => setDay(dayKey(new Date()))
    const interval = window.setInterval(refresh, 1000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  return <div className="app" data-theme={preferencesRow?.theme ?? 'dark'} data-calm={preferencesRow?.calm ?? false}>
    <main className="wrap">
      <PageNav page="plan" />
      <header className="section-header"><div><h1>计划</h1></div></header>
      <div className="prototype-tabs plan-view-tabs" role="group" aria-label="计划视图">
        {Object.entries(views).map(([key, title]) =>
          <button key={key} className="prototype-button" aria-pressed={key === view} onClick={() => setView(key as View)}>{title}</button>)}
      </div>
      {view === 'week' && <WeekPlan day={day} offset={offset} setOffset={setOffset} reduced={systemReduced || Boolean(preferencesRow?.calm)} />}
      {view === 'month' && <MonthView day={day} month={month} change={setMonth} />}
      {view === 'quarter' && <QuarterView day={day} quarter={quarter} change={setQuarter} />}
      {view === 'year' && <YearView day={day} year={year} change={setYear} openMonth={month => { setMonth(month); setView('month') }} />}
      {view === 'goals' && <GoalTreeView day={day} year={goalYear} change={setGoalYear} />}
    </main>
  </div>
}
