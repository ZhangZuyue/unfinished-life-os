import { findRole } from './visionData'
import { habitValue, type Habit, type HabitLog } from './habitLogs'
import { dayKey, db, isCompleted, type LifeDatabase, type Task } from './tasks'

export const projectStatus = {
  active: '进行中', blocked: '等待资源', dormant: '休眠', draft: '草稿', completed: '已完成',
} as const
export type ProjectStatus = keyof typeof projectStatus
export const progressModes = { none: '暂不设定', count: '累计数量', check: '里程碑清单', tasks: '关联任务完成率', manual: '手动百分比' } as const
export type ProgressMode = keyof typeof progressModes
interface Milestone { t: string; done: boolean }

export interface Project {
  id: string
  n: string
  st: ProjectStatus
  r?: string
  roleId?: string | null
  nx?: string
  c?: string
  ps?: string
  pe?: string
  why?: string
  back?: string
  last?: string
  lastActivityAt?: string
  pmode?: ProgressMode
  pcur?: number
  ptar?: number
  punit?: string
  pv?: number | null
  items?: Milestone[]
}

export function projectMode(project: Project): ProgressMode {
  return project.pmode ?? (typeof project.pv === 'number' ? 'manual' : 'none')
}

export function projectProgress(project: Project, tasks: Task[]) {
  switch (projectMode(project)) {
    case 'count': {
      const count = project.pcur ?? 0
      const target = project.ptar ?? 0
      return { fraction: target > 0 ? Math.min(1, count / target) : 0,
        text: ['累计 ' + count + ' / ' + target, project.punit].filter(Boolean).join(' ') }
    }
    case 'check': {
      const items = project.items ?? []
      const count = items.filter(item => item.done).length
      return { fraction: items.length ? count / items.length : 0, text: '里程碑 ' + count + ' / ' + items.length }
    }
    case 'tasks': {
      const linked = tasks.filter(task => task.projectId === project.id)
      const count = linked.filter(isCompleted).length
      return { fraction: linked.length ? count / linked.length : null,
        text: linked.length ? '任务 ' + count + ' / ' + linked.length : '还没有关联任务' }
    }
    case 'manual': {
      const fraction = Math.min(1, Math.max(0, project.pv ?? 0))
      return { fraction, text: '手动 ' + Math.round(fraction * 100) + '%' }
    }
    default: return { fraction: null, text: '进度方式未设定' }
  }
}

type ProjectDraft = {
  name: string; role: string; next: string; start: string; end: string
  initialStatus: 'active' | 'blocked' | 'draft'
  mode: ProgressMode; count: number; target: number; unit: string; percentage: number; items: string[]
}

function validDate(date: string) {
  if (!date) return true
  const parsed = new Date(date + 'T00:00:00Z')
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === date
}

export function saveProject(database: LifeDatabase, draft: ProjectDraft, id?: string) {
  const projects = database.table<Project, string>('projects')
  return database.transaction('rw', [projects, 'roles'], async () => {
    const current = id ? await projects.get(id) : undefined
    if (id && !current) throw Error('找不到要编辑的项目')
    const name = draft.name.trim()
    if (!name) throw Error('请输入项目名称')
    if ((await projects.toArray()).some(project => project.id !== id && project.n === name)) throw Error('已经有同名项目')
    if (!validDate(draft.start) || !validDate(draft.end)) throw Error('项目日期无效')
    if (draft.start && draft.end && draft.end < draft.start) throw Error('结束日期不能早于开始日期')
    const patch: Partial<Project> = {}
    if (draft.mode === 'count') {
      if (!Number.isFinite(draft.count) || !Number.isFinite(draft.target) || draft.count < 0 || draft.target < 1) throw Error('请输入有效的累计数量和目标')
      Object.assign(patch, { pcur: draft.count, ptar: draft.target, punit: draft.unit.trim() })
    }
    if (draft.mode === 'manual') {
      if (!Number.isFinite(draft.percentage) || draft.percentage < 0 || draft.percentage > 100) throw Error('进度须在 0 到 100 之间')
      patch.pv = draft.percentage / 100
    }
    if (draft.mode === 'check') {
      const previous = [...(current?.items ?? [])]
      patch.items = draft.items.map(item => item.trim()).filter(Boolean).map(t => {
        const matched = previous.findIndex(item => item.t === t)
        return matched < 0 ? { t, done: false } : previous.splice(matched, 1)[0]
      })
    }
    const project: Project = { ...current, ...patch, id: current?.id ?? crypto.randomUUID(),
      n: name, st: current?.st ?? draft.initialStatus, pmode: draft.mode, c: current?.c ?? '#14D9C0',
      roleId: await findRole(database, draft.role), r: draft.role.trim(), nx: draft.next.trim(), ps: draft.start, pe: draft.end }
    await projects.put(project)
    return project.id
  })
}

type ProjectAction =
  | { kind: 'sleep'; reason: string; reviewDate: string }
  | { kind: 'activate'; next?: string }
  | { kind: 'complete' | 'block' | 'increment' }
  | { kind: 'milestone'; index: number; title: string; done: boolean }

export async function changeProject(database: LifeDatabase, id: string, expected: ProjectStatus, action: ProjectAction, now = new Date()) {
  return Boolean(await changeProjectWithUndo(database, id, expected, action, now))
}

export function changeProjectWithUndo(database: LifeDatabase, id: string, expected: ProjectStatus, action: ProjectAction, now = new Date()) {
  const projects = database.table<Project, string>('projects')
  const events = database.table('projectEvents')
  return database.transaction('rw', [projects, events], async () => {
    const project = await projects.get(id)
    if (!project || project.st !== expected) return false
    const before = structuredClone(project)
    const from = project.st
    switch (action.kind) {
      case 'sleep':
        if (from !== 'active' && from !== 'blocked') return false
        if (!validDate(action.reviewDate)) throw Error('复查日期无效')
        project.st = 'dormant'
        project.why = action.reason
        project.back = action.reviewDate
        break
      case 'activate':
        if (from === 'active') return false
        project.st = 'active'
        if (action.next?.trim()) project.nx = action.next.trim()
        break
      case 'complete':
        if (from !== 'active') return false
        project.st = 'completed'
        if (projectMode(project) === 'manual') project.pv = 1
        break
      case 'block':
        if (from !== 'active') return false
        project.st = 'blocked'
        break
      case 'increment':
        if (from !== 'active' || projectMode(project) !== 'count') return false
        project.pcur = (project.pcur ?? 0) + 1
        break
      case 'milestone': {
        if (from !== 'active' || projectMode(project) !== 'check') return false
        const item = project.items?.[action.index]
        if (!item || item.t !== action.title || item.done === action.done) return false
        item.done = action.done
        break
      }
    }
    const at = now.toISOString()
    if (!project.lastActivityAt || +now > Date.parse(project.lastActivityAt)) project.lastActivityAt = at
    await projects.put(project)
    const eventId = from !== project.st ? crypto.randomUUID() : undefined
    if (eventId) await events.add({ id: eventId, at, d: dayKey(now), projectId: id, n: project.n, from, to: project.st })
    return { title: project.n, restore: () => database.transaction('rw', [projects, events], async () => {
      const current = await projects.get(id)
      if (JSON.stringify(current) !== JSON.stringify(project)) throw Error('项目已有后续修改')
      if (eventId && !await events.get(eventId)) throw Error('项目状态历史已有后续修改')
      await projects.put(before)
      if (eventId) await events.delete(eventId)
    }) }
  })
}

export function projectActivity(projects: Project[], tasks: Task[], habits: Habit[], logs: HabitLog[]) {
  const recent = new Map<string, string>()
  function mark(id: string | null, at: string | null) {
    if (id && at && at > (recent.get(id) ?? '')) recent.set(id, at)
  }
  for (const task of tasks) if (isCompleted(task)) mark(task.projectId, task.completedAt)
  const links = new Map(habits.map(habit => [habit.id, habit.projectId]))
  for (const log of logs) if (habitValue(log) === 1 || (log.kind === 'minutes' && log.value > 0)) {
    mark(links.get(log.habitId) ?? null, new Date(log.date + 'T00:00:00+09:00').toISOString())
  }
  return projects.map(project => {
    const activity = recent.get(project.id)
    return activity && activity > (project.lastActivityAt ?? '') ? { ...project, lastActivityAt: activity } : project
  })
}

export function readProjects() {
  const database = db
  return database.transaction('r', ['projects', 'tasks', 'habits', 'habitLogs'], async () => {
    const [projects, tasks, habits, logs] = await Promise.all([
      database.table<Project>('projects').toArray(), database.tasks.toArray(), database.table<Habit>('habits').toArray(), database.table<HabitLog>('habitLogs').toArray(),
    ])
    return { projects: projectActivity(projects, tasks, habits, logs), tasks, habits }
  })
}
