import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { PlanUndoNotice } from './PlanUndoNotice'
import type { PlanUndo } from './planUndo'
import { ProjectEditor } from './ProjectEditor'
import { PageNav } from './PageNav'
import { Card } from './TodayCards'
import { changeProjectWithUndo, projectMode, projectProgress, projectStatus, readProjects, type Project, type ProjectStatus } from './projects'
import { db, dayKey, isCompleted } from './tasks'
import { readPreferences } from './todayData'
import { useReducedMotion } from './todayMotion'

const columns: ProjectStatus[] = ['active', 'blocked', 'dormant', 'draft']
type Action = Parameters<typeof changeProjectWithUndo>[3]
type BoardData = Awaited<ReturnType<typeof readProjects>>

export function ProjectsPage() {
  const saved = useLiveQuery(() => readPreferences())
  const data = useLiveQuery(readProjects)
  const completed = data?.projects.filter(project => project.st === 'completed') ?? []
  const [editor, setEditor] = useState<Project | 'new'>()
  const [removed, setRemoved] = useState<PlanUndo>()
  const [transitionUndo, setTransitionUndo] = useState<PlanUndo>()
  const [feedback, setFeedback] = useState('')
  const board = useRef<HTMLDivElement>(null)
  const previous = useRef(new Map<string, DOMRect>())
  const systemReduced = useReducedMotion()
  const reduced = systemReduced || saved?.calm

  useLayoutEffect(() => {
    const positions = previous.current
    previous.current = new Map()
    if (reduced) return
    for (const card of board.current?.querySelectorAll<HTMLElement>('[data-project-id]') ?? []) {
      const before = positions.get(card.dataset.projectId ?? '')
      if (!before) continue
      const after = card.getBoundingClientRect()
      const dx = before.left - after.left
      const dy = before.top - after.top
      if (Math.abs(dx) + Math.abs(dy) > 2) card.animate([
        { transform: `translate(${dx}px,${dy}px) scale(.96)` }, { transform: 'none' },
      ], { duration: 380, easing: 'cubic-bezier(.2,.9,.3,1)' })
    }
  }, [data, reduced])

  async function update(project: Project, action: Action) {
    if (!reduced && ['sleep', 'activate', 'complete', 'block'].includes(action.kind)) {
      for (const card of board.current?.querySelectorAll<HTMLElement>('[data-project-id]') ?? []) {
        previous.current.set(card.dataset.projectId ?? '', card.getBoundingClientRect())
      }
    }
    const changed = await changeProjectWithUndo(db, project.id, project.st, action)
    if (changed) {
      const message = action.kind === 'sleep' ? '已休眠，今日已隐藏关联任务和习惯' :
        action.kind === 'activate' && project.st === 'dormant' ? '已恢复，关联任务和习惯已回到今日' : '已更新'
      setRemoved(undefined)
      setTransitionUndo(changed)
      setFeedback(project.n + ' · ' + message)
    } else {
      previous.current.clear()
    }
  }

  return <div className="app" data-theme={saved?.theme ?? 'dark'} data-calm={saved?.calm ?? false}>
    <main className="wrap">
      <PageNav page="projects" />
      <header className="section-header"><div><h1>项目</h1>
        <p>休眠不是失败。随时可以带着上次的进度和下一步回来。</p></div>
        <button className="pill" onClick={() => setEditor('new')}>新建项目</button></header>
      <div className="projects-board" ref={board}>
        {columns.map(status => {
          const projects = data?.projects.filter(project => project.st === status) ?? []
          return <section key={status} aria-label={projectStatus[status]} className="project-column">
            <h2>{projectStatus[status]} <span>{projects.length}</span></h2>
            {projects.map(project => <div key={project.id} data-project-id={project.id}>
              <ProjectCard project={project} data={data!} edit={() => setEditor(project)} update={action => update(project, action)} />
            </div>)}
            {!projects.length && <p className="project-empty muted">{data ? status === 'dormant' ? '没有休眠的项目' : '暂无' : '读取中'}</p>}
          </section>
        })}
      </div>
      {completed.length > 0 && <details className="project-completed"><summary>已完成：{completed.map(project => project.n).join('、')}</summary>
        <div className="projects-board">{completed.map(project => <ProjectCard key={project.id} project={project}
          data={data!} edit={() => setEditor(project)} update={action => update(project, action)} />)}</div>
      </details>}
      {feedback && <p className="project-feedback muted" role="status">{feedback}</p>}
      {removed && <PlanUndoNotice notice={removed} dismiss={() => setRemoved(undefined)} />}
      {transitionUndo && <PlanUndoNotice notice={transitionUndo} message="项目状态已保存" dismiss={() => { setTransitionUndo(undefined); setFeedback('') }} />}
      {editor && <ProjectEditor onRemove={notice => { setTransitionUndo(undefined); setFeedback(''); setRemoved(notice) }} project={editor === 'new' ? undefined : editor} close={() => setEditor(undefined)} />}
    </main>
  </div>
}

function ProjectCard({ project, data, edit, update }: {
  project: Project; data: BoardData; edit: () => void; update: (action: Action) => Promise<void>
}) {
  const [transition, setTransition] = useState<'sleep' | 'activate'>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const progress = projectProgress(project, data.tasks)
  const mode = projectMode(project)
  const pending = data.tasks.filter(task => task.projectId === project.id && !isCompleted(task)).length
  const habits = data.habits.filter(habit => habit.projectId === project.id).length

  async function act(action: Action) {
    setBusy(true)
    try {
      await update(action)
      setTransition(undefined)
      setError('')
    } catch (e) { setError(e instanceof Error ? e.message : '项目更新失败') }
    finally { setBusy(false) }
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (transition === 'sleep') void act({ kind: 'sleep', reason: String(form.get('reason')), reviewDate: String(form.get('review')) })
    else void act({ kind: 'activate', next: String(form.get('next')) })
  }

  return <Card label={project.n} className={'project-card' + (project.st === 'dormant' ? ' project-dormant' : '')}>
    {project.r && <p className="project-role muted"><span className="task-dot" style={{ backgroundColor: project.c }} />{project.r}</p>}
    <h3>{project.n}</h3>
    {project.nx && <p><span className="muted">下一步：</span> {project.nx}</p>}
    <div className="focus-track project-progress-track" aria-hidden="true">
      <i style={{ width: ((progress.fraction ?? 0) * 100) + '%' }} /></div>
    <p className="project-meta muted"><span>{progress.text}</span>
      {(project.lastActivityAt || (project.last && project.last !== '—')) && <span> · 最后活动 {project.lastActivityAt
        ? dayKey(new Date(project.lastActivityAt)) : project.last}</span>}</p>
    {Boolean(habits || data.tasks.some(task => task.projectId === project.id)) &&
      <p className="project-meta muted">关联 {pending} 项待做任务 · {habits} 个习惯</p>}
    {project.st === 'dormant' && <p className="muted">{project.why}{project.back && ' · 复查 ' + project.back}</p>}

    {mode === 'check' && Boolean(project.items?.length) && <details className="project-milestones">
      <summary>里程碑</summary>
      {project.items?.map((item, index) => <label key={index}><input type="checkbox" checked={item.done} disabled={busy || project.st !== 'active'}
        onChange={e => void act({ kind: 'milestone', index, title: item.t, done: e.target.checked })} />{item.t}</label>)}
    </details>}

    {transition ? <form className="project-transition" onSubmit={confirm}>
      {transition === 'sleep' ? <>
        <label>休眠原因<select name="reason" defaultValue="最近没时间">
          {['最近没时间', '缺少资源', '兴趣暂时转移', '其他'].map(reason => <option key={reason}>{reason}</option>)}
        </select></label>
        <label>复查日期<input type="date" name="review" /></label>
      </> : <><p className="muted">上次进度 {progress.text}</p>
        <label>恢复后的下一步<input name="next" defaultValue={project.nx} /></label></>}
      <div className="project-actions">
        <button className="primary" disabled={busy}>{transition === 'sleep' ? '确认休眠' : '继续'}</button>
        <button type="button" className="pill" onClick={() => setTransition(undefined)}>取消</button>
      </div>
    </form> : <div className="project-actions">
      {project.st === 'active' && <>
        <button className="pill" onClick={() => setTransition('sleep')}>休眠</button>
        {mode === 'count' && <button className="pill" disabled={busy} onClick={() => void act({ kind: 'increment' })}>+1</button>}
        <button className="pill" disabled={busy} onClick={() => void act({ kind: 'block' })}>等待资源</button>
        <button className="pill" disabled={busy} onClick={() => void act({ kind: 'complete' })}>完成</button>
      </>}
      {project.st === 'dormant' && <button className="primary" onClick={() => setTransition('activate')}>恢复</button>}
      {project.st === 'blocked' && <button className="pill" onClick={() => setTransition('sleep')}>休眠</button>}
      {project.st !== 'active' && project.st !== 'dormant' &&
        <button className="pill" disabled={busy} onClick={() => void act({ kind: 'activate' })}>
          {project.st === 'blocked' ? '资源就绪' : project.st === 'completed' ? '重新打开' : '开始'}
        </button>}
      <button className="pill" onClick={edit}>编辑</button>
    </div>}
    {error && <p role="alert">{error}</p>}
  </Card>
}
