import { useState } from 'react'
import { saveRecord, scheduleTask } from '../../application/actions'
import { Card, Dialog, Field, Fields, number, option, string } from '../../components/ui'
import type { Goal, Period, State } from '../../domain/model'
import { daily, goalProgress } from '../../domain/selectors'
import { addDays, dateLabel, periodBounds, weekDates } from '../../lib/calendar'
import { RoutinesCard } from './RoutinesCard'
import { HabitMatrix } from '../habits/HabitMatrix'
import type { TaskEdit } from '../tasks/TaskEditor'

export const periodLabels: Record<Period, string> = { week: '周', month: '月', quarter: '季度', year: '年度' }
const periods = Object.keys(periodLabels) as Period[]
export function PeriodSelect({ period, change }: { period: Period; change: (period: Period) => void }) {
  return <div className="segmented" role="group" aria-label="计划周期">{periods.map(p => <button className="pill" key={p} aria-pressed={p === period} onClick={() => change(p)}>{periodLabels[p]}</button>)}</div>
}
export function PlanPage({ state, today, edit, report }: { state: State; today: string; edit: (value: TaskEdit) => void; report: (error: unknown) => void }) {
  const [anchor, setAnchor] = useState(today)
  const [period, setPeriod] = useState<Period>('week')
  const [editor, setEditor] = useState(false)
  const [goalEdit, setGoalEdit] = useState<{ goal?: Goal }>()
  const bounds = periodBounds(anchor, period, state.settings.weekStart)
  const record = state.plans.find(p => p.period === period && p.startDate === bounds.start)
  const goals = state.goals.filter(g => g.startDate <= bounds.end && g.endDate >= bounds.start)
  const backlog = state.tasks.filter(t => !t.archivedAt && t.status === 'open' && !state.items.some(i => i.taskId === t.id && i.status === 'planned'))
  const history = state.events.filter(e => {
    const touches = (value: unknown) => typeof value === 'string' && value >= bounds.start && value <= bounds.end
    return ['rescheduled', 'unscheduled', 'scheduled'].includes(e.type) && (touches(e.localDate) || touches(e.payload.from) || touches(e.payload.to))
  })
  return <main className="wrap secondary"><header className="page-heading"><h1>计划</h1><button className="pill primary" onClick={() => edit({ date: period === 'week' && today >= bounds.start && today <= bounds.end ? today : bounds.start })}>添加任务</button></header>
    <div className="page-heading"><PeriodSelect period={period} change={setPeriod} /><a className="pill" href={'#review/' + period + '/' + anchor}>{periodLabels[period]}复盘</a></div>
    <div className="inline-actions"><button className="pill" onClick={() => setAnchor(addDays(bounds.start, -1))}>上一周期</button>
      <button className="pill" onClick={() => setAnchor(today)}>回到当前</button><button className="pill" onClick={() => setAnchor(addDays(bounds.end, 1))}>下一周期</button>
      <time>{bounds.start} — {bounds.end}</time></div>
    <Card title={periodLabels[period] + '计划'} className="c2" action={<button className="text-button" onClick={() => setEditor(true)}>编辑计划</button>}>
      <p className="preserve">{record?.theme || '尚未填写主题。'}</p>
      {record && ([['里程碑', record.milestones], ['重复行动', record.repeated], ['期限行动', record.deadlines]]).map(([key, value]) => value && <p className="preserve" key={key}><b>{key}</b><br />{value}</p>)}
      {!!record?.goalIds.length && <p>重点 · {record.goalIds.map(id => state.goals.find(g => g.id === id)?.title).filter(Boolean).join('、')}</p>}
    </Card>
    {period === 'week' ? <Card title="七天时间轴" className="c2"><div className="week-board">{weekDates(anchor, state.settings.weekStart).map(date => <section key={date} className={'day-column' + (date === today ? ' current' : '')}
      onDragOver={e => { if (e.dataTransfer.types.includes('application/x-unfinished-task')) e.preventDefault() }}
      onDrop={e => {
        e.preventDefault()
        const [taskId, itemId] = e.dataTransfer.getData('application/x-unfinished-task').split('/')
        if (taskId) void scheduleTask(taskId, date, itemId || undefined).catch(report)
      }}>
      <h3>{dateLabel(date)}</h3><button className="text-button" onClick={() => edit({ date })} aria-label={'添加任务到 ' + date}>＋ 添加</button>
      {daily(state, date).sort((a, b) => (a.task.scheduledStart ?? '99').localeCompare(b.task.scheduledStart ?? '99')).map(({ task, item }) =>
        <button className="calendar-task" key={item.id} draggable={item.status === 'planned'} onDragStart={e => e.dataTransfer.setData('application/x-unfinished-task', task.id + '/' + item.id)} onClick={() => edit({ task, item })}>
          <small>{task.scheduledStart ?? '未设时间'}{item.status === 'completed' ? ' · 已完成' : ''}</small>{task.title}
        </button>)}
    </section>)}</div></Card> : <Card title={period === 'year' ? '十二个月路线图' : period === 'quarter' ? '项目时间线' : '月历与期限'} className="c2">
      {period === 'year' ? <div className="roadmap">{Array.from({ length: 12 }, (_, month) => {
        const start = bounds.start.slice(0, 4) + '-' + String(month + 1).padStart(2, '0') + '-01'
        const monthPlan = state.plans.find(p => p.period === 'month' && p.startDate === start)
        return <button className="calendar-task" key={start} onClick={() => { setAnchor(start); setPeriod('month') }}><b>{month + 1} 月</b>{monthPlan?.theme || monthPlan?.milestones || '查看月计划'}</button>
      })}</div> : period === 'quarter' ? <ul className="clean-list">{state.projects.filter(p => {
        const g = state.goals.find(g => g.id === p.goalId)
        return g && g.startDate <= bounds.end && g.endDate >= bounds.start
      }).map(p => <li className="list-row" key={p.id}><a href={'#projects/' + p.id}>{p.title}</a><span>{state.goals.find(g => g.id === p.goalId)?.startDate} — {state.goals.find(g => g.id === p.goalId)?.endDate}</span></li>)}</ul> :
        <div className="month-board">{Array.from({ length: Number(bounds.end.slice(8)) }, (_, i) => {
          const date = addDays(bounds.start, i)
          return <div className="day-column" key={date}><button className="text-button" onClick={() => edit({ date })} aria-label={'添加任务到 ' + date}>{i + 1}</button>
            {daily(state, date).map(({ task, item }) => <button key={item.id} className="calendar-task" onClick={() => edit({ task, item })}>{task.title}</button>)}
            {state.tasks.filter(t => !t.archivedAt && t.dueDate === date && !daily(state, date).some(r => r.task.id === t.id)).map(t => <button key={t.id} className="calendar-task" onClick={() => edit({ task: t })}>到期 · {t.title}</button>)}
          </div>
        })}</div>}
    </Card>}
    <div className="secondary-grid">
      <Card title="待安排任务" className="c2"><ul className="clean-list">{backlog.map(t => <li key={t.id} className="list-row"><b>{t.title}</b><button className="pill" onClick={() => edit({ task: t, date: today })}>安排</button></li>)}</ul>{!backlog.length && <p className="muted">暂无待安排任务。</p>}</Card>
      <RoutinesCard state={state} today={today} />
      <Card title="目标树" className="c5" action={<button className="text-button" onClick={() => setGoalEdit({})}>添加目标</button>}>
        <ul className="clean-list goal-tree">{goals.filter(g => !goals.some(other => other.id === g.parentId)).map(g => <GoalNode key={g.id} goal={g} state={state} visible={goals} open={goal => setGoalEdit({ goal })} />)}</ul>
        {!goals.length && <p className="muted">此周期尚无目标。</p>}
      </Card>
      {period === 'week' && <Card title="习惯矩阵" className="c4"><HabitMatrix state={state} today={today} anchor={anchor} full error={report} /></Card>}
      <Card title="安排历史" className="c2"><ul className="clean-list">{history.slice().reverse().map(event => <li className="list-row" key={event.id}>
        <b>{state.tasks.find(t => t.id === event.entityId)?.title}</b><span>{String(event.payload.from ?? '待安排')} → {String(event.payload.to ?? '待安排')} · {event.localDate}</span>
      </li>)}</ul>{!history.length && <p className="muted">暂无调整记录。</p>}</Card>
    </div>
    {editor && <Dialog title="编辑周期计划" close={() => setEditor(false)}><Fields submit={async f => {
      await saveRecord('plans', { period, startDate: bounds.start, endDate: bounds.end, theme: string(f, 'theme'),
        milestones: string(f, 'milestones'), repeated: string(f, 'repeated'), deadlines: string(f, 'deadlines'), goalIds: f.getAll('goals').map(String) }, record?.id)
      setEditor(false)
    }}>
      <Field label="主题"><input name="theme" defaultValue={record?.theme} autoFocus /></Field>
      <Field label="重点目标"><select name="goals" multiple defaultValue={record?.goalIds}>{goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}</select></Field>
      <Field label="里程碑"><textarea name="milestones" defaultValue={record?.milestones} /></Field>
      <Field label="重复行动"><textarea name="repeated" defaultValue={record?.repeated} /></Field>
      <Field label="期限行动"><textarea name="deadlines" defaultValue={record?.deadlines} /></Field>
    </Fields></Dialog>}
    {goalEdit && <GoalEditor state={state} goal={goalEdit.goal} period={period} start={bounds.start} end={bounds.end} close={() => setGoalEdit(undefined)} />}
  </main>
}
function GoalNode({ goal, state, visible, open }: { goal: Goal; state: State; visible: Goal[]; open: (goal: Goal) => void }) {
  const children = visible.filter(g => g.parentId === goal.id)
  const value = goalProgress(state, goal)
  const summary = <><b>{goal.title}</b> <small>{periodLabels[goal.period]} · {state.roles.find(r => r.id === goal.roleId)?.title ?? '未关联角色'} · {value === null ? '未设指标' : Math.round(value) + '%'}</small></>
  return <li className="goal-node">{children.length ? <details open><summary>{summary}</summary><div className="goal-body">
    <button className="text-button" onClick={() => open(goal)}>编辑 {goal.title}</button>
    <ul className="clean-list">{children.map(g => <GoalNode key={g.id} goal={g} state={state} visible={visible} open={open} />)}</ul></div></details> : <button className="calendar-task" onClick={() => open(goal)}>{summary}</button>}</li>
}
function GoalEditor({ state, goal, period, start, end, close }: { state: State; goal?: Goal; period: Period; start: string; end: string; close: () => void }) {
  return <Dialog title={goal ? '编辑目标' : '添加目标'} close={close}><Fields submit={async f => {
    await saveRecord('goals', { title: string(f, 'title'), parentId: option(f, 'parent'), roleId: option(f, 'role'), visionId: option(f, 'vision'),
      startDate: string(f, 'start'), endDate: string(f, 'end'), period: string(f, 'period') as Period,
      metric: string(f, 'metric') as Goal['metric'], target: number(f, 'target'), current: number(f, 'current'),
      notes: string(f, 'notes'), status: string(f, 'status') as Goal['status'] }, goal?.id)
    close()
  }}>
    <Field label="目标名称"><input name="title" defaultValue={goal?.title} autoFocus required /></Field>
    <div className="form-grid">
      <Field label="周期"><select name="period" defaultValue={goal?.period ?? period}>{periods.map(p => <option key={p} value={p}>{periodLabels[p]}</option>)}</select></Field>
      <Field label="所属角色"><select name="role" defaultValue={goal?.roleId}><option value="">无</option>{state.roles.filter(r => !r.archivedAt || r.id === goal?.roleId).map(r => <option key={r.id} value={r.id}>{r.title}</option>)}</select></Field>
      <Field label="开始日期"><input name="start" type="date" required defaultValue={goal?.startDate ?? start} /></Field>
      <Field label="结束日期"><input name="end" type="date" required defaultValue={goal?.endDate ?? end} /></Field>
      <Field label="关联愿景"><select name="vision" defaultValue={goal?.visionId}><option value="">无</option>{state.vision.filter(v => v.kind === 'vision').map(v => <option key={v.id} value={v.id}>{v.title}</option>)}</select></Field>
      <Field label="上级目标"><select name="parent" defaultValue={goal?.parentId}><option value="">无</option>{state.goals.filter(g => g.id !== goal?.id).map(g => <option key={g.id} value={g.id}>{g.title}</option>)}</select></Field>
      <Field label="状态"><select name="status" defaultValue={goal?.status ?? 'active'}><option value="active">进行中</option><option value="paused">暂停</option><option value="completed">完成</option></select></Field>
      <Field label="进度指标"><select name="metric" defaultValue={goal?.metric ?? 'manual'}><option value="manual">手动百分比</option><option value="tasks">关联任务</option><option value="quantity">累计指标</option></select></Field>
      <Field label="当前值"><input name="current" type="number" min="0" step=".01" defaultValue={goal?.current ?? 0} /></Field>
      <Field label="目标值"><input name="target" type="number" min="0" step=".01" defaultValue={goal?.target ?? 0} /></Field>
    </div>
    <Field label="备注"><textarea name="notes" defaultValue={goal?.notes} /></Field>
  </Fields></Dialog>
}

