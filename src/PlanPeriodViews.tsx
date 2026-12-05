import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { PlanUndoNotice } from './PlanUndoNotice'
import type { PlanUndo } from './planUndo'
import { Card } from './TodayCards'
import { PlanEditor, type PlanEdit } from './PlanEditor'
import { PeriodNav, PeriodThemeField } from './PlanControls'
import { goalTree } from './plan'
import { projectStatus, type Project } from './projects'
import { db, isCompleted } from './tasks'
import {
  addMonthMilestone, countDone, monthGrid, monthlyTotals, quarterKey, quarterTimeline, readCalendar,
  setMilestoneDone, saveMonthTheme, shiftMonth, type MonthMilestone,
} from './planPeriods'

const dayLabels = ['一', '二', '三', '四', '五', '六', '日']
const monthNumber = (month: string) => Number(month.slice(5, 7))
const monthLabel = (month: string) => month.slice(0, 4) + '年' + monthNumber(month) + '月'

export function MonthView({ day, month, change }: { day: string; month: string; change: (month: string) => void }) {
  const [removedTask, setRemovedTask] = useState<PlanUndo>()
  const [selection, setSelection] = useState(day)
  const [editor, setEditor] = useState<PlanEdit>()
  const result = useLiveQuery(() => readCalendar(month, 1), [month])
  const data = result?.month === month ? result : undefined
  const selected = selection.startsWith(month + '-') ? selection : day.startsWith(month + '-') ? day : month + '-01'
  const calendar = monthGrid(month)
  const tasks = data?.tasks ?? []

  return <>
    <div className="plan-toolbar">
      <PeriodNav unit="月" label={monthLabel(month)} current={day.startsWith(month + '-')}
        move={step => change(shiftMonth(month, step))} reset={() => change(day.slice(0, 7))} />
      {data && <PeriodThemeField key={month} label="月度主题" table="monthThemes" id={month} value={data.themes[0]?.value ?? ''}
        save={(database, value) => saveMonthTheme(database, month, value)} />}
    </div>
    <div className="month-layout">
      <Card label="月历" className="month-calendar">
        <div className="month-days">
          {dayLabels.map(name => <span className="muted month-weekday" key={name}>{name}</span>)}
          {Array.from({ length: calendar.gap }, (_, index) => <span key={index} aria-hidden="true" />)}
          {calendar.days.map(date => {
            const stats = countDone(tasks.filter(task => task.date === date), isCompleted)
            return <button key={date} type="button" aria-label={date + ' · ' + stats.total + ' 项任务'}
              aria-current={date === day ? 'date' : undefined} aria-pressed={date === selected} onClick={() => setSelection(date)}>
              <strong>{Number(date.slice(8))}</strong>{stats.total > 0 && <small>{stats.done}/{stats.total} 完成</small>}
            </button>
          })}
        </div>
      </Card>
      <div className="period-stack">
        <Card label="当天任务">
          <h2>{monthNumber(selected)}月{Number(selected.slice(8))}日 周{dayLabels[(new Date(selected).getUTCDay() + 6) % 7]}</h2>
          {tasks.filter(task => task.date === selected).map(task => <div className="period-item month-task" key={task.id}>
            <i className="task-dot" style={{ backgroundColor: task.c }} />
            <span className={isCompleted(task) ? 'period-done' : ''}>{task.title}</span>
            <button className="prototype-button" onClick={() => setEditor({ kind: 'task', date: selected, task })}>编辑</button>
          </div>)}
          {data && !tasks.some(task => task.date === selected) && <p className="muted">这天还没有安排任务。</p>}
          <button className="prototype-button primary month-add" aria-label="加任务到这天" onClick={() => setEditor({ kind: 'task', date: selected })}>+ 加任务到这天</button>
        </Card>
        <MonthMilestones key={month} month={month} items={data?.milestones ?? []} />
      </div>
    </div>
    {removedTask && <PlanUndoNotice notice={removedTask} dismiss={() => setRemovedTask(undefined)} />}
    {editor && <PlanEditor onRemove={setRemovedTask} edit={editor} parents={[]} close={() => setEditor(undefined)} />}
  </>
}

function MonthMilestones({ month, items }: { month: string; items: MonthMilestone[] }) {
  const [error, setError] = useState('')
  const [removed, setRemoved] = useState<MonthMilestone>()
  const [busy, setBusy] = useState(false)
  const table = db.table<MonthMilestone, string>('milestones')
  async function act(write: () => Promise<unknown>) {
    setBusy(true)
    try { await write(); setError('') }
    catch { setError('里程碑保存失败，请重试。') }
    finally { setBusy(false) }
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const title = String(new FormData(form).get('title') ?? '')
    void act(async () => { await addMonthMilestone(db, month, title); form.reset() })
  }

  return <Card label="本月里程碑" className="teal">
    <h2>本月里程碑</h2>
    {items.length === 0 && <p className="muted period-note">还没有里程碑。写下这个月最想达成的几件事。</p>}
    {items.map(item => <div key={item.id} className="period-item month-milestone">
      <label className={item.done ? 'period-done' : ''}><input type="checkbox" checked={item.done}
        onChange={e => void act(() => setMilestoneDone(db, item.id, e.target.checked))} />{item.t}</label>
      <button className="pill" disabled={busy} type="button" onClick={() => {
        if (window.confirm('删除里程碑「' + item.t + '」？')) void act(async () => {
          const deleted = await db.transaction('rw', table, async () => {
            const current = await table.get(item.id)
            if (current) await table.delete(current.id)
            return current
          })
          if (deleted) setRemoved(deleted)
        })
      }}>删除</button>
    </div>)}
    {removed && <button className="pill" disabled={busy} onClick={() => void act(async () => {
      await table.add(removed)
      setRemoved(undefined)
    })}>撤销删除</button>}
    <form className="period-milestone-form" onSubmit={add}>
      <input name="title" required aria-label="添加里程碑" placeholder="添加里程碑，按回车" />
      <button className="pill" disabled={busy}>添加</button>
    </form>
    {error && <p role="alert">{error}</p>}
  </Card>
}

export function QuarterView({ day, quarter, change }: { day: string; quarter: string; change: (quarter: string) => void }) {
  const projects = useLiveQuery(() => db.table<Project>('projects').toArray()) ?? []
  const timeline = quarterTimeline(quarter, projects, day)
  return <>
    <div className="plan-toolbar"><PeriodNav unit="季"
      label={quarter.slice(0, 4) + ' 年第 ' + (Math.floor((monthNumber(quarter) - 1) / 3) + 1) + ' 季度'}
      current={quarter === quarterKey(day)} move={step => change(shiftMonth(quarter, step * 3))} reset={() => change(quarterKey(day))} /></div>
    <Card label="季度项目时间线" className="teal">
      <h2>项目时间线</h2>
      <div className="timeline-row"><span /><div className="timeline-months">{timeline.months.map(month =>
        <span key={month.month} style={{ width: month.width * 100 + '%' }}>{monthNumber(month.month)} 月</span>)}</div></div>
      {timeline.dated.map(({ project, start, width }) => <div className="timeline-row" key={project.id} data-paused={project.st === 'dormant'}>
        <div><strong>{project.n}</strong><small>{projectStatus[project.st]}</small></div>
        <div className="timeline-track" aria-label={project.n + ' · ' + [project.ps, project.pe].filter(Boolean).join(' 至 ')}>
          <i className="timeline-bar" style={{ insetInlineStart: start * 100 + '%', width: width * 100 + '%', backgroundColor: project.c }} />
          {timeline.today !== null && <i aria-hidden="true" className="timeline-today" style={{ insetInlineStart: timeline.today * 100 + '%' }} />}
        </div>
      </div>)}
      {!timeline.dated.length && <p className="muted">这个季度没有带起止日期的项目。</p>}
      {timeline.undated.length > 0 && <p className="muted">没有起止日期：{timeline.undated.map(project => project.n).join('、')}</p>}
      <p className="muted period-note">给项目设置起止日期（在项目页点“编辑”）后，才会出现在时间线上。</p>
    </Card>
  </>
}

export function YearView({ day, year, change, openMonth }: { day: string; year: number; change: (year: number) => void; openMonth: (month: string) => void }) {
  const first = year + '-01'
  const result = useLiveQuery(() => readCalendar(first, 12), [first])
  const data = result?.month === first ? result : undefined
  const currentYear = Number(day.slice(0, 4))
  const goals = data?.goals ?? []
  const tree = goalTree(goals)
  return <>
    <div className="plan-toolbar"><PeriodNav unit="年" label={year + ' 年'} current={year === currentYear}
      move={step => change(year + step)} reset={() => change(currentYear)} /></div>
    <Card label="年度目标">
      <h2>{year} 年度目标</h2>
      {goals.filter(goal => goal.lv === 'year' && goal.pk === String(year)).map(goal => <div key={goal.id} className="period-item">
        <span>{goal.t}{goal.role && <small>{goal.role}</small>}</span>
        <strong>{Math.round((tree.fractions.get(goal.id) ?? 0) * 100)}%</strong>
      </div>)}
      {data && !goals.some(goal => goal.lv === 'year' && goal.pk === String(year)) && <p className="muted">还没有年度目标。</p>}
    </Card>
    <div className="year-grid" aria-label="年度月份概览">
      {Array.from({ length: 12 }, (_, index) => {
        const month = shiftMonth(first, index)
        const totals = monthlyTotals(month, data?.tasks ?? [], data?.milestones ?? [], goals)
        return <button key={month} className="card year-month" onClick={() => openMonth(month)}>
          <strong className="year-month-title">{index + 1} 月{day.startsWith(month + '-') && '（本月）'}</strong>
          <small>{data?.themes.find(theme => theme.id === month)?.value ?? '未设主题'}</small>
          <small>任务 {totals.tasks.done} / {totals.tasks.total} · 里程碑 {totals.milestones.done} / {totals.milestones.total}
            {totals.goals > 0 && ' · 月度目标 ' + totals.goals}</small>
        </button>
      })}
    </div>
  </>
}
