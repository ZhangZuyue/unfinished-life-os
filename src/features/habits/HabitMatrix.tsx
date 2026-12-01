import { useState } from 'react'
import { changeHabit, pauseHabit, saveHabit } from '../../application/actions'
import { Dialog, Field, Fields, displayMinutes, number, option, string } from '../../components/ui'
import type { Habit, State } from '../../domain/model'
import { habitDay, habitProgress } from '../../domain/selectors'
import { periodBounds, weekdayLabel, weekDates } from '../../lib/calendar'

const unitName = { check: '次', minutes: '分钟', quantity: '个' }
const habitFrequency = { daily: '每天', weekdays: '指定星期', weekly: '每周', monthly: '每月', total: '累计' }
export function HabitMatrix({ state, today, anchor = today, full = false, burst, error }: { state: State; today: string; anchor?: string; full?: boolean; burst?: (element: Element, count: number) => void; error: (error: unknown) => void }) {
  const dates = weekDates(anchor, state.settings.weekStart)
  const [edit, setEdit] = useState<{ habit: Habit; date: string; element: HTMLElement }>()
  if (!state.habits.length) return <p className="muted">还没有习惯。</p>
  async function apply(action: 'toggle' | 'add' | 'rest' | 'clear' | 'mark', habit: Habit, date: string, element: HTMLElement, value?: number) {
    const done = await changeHabit(habit.id, date, action, value)
    if (done && ['toggle', 'add', 'mark'].includes(action)) burst?.(element, 12)
  }
  return <>
    <div className={'habit-scroll' + (full ? ' interactive' : '')}><table className="hab"><thead><tr><th scope="col"><span className="sr">习惯</span></th>
      {dates.map(date => <th key={date} scope="col" className={date === today ? 'now' : ''}>{weekdayLabel(date)}</th>)}</tr></thead>
      <tbody>{state.habits.map(habit => {
        const month = periodBounds(anchor, 'month')
        let summary = habit.frequency === 'monthly'
          ? habitProgress(state, habit, month.start, month.end, today)
          : habitProgress(state, habit, dates[0], dates[6], today)
        if (habit.frequency === 'total') {
          const total = state.habitLogs.filter(log => log.habitId === habit.id && log.status === 'done' && log.localDate <= today)
          summary = { ...summary, target: habit.target, achieved: total.reduce((sum, log) => sum + log.value, 0) }
        }
        const period = habit.frequency === 'monthly' ? '本月 ' : habit.frequency === 'total' ? '累计 ' : ''
        const unit = unitName[habit.unit]
        return <tr key={habit.id}><th scope="row" className="n">{habit.title}<small>{period}{displayMinutes(summary.achieved)} / {summary.target || '—'} {unit}{summary.target > 0 && summary.achieved >= summary.target ? ' · 达标' : ''}</small></th>
          {dates.map(date => {
            const { status, value } = habitDay(state, habit, date)
            const future = date > today, disabled = future || status === 'na'
            const label = habit.title + ' ' + date + ' ' + (future ? '未到' : { done: '已完成', rest: '计划休息', missing: '未记录', na: '不适用' }[status])
            const style = ['cell', future ? 'f' : status === 'done' ? 'd' : status === 'rest' ? 'r' : '', date === today ? 't' : ''].join(' ')
            return <td key={date}><button className={style} disabled={disabled} aria-label={label}
              onClick={event => {
                const element = event.currentTarget
                if (habit.unit === 'check' && !full && status !== 'rest') {
                  void apply('toggle', habit, date, element).catch(error)
                } else setEdit({ habit, date, element })
              }}>{disabled ? status === 'na' && !future ? '·' : '' : status === 'done' ? habit.unit === 'check' ? '✓' : displayMinutes(value) : status === 'rest' ? '休' : ''}</button></td>
          })}</tr>
      })}</tbody></table></div>
    {edit && <Dialog title={edit.habit.title + ' · ' + edit.date} close={() => setEdit(undefined)}>
      <Fields label={edit.habit.unit === 'check' ? '确认打卡' : '添加记录'} submit={async form => {
        await apply(edit.habit.unit === 'check' ? 'mark' : 'add', edit.habit, edit.date, edit.element, edit.habit.unit === 'check' ? 1 : number(form, 'value'))
        setEdit(undefined)
      }}>
        {edit.habit.unit !== 'check' && <Field label={'记录' + unitName[edit.habit.unit]}><input name="value" type="number" required min=".01" step=".01" max="525600" autoFocus /></Field>}
        {edit.habit.minimum && <p>最小版本 · {edit.habit.minimum}</p>}
      </Fields>
      <div className="inline-actions">{(['rest', 'clear'] as const).map(action => <button key={action} className="pill" onClick={async () => {
        try { await apply(action, edit.habit, edit.date, edit.element); setEdit(undefined) } catch (e) { error(e) }
      }}>{action === 'rest' ? '计划休息' : '清除手动记录'}</button>)}</div>
    </Dialog>}
  </>
}

export function HabitEditor({ habit, state, today, close }: { habit?: Habit; state: State; today: string; close: () => void }) {
  return <Dialog title={habit ? '编辑习惯' : '添加习惯'} close={close}><Fields submit={async f => {
    await saveHabit({ title: string(f, 'title'), frequency: string(f, 'frequency') as Habit['frequency'],
      weekdays: f.getAll('weekdays').map(Number), target: number(f, 'target'), unit: string(f, 'unit') as Habit['unit'],
      minimum: string(f, 'minimum'), startDate: string(f, 'start'), endDate: option(f, 'end'),
      projectId: option(f, 'project'), roleId: option(f, 'role'), pausedAt: habit?.pausedAt }, habit?.id)
    close()
  }}>
    <Field label="习惯名称"><input name="title" defaultValue={habit?.title} required autoFocus /></Field>
    <div className="form-grid">
      <Field label="频率"><select name="frequency" defaultValue={habit?.frequency ?? 'weekly'}>{Object.entries(habitFrequency).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></Field>
      <Field label="计量单位"><select name="unit" defaultValue={habit?.unit ?? 'check'}>{Object.entries(unitName).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></Field>
      <Field label="目标"><input type="number" name="target" min=".01" max="525600" step=".01" required defaultValue={habit?.target ?? 1} /></Field>
      <Field label="开始日"><input type="date" name="start" required defaultValue={habit?.startDate ?? today} /></Field>
      <Field label="结束日"><input type="date" name="end" defaultValue={habit?.endDate} /></Field>
      <Field label="关联项目"><select name="project" defaultValue={habit?.projectId}><option value="">无</option>{state.projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select></Field>
      <Field label="所属角色"><select name="role" defaultValue={habit?.roleId}><option value="">无</option>{state.roles.filter(r => !r.archivedAt || r.id === habit?.roleId).map(r => <option key={r.id} value={r.id}>{r.title}</option>)}</select></Field>
    </div>
    <fieldset><legend>指定星期</legend><div className="inline-actions">{[1, 2, 3, 4, 5, 6, 0].map(value => <label key={value}><input type="checkbox" name="weekdays" value={value} defaultChecked={habit?.weekdays.includes(value)} />{'日一二三四五六'[value]}</label>)}</div></fieldset>
    <Field label="最小版本"><input name="minimum" defaultValue={habit?.minimum} /></Field>
  </Fields>
  {habit && <Fields label={habit.pausedAt ? '恢复习惯' : '暂停习惯'} submit={async () => { await pauseHabit(habit.id); close() }} />}
  </Dialog>
}

