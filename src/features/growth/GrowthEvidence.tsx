import { useState } from 'react'
import { saveGrowthEvidence, setGrowthEvidenceArchived, setGrowthMilestoneReached } from '../../application/actions'
import { Dialog, Field, Fields, option, string } from '../../components/ui'
import type { GrowthEvidence, State } from '../../domain/model'
import { useSparks } from '../../motion/effects'

const labels = { result: '成果', milestone: '里程碑' }
type Editor = { kind: GrowthEvidence['kind']; item?: GrowthEvidence }

export function GrowthEvidencePanel({ skillId, records, tasks, today, reduced, light, notify, report }: {
  skillId: string; records: GrowthEvidence[]; tasks: State['tasks']; today: string; reduced: boolean; light: boolean;
  notify: (message: string) => void; report: (error: unknown) => void;
}) {
  const [editor, setEditor] = useState<Editor>()
  const burst = useSparks(reduced, light)
  const active = records.filter(item => !item.archivedAt)
  const results = active.filter(item => item.kind === 'result').sort((a, b) => b.achievedOn.localeCompare(a.achievedOn))
  const milestones = active.filter(item => item.kind === 'milestone').sort((a, b) =>
    Number(Boolean(a.achievedOn)) - Number(Boolean(b.achievedOn)) ||
    (a.targetDate ?? '9999').localeCompare(b.targetDate ?? '9999'))
  const archived = records.filter(item => item.archivedAt)
  return <div className="growth-evidence">
    {([{ kind: 'result', items: results }, { kind: 'milestone', items: milestones }] as const).map(({ kind, items }) => (
      <section key={kind} aria-label={labels[kind]}>
        <div className="growth-section-heading">
          <h3>{labels[kind]}{kind === 'milestone' && items.length > 0 && <small> {milestones.filter(item => item.achievedOn).length} / {milestones.length} 已达成</small>}</h3>
          <button className="text-button" onClick={() => setEditor({ kind })}>添加{labels[kind]}</button>
        </div>
        {items.length ? <ul className="clean-list growth-evidence-list">{items.map(item => <li key={item.id}>
          <div>
            <b>{item.title}</b>
            <div className="muted growth-evidence-dates">
              {item.kind === 'milestone' && <span>{item.achievedOn ? '已达成' : '待达成'}</span>}
              {item.kind === 'milestone' && item.targetDate && <span>目标 <time dateTime={item.targetDate}>{item.targetDate}</time></span>}
              {item.achievedOn && <span>{item.kind === 'result' ? '记录于' : '达成于'} <time dateTime={item.achievedOn}>{item.achievedOn}</time></span>}
            </div>
            {item.taskId && <p className="muted">关联任务 · {tasks.find(task => task.id === item.taskId)?.title}</p>}
            {item.description && <p className="preserve">{item.description}</p>}
          </div>
          <div className="inline-actions">
            <button className="text-button" aria-label={'编辑' + item.title} onClick={() => setEditor({ kind, item })}>编辑</button>
            {item.kind === 'milestone' && <button className="pill" onClick={async event => {
              const target = event.currentTarget
              const reached = !item.achievedOn
              try {
                if (await setGrowthMilestoneReached(item.id, reached) && reached) {
                  burst(target, 12)
                  notify('已达成「' + item.title + '」')
                }
              } catch (error) { report(error) }
            }}>{item.achievedOn ? '撤销达成' : '标为达成'}</button>}
          </div>
        </li>)}</ul> : <p className="muted">暂无{labels[kind]}。</p>}
      </section>
    ))}
    {archived.length > 0 && <details className="growth-details"><summary>归档成果与里程碑（{archived.length}）</summary>
      <ul className="clean-list growth-evidence-list">{archived.map(item => <li key={item.id}>
        <b>{item.title}</b><button className="text-button" aria-label={'恢复' + item.title}
          onClick={() => { void setGrowthEvidenceArchived(item.id, false).catch(report) }}>恢复</button>
      </li>)}</ul>
    </details>}
    {editor && <EvidenceEditor editor={editor} skillId={skillId} tasks={tasks} today={today} report={report} close={() => setEditor(undefined)} />}
  </div>
}

function EvidenceEditor({ editor, skillId, tasks, today, close, report }: {
  editor: Editor; skillId: string; tasks: State['tasks']; today: string; close: () => void; report: (error: unknown) => void;
}) {
  const { kind, item } = editor
  return <Dialog title={(item ? '编辑' : '添加') + labels[kind]} close={close}>
    <Fields submit={async form => {
      await saveGrowthEvidence({ skillId, kind, title: string(form, 'title'), description: string(form, 'description'),
        taskId: option(form, 'task'), achievedOn: option(form, 'achieved'), targetDate: option(form, 'target') }, item?.id)
      close()
    }}>
      <Field label={labels[kind] + '名称'}><input name="title" required maxLength={400} defaultValue={item?.title} autoFocus /></Field>
      {kind === 'milestone' && <Field label="目标日期"><input type="date" name="target" defaultValue={item?.kind === 'milestone' ? item.targetDate : undefined} /></Field>}
      <Field label={kind === 'result' ? '成果日期' : '达成日期'}><input type="date" name="achieved" max={today} required={kind === 'result'}
        defaultValue={item?.achievedOn ?? (kind === 'result' ? today : undefined)} /></Field>
      <Field label="说明"><textarea name="description" defaultValue={item?.description} /></Field>
      <Field label="关联任务（可选）"><select name="task" defaultValue={item?.taskId}><option value="">无</option>
        {tasks.filter(task => !task.archivedAt || task.id === item?.taskId).map(task => <option key={task.id} value={task.id}>{task.title}</option>)}
      </select></Field>
    </Fields>
    {item && <button className="text-button" onClick={() => { void setGrowthEvidenceArchived(item.id, true).then(close).catch(report) }}>归档记录</button>}
  </Dialog>
}
