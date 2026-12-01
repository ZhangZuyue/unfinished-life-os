import { useState } from 'react'
import { archiveTask, logTaskTime, saveTask } from '../../application/actions'
import { Dialog, Field, Fields, number, numeric, option, string } from '../../components/ui'
import type { PlanItem, State, Task } from '../../domain/model'

export type TaskEdit = { task?: Task; item?: PlanItem; date?: string; projectId?: string }
export function TaskEditor({ edit, state, close, saved }: { edit: TaskEdit; state: State; close: () => void; saved: (id: string) => void }) {
  const { task, item, date, projectId } = edit
  const [mode, setMode] = useState<'edit' | 'time' | 'archive'>('edit')
  return <Dialog title={mode === 'time' ? '记录实际投入' : mode === 'archive' ? '归档任务' : task ? '编辑任务' : '添加任务'} close={close}>
    {mode === 'edit' && <Fields submit={async form => {
      const id = await saveTask({
        title: string(form, 'title'), notes: string(form, 'notes'), minimumAction: string(form, 'minimum'),
        estimateMinutes: numeric(form, 'estimate'), minimumEstimateMinutes: numeric(form, 'minEstimate'),
        priority: number(form, 'priority'), dueDate: option(form, 'due'), scheduledStart: option(form, 'start'),
        scheduledEnd: option(form, 'end'), projectId: option(form, 'project'),
        goalId: option(form, 'goal'), extraGoalIds: form.getAll('extraGoals').map(String).filter(id => id !== option(form, 'goal')),
        habitId: option(form, 'habit'),
      }, task?.id, option(form, 'date'), item?.id)
      saved(id)
    }}>
      <Field label="任务名称"><input name="title" autoFocus required maxLength={400} defaultValue={task?.title} /></Field>
      <details className="task-options" open={!!task}><summary>更多任务设置</summary><div className="task-options-body">
      <div className="form-grid">
        <Field label="安排日期"><input name="date" type="date" defaultValue={item?.localDate ?? date} disabled={item?.status === 'completed'} /></Field>
        <Field label="截止日期"><input name="due" type="date" defaultValue={task?.dueDate} /></Field>
        <Field label="开始时间"><input name="start" type="time" defaultValue={task?.scheduledStart} /></Field>
        <Field label="结束时间"><input name="end" type="time" defaultValue={task?.scheduledEnd} /></Field>
        <Field label="预计分钟"><input name="estimate" type="number" min="0" max="525600" defaultValue={task?.estimateMinutes} /></Field>
        <Field label="优先级"><select name="priority" defaultValue={task?.priority ?? 0}><option value="0">普通</option><option value="1">高</option><option value="2">紧急</option></select></Field>
      </div>
      <Field label="最小行动"><input name="minimum" defaultValue={task?.minimumAction} /></Field>
      <Field label="最小行动预计分钟"><input name="minEstimate" type="number" min="0" max="525600" defaultValue={task?.minimumEstimateMinutes} /></Field>
      <div className="form-grid">
        <Field label="关联项目"><select name="project" defaultValue={task?.projectId ?? projectId}><option value="">无</option>{state.projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select></Field>
        <Field label="主要目标"><select name="goal" defaultValue={task?.goalId}><option value="">无</option>{state.goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}</select></Field>
        {!!state.goals.length && <Field label="辅助目标"><select multiple name="extraGoals" defaultValue={task?.extraGoalIds}>{state.goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}</select></Field>}
        <Field label="完成时关联打卡"><select name="habit" defaultValue={task?.habitId}><option value="">无</option>{state.habits.filter(h => h.unit === 'check').map(h => <option key={h.id} value={h.id}>{h.title}</option>)}</select></Field>
      </div>
      <Field label="备注"><textarea name="notes" defaultValue={task?.notes} /></Field>
      </div></details>
    </Fields>}
    {mode === 'edit' && task && <div className="inline-actions"><button className="pill" onClick={() => setMode('time')}>记录实际投入</button><button className="pill" onClick={() => setMode('archive')}>归档任务</button></div>}
    {mode === 'time' && task && <Fields label="保存投入" submit={async form => {
      const duration = number(form, 'duration')
      const ending = option(form, 'ending')
      await logTaskTime(task.id, (ending ? new Date(ending).getTime() : Date.now()) - Math.round(duration * 60000), duration)
      close()
    }}>
      <Field label="实际分钟"><input name="duration" type="number" min=".01" max="1440" step=".01" required autoFocus /></Field>
      <Field label="结束时间（设备时区，留空表示现在）"><input name="ending" type="datetime-local" /></Field>
    </Fields>}
    {mode === 'archive' && task && <Fields label="确认归档" submit={async () => { await archiveTask(task.id); close() }}><p>归档「{task.title}」并移除未完成的安排。历史活动会保留。</p></Fields>}
  </Dialog>
}

