import { useState, type CSSProperties } from 'react'
import { completeTask, resumeProject, saveProject, transitions, undoCompletion, undoProjectDormancy } from '../../application/actions'
import { Card, Dialog, Field, Fields, number, option, string } from '../../components/ui'
import type { Project, State } from '../../domain/model'
import { projectProgress } from '../../domain/selectors'
import { localDate } from '../../lib/calendar'
import type { TaskEdit } from '../tasks/TaskEditor'

export const projectLabel: Record<Project['status'], string> = { draft: '草稿', active: '进行中', dormant: '休眠', blocked: '等待资源', completed: '完成', archived: '归档' }
const modes = { manual: '手动百分比', tasks: '任务完成率', metric: '累计指标', milestones: '里程碑' }

export function ProjectsPage({ state, id, edit, report, notify }: { state: State; id?: string; edit: (value: TaskEdit) => void; report: (error: unknown) => void; notify: (text: string, undo?: () => Promise<unknown>) => void }) {
  const [editor, setEditor] = useState<{ project?: Project; status?: Project['status'] }>()
  const [resume, setResume] = useState(false)
  const project = state.projects.find(p => p.id === id)
  const linkedTasks = project ? state.tasks.filter(t => t.projectId === id) : []
  const projectTasks = linkedTasks.filter(t => !t.archivedAt)
  function row(p: Project) {
    const progress = projectProgress(state, p)
    const role = state.roles.find(r => r.id === p.roleId)
    const taskIds = new Set(state.tasks.filter(t => t.projectId === p.id).map(t => t.id))
    const last = [p.updatedAt, ...state.events.filter(e => e.entityId === p.id || taskIds.has(e.entityId)).map(e => e.createdAt),
      ...state.timeLogs.filter(log => log.projectId === p.id).map(log => log.endAt)].sort().at(-1) ?? p.updatedAt
    return <a className={'pj' + (p.status === 'dormant' ? ' sleep' : '')} key={p.id} href={'#projects/' + p.id} style={{ '--c': p.color } as CSSProperties}>
      <i aria-hidden="true" /><div><b>{p.title}</b><span>{role?.title && role.title + ' · '}{modes[p.progressMode]} · {progress === null ? '进度未设定' : progress + '%'} · {p.nextAction || '下一步待填写'} · 最后活动 {localDate(Date.parse(last), state.settings.timezone)}</span></div>
    </a>
  }
  return <main className="wrap secondary">
    <header className="page-heading"><div><h1>{project?.title ?? '项目'}</h1>{project && <a className="text-button" href="#projects">返回项目列表</a>}</div>
      <button className="pill primary" onClick={() => setEditor({ project })}>{project ? '编辑项目' : '添加项目'}</button></header>
    {project ? <div className="secondary-grid">
      <Card key={project.status} title="项目进度" className={'c5 project-state project-' + project.status}>
        <p><strong>{projectLabel[project.status]}</strong> · {modes[project.progressMode]} · {projectProgress(state, project) === null ? '进度未设定' : projectProgress(state, project) + '%'}</p>
        <p>下一步 · {project.nextAction || '待填写'}</p>
        {project.pauseReason && <p>休眠原因 · {project.pauseReason}</p>}{project.lastProgress && <p>上次进度 · {project.lastProgress}</p>}
        {project.resumeDate && <p>复查日期 · {project.resumeDate}</p>}
        {(project.status === 'active' || project.status === 'blocked') && <button className="pill" onClick={() => setEditor({ project, status: 'dormant' })}>休眠项目</button>}
        {(project.status === 'dormant' || project.status === 'blocked') && <button className="pill primary" onClick={() => setResume(true)}>恢复项目</button>}
        {!!project.milestones.length && <ul className="clean-list">{project.milestones.map(m => <li key={m.id}><label><input type="checkbox" checked={m.done} onChange={event => {
          const done = event.target.checked
          void saveProject({ ...project, milestones: project.milestones.map(item => item.id === m.id ? { ...item, done } : item) }, project.id).then(() => { if (done) notify('完成里程碑「' + m.title + '」') }).catch(report)
        }} /> {m.title}</label></li>)}</ul>}
      </Card>
      <Card title="任务" className="c2" action={<button className="text-button" onClick={() => edit({ projectId: project.id })}>添加项目任务</button>}>
        <ul className="clean-list">{projectTasks.map(task => {
          const active = state.items.find(i => i.taskId === task.id && i.status === 'planned')
          return <li className="list-row" key={task.id}><div><b>{task.title}</b><div className="muted">{task.status === 'done' ? '已完成' : active?.localDate ?? '待安排'}</div></div>
            <div className="inline-actions"><button className="text-button" onClick={() => edit({ task, item: active })}>编辑</button>
              {task.status !== 'done' && !active && <button className="text-button" onClick={() => { void completeTask(task.id, undefined, 'full').then(result => {
                if (result) notify('完成了「' + task.title + '」', () => undoCompletion(result.eventId))
              }).catch(report) }}>完成非计划任务</button>}</div></li>
        })}</ul>
        {!projectTasks.length && <p className="muted">还没有任务。</p>}
      </Card>
      <Card title="笔记、成果与资源" className="c5">
        {([['笔记', project.notes], ['成果', project.outcomes], ['资源和限制', project.resources]]).map(([label, content]) => <div key={label}><h3>{label}</h3><p className="preserve">{content || '待补充'}</p></div>)}
      </Card>
      <Card title="活动记录" className="c5"><ul className="clean-list">{state.events.filter(e => e.entityId === id || linkedTasks.some(t => t.id === e.entityId)).slice().reverse().map(e => <li className="list-row" key={e.id}><time>{e.localDate}</time><span>{({
        'project-status': '项目状态变更', 'project-resumed': '重新启动项目', 'task-completed': '完成计划行动', 'extra-completed': '完成非计划任务',
        'completion-undone': '撤销完成', 'rescheduled': '调整安排', 'scheduled': '安排任务', 'unscheduled': '移除安排', 'milestone-completed': '完成里程碑', 'archived': '归档任务',
      } as Record<string, string>)[e.type] ?? e.type}{typeof e.payload.to === 'string' ? ' · ' + (projectLabel[e.payload.to as Project['status']] ?? e.payload.to) : ''}</span></li>)}</ul></Card>
    </div> : <div className="secondary-grid">{(Object.keys(projectLabel) as Project['status'][]).map(status => {
      const projects = state.projects.filter(p => p.status === status)
      return <Card key={status} title={projectLabel[status]} className="c5"><div className="proj">{projects.map(row)}{!projects.length && <p className="muted">暂无项目。</p>}</div></Card>
    })}</div>}
    {editor && <ProjectEditor project={editor.project} initialStatus={editor.status} state={state} close={() => setEditor(undefined)} notify={notify} />}
    {resume && project && <Dialog title="恢复项目" close={() => setResume(false)}>
      <p>暂停原因 · {project.pauseReason || '待解决资源'}</p><p>上次进度 · {project.lastProgress || '待补充'}</p><p>下一步 · {project.nextAction || '待填写'}</p>
      <Fields label="继续项目" submit={async () => { await resumeProject(project.id); setResume(false); notify('已恢复「' + project.title + '」') }} />
      <div className="inline-actions"><button className="pill" onClick={() => { setResume(false); setEditor({ project }) }}>修改计划</button><button className="pill" onClick={() => setResume(false)}>维持当前状态</button></div>
    </Dialog>}
  </main>
}
function ProjectEditor({ project, initialStatus, state, close, notify }: { project?: Project; initialStatus?: Project['status']; state: State; close: () => void; notify: (text: string, undo?: () => Promise<unknown>) => void }) {
  return <Dialog title={project ? '编辑项目' : '添加项目'} close={close}><Fields submit={async f => {
    const milestones = string(f, 'milestones').split('\n').map(s => s.trim()).filter(Boolean).map(title =>
      project?.milestones.find(m => m.title === title) ?? { id: crypto.randomUUID(), title, done: false })
    const { id, statusEvent } = await saveProject({
      title: string(f, 'title'), status: string(f, 'status') as Project['status'], color: string(f, 'color'),
      roleId: option(f, 'role'), goalId: option(f, 'goal'), pauseReason: string(f, 'reason'),
      nextAction: string(f, 'next'), lastProgress: string(f, 'last'), resumeDate: option(f, 'resume'),
      notes: string(f, 'notes'), resources: string(f, 'resources'), outcomes: string(f, 'outcomes'),
      progressMode: string(f, 'mode') as Project['progressMode'], progress: number(f, 'progress'), target: number(f, 'target'),
      milestones: [...new Map(milestones.map(m => [m.title, m])).values()],
    }, project?.id)
    close()
    if (statusEvent && string(f, 'status') === 'dormant') notify('已休眠「' + string(f, 'title') + '」', () => undoProjectDormancy(id, statusEvent))
    window.location.hash = '#projects/' + id
  }}>
    <Field label="项目名称"><input name="title" defaultValue={project?.title} required autoFocus /></Field>
    <div className="form-grid">
      <Field label="状态"><select name="status" defaultValue={initialStatus ?? project?.status ?? 'active'}>{(project ? [project.status, ...transitions[project.status]] : ['active', 'draft'] as const).map(s => <option key={s} value={s}>{projectLabel[s]}</option>)}</select></Field>
      <Field label="颜色"><input name="color" type="color" defaultValue={project?.color ?? '#A78BFA'} /></Field>
      <Field label="所属角色"><select name="role" defaultValue={project?.roleId}><option value="">无</option>{state.roles.filter(r => !r.archivedAt || r.id === project?.roleId).map(r => <option key={r.id} value={r.id}>{r.title}</option>)}</select></Field>
      <Field label="关联目标"><select name="goal" defaultValue={project?.goalId}><option value="">无</option>{state.goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}</select></Field>
      <Field label="进度方式"><select name="mode" defaultValue={project?.progressMode ?? 'tasks'}>{Object.entries(modes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
      <Field label="手动进度或当前值"><input name="progress" type="number" min="0" step=".01" defaultValue={project?.progress ?? 0} /></Field>
      <Field label="累计目标"><input name="target" type="number" min="0" step=".01" defaultValue={project?.target ?? 0} /></Field>
      <Field label="复查日期"><input name="resume" type="date" defaultValue={project?.resumeDate} /></Field>
    </div>
    <Field label="下一步"><input name="next" defaultValue={project?.nextAction} /></Field>
    <Field label="休眠原因"><input name="reason" defaultValue={project?.pauseReason} /></Field>
    <Field label="休眠前最后进度"><textarea name="last" defaultValue={project?.lastProgress} /></Field>
    <Field label="里程碑（每行一项）"><textarea name="milestones" defaultValue={project?.milestones.map(m => m.title).join('\n')} /></Field>
    <Field label="笔记"><textarea name="notes" defaultValue={project?.notes} /></Field>
    <Field label="成果"><textarea name="outcomes" defaultValue={project?.outcomes} /></Field>
    <Field label="资源和限制"><textarea name="resources" defaultValue={project?.resources} /></Field>
  </Fields></Dialog>
}

