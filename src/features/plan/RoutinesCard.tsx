import { useState } from 'react'
import { saveRecord } from '../../application/actions'
import { Card, Dialog, Field, Fields, numeric, option, string } from '../../components/ui'
import type { Routine, State } from '../../domain/model'

const days = [1, 2, 3, 4, 5, 6, 0]
export function RoutinesCard({ state, today }: { state: State; today: string }) {
  const [editor, setEditor] = useState<{ routine?: Routine }>()
  const rule = editor?.routine
  return <Card title="重复行动规则" className="c2" action={<button className="text-button" onClick={() => setEditor({})}>添加重复规则</button>}>
    {state.routines.length ? <ul className="clean-list">{state.routines.map(r => <li key={r.id} className="list-row"><div><b>{r.title}</b><div className="muted">
      {r.weekdays.length === 7 ? '每日' : days.filter(day => r.weekdays.includes(day)).map(day => '周' + '日一二三四五六'[day]).join('、')}
      {r.paused && ' · 已暂停'}{r.projectId && ' · ' + state.projects.find(p => p.id === r.projectId)?.title}
    </div></div><button className="text-button" onClick={() => setEditor({ routine: r })}>编辑</button></li>)}</ul> : <p className="muted">暂无重复规则。</p>}
    {editor && <Dialog title={rule ? '编辑重复规则' : '添加重复规则'} close={() => setEditor(undefined)}>
      <Fields submit={async data => {
        await saveRecord('routines', { title: string(data, 'title'), startDate: string(data, 'start'), endDate: option(data, 'end'),
          projectId: option(data, 'project'), goalId: option(data, 'goal'), weekdays: data.getAll('days').map(Number),
          estimateMinutes: numeric(data, 'estimate'), scheduledStart: option(data, 'time'), minimumAction: string(data, 'minimum'),
          minimumEstimateMinutes: numeric(data, 'minEstimate'), paused: data.has('paused') }, rule?.id)
        setEditor(undefined)
      }}>
        <Field label="行动名称"><input name="title" required autoFocus defaultValue={rule?.title} /></Field>
        <fieldset><legend>重复星期</legend><div className="inline-actions">{days.map(day => <label key={day}><input name="days" type="checkbox" value={day} defaultChecked={!rule || rule.weekdays.includes(day)} />周{'日一二三四五六'[day]}</label>)}</div></fieldset>
        <div className="form-grid">
          <Field label="开始日"><input type="date" name="start" required defaultValue={rule?.startDate ?? today} /></Field>
          <Field label="结束日"><input type="date" name="end" defaultValue={rule?.endDate} /></Field>
          <Field label="开始时间"><input type="time" name="time" defaultValue={rule?.scheduledStart} /></Field>
          <Field label="预计分钟"><input type="number" name="estimate" min="0" defaultValue={rule?.estimateMinutes} /></Field>
          <Field label="关联项目"><select name="project" defaultValue={rule?.projectId}><option value="">无</option>{state.projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select></Field>
          <Field label="关联目标"><select name="goal" defaultValue={rule?.goalId}><option value="">无</option>{state.goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}</select></Field>
        </div>
        <Field label="最小行动"><input name="minimum" defaultValue={rule?.minimumAction} /></Field>
        <Field label="最小行动预计分钟"><input type="number" name="minEstimate" min="0" defaultValue={rule?.minimumEstimateMinutes} /></Field>
        <Field label="暂停规则"><input type="checkbox" name="paused" defaultChecked={rule?.paused} /></Field>
      </Fields>
    </Dialog>}
  </Card>
}

