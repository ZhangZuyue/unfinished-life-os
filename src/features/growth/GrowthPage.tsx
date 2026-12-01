import { useMemo, useState } from 'react'
import { logGrowthTime, saveGrowthSkill, setGrowthArchived } from '../../application/actions'
import { ActualTimeForm } from '../../components/ActualTimeForm'
import { Card, Dialog, Field, Fields, displayMinutes, option, string } from '../../components/ui'
import { practiceBySkill, practiceSummary } from '../../domain/growth'
import type { State } from '../../domain/model'
import { GrowthEvidencePanel } from './GrowthEvidence'
import './growth.css'

type Skill = State['entries'][number]

export function GrowthPage({ state, today, report, notify, light, reduced, add = false }: {
  state: State; today: string; report: (error: unknown) => void; notify: (message: string) => void;
  light: boolean; reduced: boolean; add?: boolean;
}) {
  const [editor, setEditor] = useState<{ skill?: Skill } | undefined>(add ? {} : undefined)
  const [recordingSkill, setRecordingSkill] = useState<Skill>()
  const skills = state.entries.filter(e => e.kind === 'growth')
  const active = skills.filter(e => !e.archivedAt)
  const archived = skills.filter(e => e.archivedAt)
  const practice = useMemo(() => practiceBySkill(state, today), [state, today])
  const tasks = new Map(state.tasks.map(task => [task.id, task]))
  return <main className="wrap secondary growth-page">
    <header className="page-heading"><h1>成长</h1><button className="pill primary" onClick={() => setEditor({})}>添加技能</button></header>
    {!active.length && <Card title="技能" className="c5"><p className="muted">添加技能并关联练习任务，即可查看实际投入。</p></Card>}
    <div className="growth-grid">{active.map(skill => {
      const summary = practiceSummary(practice.get(skill.id) ?? [], today)
      const peak = Math.max(1, ...summary.days.map(day => day.minutes))
      const role = state.roles.find(r => r.id === skill.roleId)
      const linked = [...new Set(skill.taskIds)]
      return <Card key={skill.id} title={skill.title} className="c5 growth-skill"
        action={<button className="text-button" onClick={() => setEditor({ skill })}>编辑技能</button>}>
        {role && <p className="muted growth-role">{role.title}</p>}
        <dl className="growth-stats">
          <div><dt>累计实际练习</dt><dd>{summary.count ? displayMinutes(summary.minutes) + ' 分钟' : '暂无记录'}</dd></div>
          <div><dt>时长记录</dt><dd>{summary.count} 条</dd></div>
        </dl>
        <button className="pill" onClick={() => setRecordingSkill(skill)}>记录练习</button>
        {skill.metric > 0 && <p className="muted">早期手填累计 {displayMinutes(skill.metric)} 分钟，单独保留。</p>}
        <h3>近 7 天实际练习</h3>
        <ul className="clean-list growth-bars" aria-label="近 7 天实际练习">{summary.days.map(day => <li key={day.date} data-date={day.date}>
          <time dateTime={day.date}>{day.date.slice(5).replace('-', '/')}</time>
          <span className="growth-track" aria-hidden="true"><span style={{ width: day.minutes / peak * 100 + '%' }} /></span>
          <span>{day.minutes > 0 ? displayMinutes(day.minutes) + ' 分钟' : '无记录'}</span>
        </li>)}</ul>
        <details className="growth-details"><summary>关联任务（{linked.length}）</summary>
          {linked.length ? <ul>{linked.map(id => <li key={id}>{tasks.get(id)?.title}{tasks.get(id)?.archivedAt && '（已归档）'}</li>)}</ul>
            : <p className="muted">暂无关联任务。</p>}
          <p className="muted">直接记录、关联任务的实际投入和专注按日期计入。关联同一任务的技能各自统计。</p>
        </details>
        {skill.description && <p className="preserve growth-notes">{skill.description}</p>}
        <GrowthEvidencePanel skillId={skill.id} records={state.growthEvidence.filter(item => item.skillId === skill.id)}
          tasks={state.tasks} today={today} reduced={reduced} light={light} notify={notify} report={report} />
      </Card>
    })}</div>
    {archived.length > 0 && <Card title="归档技能" className="c5"><ul className="clean-list">{archived.map(skill => <li className="list-row" key={skill.id}>
      <div><b>{skill.title}</b><p className="muted">累计实际练习 {displayMinutes(practiceSummary(practice.get(skill.id) ?? [], today).minutes)} 分钟</p></div>
      <button className="text-button" onClick={() => { void setGrowthArchived(skill.id, false).catch(report) }}>恢复技能</button>
    </li>)}</ul></Card>}
    {recordingSkill && <Dialog title={'记录练习 · ' + recordingSkill.title} close={() => setRecordingSkill(undefined)}>
      <ActualTimeForm label="保存练习" record={async (start, duration) => {
        await logGrowthTime(recordingSkill.id, start, duration)
        setRecordingSkill(undefined)
        notify('已保存练习')
      }} />
    </Dialog>}
    {editor && <SkillEditor state={state} skill={editor.skill} close={() => setEditor(undefined)} report={report} />}
  </main>
}

function SkillEditor({ state, skill, close, report }: { state: State; skill?: Skill; close: () => void; report: (error: unknown) => void }) {
  const tasks = state.tasks.filter(task => !task.archivedAt || skill?.taskIds.includes(task.id))
  return <Dialog title={skill ? '编辑技能' : '添加技能'} close={close}>
    <Fields submit={async form => {
      await saveGrowthSkill({ title: string(form, 'title'), description: string(form, 'description'),
        roleId: option(form, 'role'), taskIds: form.getAll('tasks').map(String) }, skill?.id)
      close()
    }}>
      <Field label="技能名称"><input name="title" required maxLength={400} defaultValue={skill?.title} autoFocus /></Field>
      <Field label="角色"><select name="role" defaultValue={skill?.roleId}><option value="">无</option>
        {state.roles.map(role => <option key={role.id} value={role.id}>{role.title}</option>)}
      </select></Field>
      <Field label="技能笔记"><textarea name="description" defaultValue={skill?.description} /></Field>
      {tasks.length > 0 && <fieldset className="growth-task-options"><legend>关联练习任务</legend>
        {tasks.map(task => <label key={task.id}><input type="checkbox" name="tasks" value={task.id} defaultChecked={skill?.taskIds.includes(task.id)} />
          <span>{task.title}{task.archivedAt && '（已归档）'}</span></label>)}
      </fieldset>}
    </Fields>
    {skill && <button className="text-button" onClick={() => { void setGrowthArchived(skill.id, true).then(close).catch(report) }}>归档技能</button>}
  </Dialog>
}
