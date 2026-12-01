import { day, identity, type Energy, type Focus, type Goal, type GrowthEvidence, type Habit, type PlanItem, type Project, type Segment, type State, type Task } from '../domain/model'
import { accumulated, habitDay, progress, remaining, session, dueRoutines } from '../domain/selectors'
import { reviewSnapshot } from '../domain/review'
import { inboxContent, prepareInboxContent, type InboxContent, type InboxTargetKind } from '../domain/inbox'
import { MAX_LIBRARY_ACTIONS, orderedLibraryActions, type LibraryCategory } from '../domain/library'
import { addDays, localDate, splitSegment } from '../lib/calendar'
import { transact } from '../data/repository'

type Event = State['events'][number]
type Fields<T> = Omit<T, 'id' | 'createdAt' | 'updatedAt'>
type Collection = 'tasks' | 'projects' | 'habits' | 'roles' | 'vision' | 'goals' | 'plans' | 'reviews' | 'entries' | 'routines'

function record(state: State, entity: Event['entity'], entityId: string, type: string, date: string, payload: Event['payload'] = {}, now = Date.now()) {
  const event = { ...identity(now), entity, entityId, type, localDate: date, payload }
  state.events.push(event)
  return event.id
}
function update<T extends { id: string; createdAt: string; updatedAt: string }>(rows: T[], fields: Fields<T>, id?: string) {
  const previous = rows.find(row => row.id === id)
  const next = { ...(previous ?? identity()), ...fields, updatedAt: new Date().toISOString() } as T
  const index = rows.findIndex(row => row.id === next.id)
  if (index < 0) rows.push(next)
  else rows[index] = next
  return next
}
function place(state: State, taskId: string, date: string) {
  day.parse(date)
  const old = state.items.find(item => item.taskId === taskId && item.localDate === date)
  if (old?.status === 'completed') throw new Error('这项行动已经在该日完成')
  if (old) { old.status = 'planned'; old.updatedAt = new Date().toISOString(); return old }
  const item: PlanItem = { ...identity(), taskId, localDate: date, timezone: state.settings.timezone, status: 'planned', order: Math.max(0, ...state.items.filter(row => row.localDate === date).map(row => row.order)) + 1, pinned: false }
  state.items.push(item)
  return item
}
export const setSettings = (change: Partial<State['settings']>) => transact(s => { Object.assign(s.settings, change) })
export const setEnergy = (level: Energy) => transact(s => {
  const date = localDate(Date.now(), s.settings.timezone)
  s.energy = s.energy.filter(entry => entry.localDate !== date)
  s.energy.push({ localDate: date, level, updatedAt: new Date().toISOString() })
})
export function saveTask(fields: Omit<Fields<Task>, 'status' | 'archivedAt' | 'completedAt'>, id?: string, date?: string, itemId?: string, libraryId?: string) {
  return transact(s => {
    const resource = libraryId ? s.entries.find(entry => entry.id === libraryId && entry.kind === 'library' && !entry.archivedAt) : undefined
    if (libraryId && (!resource || id)) throw new Error('资料已不存在、已归档或任务不是新建')
    if (resource && orderedLibraryActions(resource.taskIds).length >= MAX_LIBRARY_ACTIONS) {
      throw new Error('一份资料最多关联三项优先实践行动')
    }
    if (fields.projectId && !s.projects.some(p => p.id === fields.projectId)) throw new Error('项目已不存在')
    if ([fields.goalId, ...fields.extraGoalIds].some(goalId => goalId && !s.goals.some(goal => goal.id === goalId))) throw new Error('目标已不存在')
    if (fields.habitId && !s.habits.some(h => h.id === fields.habitId)) throw new Error('习惯已不存在')
    if (fields.scheduledEnd && (!fields.scheduledStart || fields.scheduledEnd <= fields.scheduledStart)) throw new Error('结束时间须晚于开始时间')
    const old = s.tasks.find(t => t.id === id)
    if (id && (!old || old.archivedAt)) throw new Error('任务已不可编辑')
    const task = update(s.tasks, { ...fields, status: old?.status ?? 'open', completedAt: old?.completedAt, archivedAt: old?.archivedAt }, id)
    const oldItem = s.items.find(i => i.id === itemId)
    const today = localDate(Date.now(), s.settings.timezone)
    if (oldItem?.status === 'planned' && oldItem.localDate !== date) move(s, oldItem, date, today)
    if (!oldItem && date) {
      place(s, task.id, date)
      record(s, 'task', task.id, 'scheduled', today, { to: date })
    }
    if (resource) {
      resource.taskIds = [...orderedLibraryActions(resource.taskIds), task.id]
      resource.updatedAt = task.updatedAt
    }
    return task.id
  })
}
function move(state: State, item: PlanItem, date: string | undefined, today: string) {
  if (item.status !== 'planned' || date === item.localDate) return
  if (date) place(state, item.taskId, date)
  item.status = 'removed'
  item.updatedAt = new Date().toISOString()
  record(state, 'task', item.taskId, date ? 'rescheduled' : 'unscheduled', today, { from: item.localDate, to: date ?? null })
}
export const scheduleTask = (taskId: string, to?: string, itemId?: string) => transact(s => {
  if (!s.tasks.some(t => t.id === taskId && !t.archivedAt && t.status === 'open')) throw new Error('任务当前不可安排')
  const item = s.items.find(i => i.id === itemId && i.taskId === taskId)
  const date = localDate(Date.now(), s.settings.timezone)
  if (item) move(s, item, to, date)
  else if (to) { place(s, taskId, to); record(s, 'task', taskId, 'scheduled', date, { to }) }
})
export const archiveTask = (id: string) => transact(s => {
  const task = s.tasks.find(t => t.id === id && !t.archivedAt)
  if (!task) return
  task.archivedAt = task.updatedAt = new Date().toISOString()
  const date = localDate(Date.now(), s.settings.timezone)
  for (const i of s.items) if (i.taskId === id && i.status === 'planned') move(s, i, undefined, date)
  record(s, 'task', id, 'archived', date)
})
export const pinTask = (id: string) => transact(s => {
  const item = s.items.find(i => i.id === id && i.status === 'planned')
  if (!item) return
  const enable = !item.pinned
  for (const row of s.items) if (row.localDate === item.localDate && row.pinned) {
    row.pinned = false
    row.updatedAt = new Date().toISOString()
  }
  item.pinned = enable
  item.updatedAt = new Date().toISOString()
})
export const orderTask = (id: string, others: string[]) => transact(s => {
  const item = s.items.find(i => i.id === id && i.status === 'planned')
  if (!item) return
  others.forEach((otherId, index) => {
    const row = s.items.find(i => i.id === otherId && i.localDate === item.localDate && i.status === 'planned')
    if (row) { row.manualOrder = index; row.updatedAt = new Date().toISOString() }
  })
})
type TimeLinks = Pick<State['timeLogs'][number], 'taskId' | 'projectId' | 'focusSessionId' | 'skillId'>
function addTime(state: State, segments: Segment[], zone: string, links: TimeLinks) {
  for (const part of segments.flatMap(s => splitSegment(s, zone))) {
    const startAt = new Date(part.start).toISOString(), endAt = new Date(part.end).toISOString()
    if (links.focusSessionId && state.timeLogs.some(l => l.focusSessionId === links.focusSessionId && l.startAt === startAt && l.endAt === endAt)) continue
    state.timeLogs.push({ ...identity(), ...links, startAt, endAt, localDate: part.localDate, actualMinutes: (part.end - part.start) / 60000 })
  }
}
function logManualTime(state: State, start: number, duration: number, links: TimeLinks) {
  const end = start + Math.round(duration * 60000)
  if (!Number.isSafeInteger(start) || !Number.isFinite(duration) || end <= start || duration > 1440 || end > Date.now()) {
    throw new Error('请输入有效的已发生时段')
  }
  addTime(state, [{ start, end }], state.settings.timezone, links)
}
export const logTaskTime = (taskId: string, start: number, duration: number) => transact(s => {
  const task = s.tasks.find(t => t.id === taskId)
  if (!task) throw new Error('任务已不存在')
  logManualTime(s, start, duration, { taskId, projectId: task.projectId })
})
export const logGrowthTime = (skillId: string, start: number, duration: number) => transact(s => {
  if (!s.entries.some(skill => skill.id === skillId && skill.kind === 'growth' && !skill.archivedAt)) throw new Error('技能已不存在或已归档')
  logManualTime(s, start, duration, { skillId })
})
export const completeTask = (taskId: string, itemId: string | undefined, version: 'full' | 'minimum') => transact(s => {
  const task = s.tasks.find(t => t.id === taskId && !t.archivedAt)
  const item = s.items.find(i => i.id === itemId && i.taskId === taskId)
  if (!task || (itemId && item?.status !== 'planned') || (!item && (task.status === 'done' || version === 'minimum'))) return
  const now = Date.now(), iso = new Date(now).toISOString()
  const today = localDate(now, s.settings.timezone)
  const date = item?.localDate ?? today
  if (date > today) return
  const previous = progress(s, today)
  const eventId = record(s, 'task', taskId, item ? 'task-completed' : 'extra-completed', date, { itemId, version, actionTitle: version === 'minimum' ? task.minimumAction : task.title,
    estimateMinutes: (version === 'minimum' ? task.minimumEstimateMinutes : task.estimateMinutes) ?? null }, now)
  if (item) Object.assign(item, { status: 'completed', completedAt: iso, updatedAt: iso, variant: version, eventId })
  if (version === 'full') Object.assign(task, { status: 'done', completedAt: iso, updatedAt: iso })
  if (task.habitId) {
    const habit = s.habits.find(h => h.id === task.habitId)
    if (habit?.unit === 'check' && date <= today && !['na', 'rest'].includes(habitDay(s, habit, date).status)) {
      const log = s.habitLogs.find(l => l.habitId === habit.id && l.localDate === date)
      if (log) {
        log.sourceEventIds.push(eventId)
        log.updatedAt = iso
      } else {
        s.habitLogs.push({ ...identity(now), localDate: date, habitId: habit.id, manual: false, status: 'done', value: 1, sourceEventIds: [eventId] })
      }
    }
  }
  const next = progress(s, today)
  const celebrate = date === today && next.total > 0 && previous.done < previous.total && next.done === next.total &&
    !s.celebrations.some(c => c.localDate === today)
  if (celebrate) s.celebrations.push({ localDate: today, milestone: 'all-planned', celebratedAt: iso })
  return { eventId, celebrate }
})
export const undoCompletion = (eventId: string) => transact(s => {
  const event = s.events.find(e => e.id === eventId && ['task-completed', 'extra-completed'].includes(e.type))
  if (!event || s.events.some(e => e.type === 'completion-undone' && e.payload.eventId === eventId)) return false
  const item = s.items.find(i => i.id === event.payload.itemId)
  if (item && (item.status !== 'completed' || item.eventId !== eventId)) return false
  if (item) Object.assign(item, { status: 'planned', completedAt: undefined, variant: undefined, eventId: undefined, updatedAt: new Date().toISOString() })
  s.habitLogs = s.habitLogs.filter(log => {
    if (!log.sourceEventIds.includes(eventId)) return true
    log.sourceEventIds = log.sourceEventIds.filter(id => id !== eventId)
    log.updatedAt = new Date().toISOString()
    return log.manual || log.sourceEventIds.length > 0
  })
  record(s, 'task', event.entityId, 'completion-undone', localDate(Date.now(), s.settings.timezone), { eventId })
  const task = s.tasks.find(t => t.id === event.entityId)
  const full = s.events.filter(e => e.entityId === event.entityId && ['extra-completed', 'task-completed'].includes(e.type) && e.payload.version === 'full'
    && !s.events.some(r => r.type === 'completion-undone' && r.payload.eventId === e.id)).at(-1)
  if (task) Object.assign(task, { status: full ? 'done' : 'open', completedAt: full?.createdAt, updatedAt: new Date().toISOString() })
  return true
})
export function changeHabit(id: string, date: string, action: 'toggle' | 'add' | 'rest' | 'clear' | 'mark', value = 1) {
  return transact(s => {
    const habit = s.habits.find(h => h.id === id)
    if (!habit || date > localDate(Date.now(), s.settings.timezone) || habitDay(s, habit, date).status === 'na') return false
    const existing = s.habitLogs.filter(l => l.habitId === id && l.localDate === date)
    if (habit.unit === 'check') {
      const log = existing[0]
      const sourceEventIds = log?.sourceEventIds ?? []
      const remove = action === 'clear' || action === 'rest' || (action === 'toggle' && log?.manual && log.status === 'done')
      s.habitLogs = s.habitLogs.filter(l => l !== log)
      if (!remove || sourceEventIds.length || action === 'rest') {
        const rest = action === 'rest' && !sourceEventIds.length
        s.habitLogs.push({ ...(log ?? identity()), updatedAt: new Date().toISOString(), habitId: id, localDate: date,
          manual: !remove || rest, status: rest ? 'rest' : 'done', value: rest ? 0 : 1, sourceEventIds })
      }
      record(s, 'habit', id, 'habit-' + action, date, { value })
      return habitDay(s, habit, date).status === 'done'
    }
    const manual = existing.filter(l => l.manual)
    if (action === 'clear' || action === 'rest') {
      s.habitLogs = s.habitLogs.filter(l => !manual.includes(l))
      if (action === 'rest' && !existing.some(l => !l.manual)) {
        s.habitLogs.push({ ...identity(), habitId: id, localDate: date, manual: true, status: 'rest', value: 0, sourceEventIds: [] })
      }
    } else {
      if (!Number.isFinite(value) || value <= 0) return false
      s.habitLogs = s.habitLogs.filter(l => !(manual.includes(l) && l.status === 'rest'))
      s.habitLogs.push({ ...identity(), habitId: id, localDate: date, manual: true, status: 'done', value, sourceEventIds: [] })
    }
    record(s, 'habit', id, 'habit-' + action, date, { value })
    return habitDay(s, habit, date).status === 'done'
  })
}

const transitions: Record<Project['status'], Project['status'][]> = {
  draft: ['active', 'archived'], active: ['dormant', 'blocked', 'completed', 'archived'],
  dormant: ['active', 'blocked', 'archived'], blocked: ['active', 'dormant', 'archived'],
  completed: ['active', 'archived'], archived: ['draft', 'active', 'completed', 'dormant', 'blocked'],
}
export { transitions }
export function saveProject(fields: Fields<Project>, id?: string) {
  return transact(s => {
    const previous = s.projects.find(p => p.id === id)
    if (previous && previous.status !== fields.status && !transitions[previous.status].includes(fields.status)) throw new Error('项目状态已变更，请重新打开')
    if (previous?.status !== fields.status && fields.status === 'dormant' && (!fields.pauseReason.trim() || !fields.nextAction.trim() || !fields.lastProgress.trim())) {
      throw new Error('休眠前请填写暂停原因、最后进度和下一步')
    }
    const next = update(s.projects, fields, id)
    const date = localDate(Date.now(), s.settings.timezone)
    const statusEvent = previous?.status !== next.status ? record(s, 'project', next.id,
      next.status === 'active' && (previous?.status === 'dormant' || previous?.status === 'blocked') ? 'project-resumed' : 'project-status',
      date, { from: previous?.status ?? null, to: next.status, nextAction: next.nextAction }) : undefined
    for (const milestone of next.milestones) if (milestone.done && !previous?.milestones.some(m => m.id === milestone.id && m.done)) {
      record(s, 'project', next.id, 'milestone-completed', date, { title: milestone.title, milestoneId: milestone.id })
    }
    return { id: next.id, statusEvent }
  })
}
export const resumeProject = (id: string) => transact(s => {
  const p = s.projects.find(p => p.id === id)
  if (!p || (p.status !== 'dormant' && p.status !== 'blocked')) return
  const from = p.status
  p.status = 'active'
  p.updatedAt = new Date().toISOString()
  record(s, 'project', id, 'project-resumed', localDate(Date.now(), s.settings.timezone), { from, to: p.status, nextAction: p.nextAction })
})
export const undoProjectDormancy = (id: string, eventId: string) => transact(s => {
  const project = s.projects.find(p => p.id === id && p.status === 'dormant')
  const latest = s.events.filter(e => e.entityId === id && ['project-status', 'project-resumed'].includes(e.type)).at(-1)
  if (!project || latest?.id !== eventId || (latest.payload.from !== 'active' && latest.payload.from !== 'blocked')) return false
  project.status = latest.payload.from
  project.updatedAt = new Date().toISOString()
  record(s, 'project', id, 'project-status', localDate(Date.now(), s.settings.timezone),
    { from: 'dormant', to: project.status, eventId })
  return true
})
export const saveHabit = (fields: Fields<Habit>, id?: string) => transact(s => {
  if (fields.endDate && fields.endDate < fields.startDate) throw new Error('结束日不能早于开始日')
  if (fields.frequency === 'weekdays' && !fields.weekdays.length) throw new Error('请选择至少一个星期日')
  if (fields.unit === 'check' && (!Number.isInteger(fields.target) || (['daily', 'weekdays'].includes(fields.frequency) && fields.target !== 1))) {
    throw new Error('布尔打卡以整次计数，每天或指定星期的目标应为 1 次')
  }
  if (s.habits.find(h => h.id === id)?.unit !== fields.unit && s.habitLogs.some(l => l.habitId === id)) throw new Error('已记录的习惯不能更换计量单位')
  return update(s.habits, fields, id).id
})
export const pauseHabit = (id: string) => transact(s => {
  const h = s.habits.find(h => h.id === id)
  if (!h) return
  const today = localDate(Date.now(), s.settings.timezone)
  if (h.pausedAt && h.pausedAt < today) h.pastPauses = [...(h.pastPauses ?? []), { start: h.pausedAt, end: addDays(today, -1) }]
  h.pausedAt = h.pausedAt ? undefined : today
  h.updatedAt = new Date().toISOString()
})
export function assertGoal(goals: Goal[], candidate: Goal) {
  if (candidate.startDate > candidate.endDate) throw new Error('目标结束日不能早于开始日')
  const ids = new Set([candidate.id])
  let next = candidate.parentId
  while (next) {
    if (ids.has(next)) throw new Error('目标层级不能循环引用')
    ids.add(next)
    const parent = goals.find(g => g.id === next)
    if (!parent) throw new Error('上级目标已不存在')
    next = parent.parentId
  }
}
export function saveRecord<K extends Exclude<Collection, 'tasks' | 'projects' | 'habits'>>(key: K, fields: Fields<State[K][number]>, id?: string) {
  return transact(s => {
    const rows = s[key] as State[K][number][]
    const plan = key === 'plans' ? fields as Fields<State['plans'][number]> : undefined
    const existingId = plan && s.plans.find(p => p.period === plan.period && p.startDate === plan.startDate)?.id
    const next = update(rows, fields, id ?? existingId)
    if (key === 'goals') assertGoal(s.goals, next as Goal)
    if (key === 'routines') {
      const rule = next as State['routines'][number]
      if (!rule.weekdays.length || (rule.endDate && rule.startDate > rule.endDate)) throw new Error('请选择重复星期并检查日期范围')
    }
    return next.id
  })
}
type LibraryFields = Pick<State['entries'][number], 'title' | 'author' | 'description' | 'url' | 'rating' | 'resourceDate' | 'taskIds'> & { category: LibraryCategory }
export function saveLibraryItem(fields: LibraryFields, id?: string) {
  return transact(state => {
    const previous = state.entries.find(entry => entry.id === id && entry.kind === 'library')
    if (id && (!previous || previous.archivedAt)) throw new Error('资料已不存在或已归档')
    const taskIds = orderedLibraryActions(fields.taskIds)
    if (taskIds.length > MAX_LIBRARY_ACTIONS) throw new Error('一份资料最多关联三项优先实践行动')
    for (const taskId of taskIds) {
      const task = state.tasks.find(task => task.id === taskId)
      if (!task || (task.archivedAt && !previous?.taskIds.includes(taskId))) throw new Error('关联任务已不存在或已归档')
    }
    update(state.entries, { kind: 'library', metric: 0, ...previous, ...fields, taskIds }, id)
  })
}
export const setLibraryArchived = (id: string, archived: boolean) => transact(state => {
  const item = state.entries.find(entry => entry.id === id && entry.kind === 'library')
  if (!item) throw new Error('资料已不存在')
  item.updatedAt = new Date().toISOString()
  item.archivedAt = archived ? item.updatedAt : undefined
})
export function saveGrowthSkill(fields: Pick<State['entries'][number], 'title' | 'description' | 'roleId' | 'taskIds'>, id?: string) {
  return transact(s => {
    const previous = s.entries.find(entry => entry.id === id && entry.kind === 'growth')
    if (id && (!previous || previous.archivedAt)) throw new Error('技能已不存在或已归档')
    if (fields.roleId && !s.roles.some(role => role.id === fields.roleId)) throw new Error('关联角色已不存在')
    const taskIds = [...new Set(fields.taskIds)]
    if (taskIds.some(taskId => !s.tasks.some(task => task.id === taskId))) throw new Error('关联任务已不存在')
    update(s.entries, { kind: 'growth', category: '', url: '', author: '', rating: 0, metric: 0, ...previous, ...fields, taskIds }, id)
  })
}
export const setGrowthArchived = (id: string, archived: boolean) => transact(s => {
  const skill = s.entries.find(entry => entry.id === id && entry.kind === 'growth')
  if (!skill) throw new Error('技能已不存在')
  skill.updatedAt = new Date().toISOString()
  skill.archivedAt = archived ? skill.updatedAt : undefined
})
type GrowthEvidenceFields = Fields<Extract<GrowthEvidence, { kind: 'result' }>> | Fields<Extract<GrowthEvidence, { kind: 'milestone' }>>
export function saveGrowthEvidence(fields: Omit<GrowthEvidenceFields, 'archivedAt'> & { targetDate?: string }, id?: string) {
  return transact(s => {
    if (!s.entries.some(skill => skill.id === fields.skillId && skill.kind === 'growth' && !skill.archivedAt)) throw new Error('技能已不存在或已归档')
    const previous = s.growthEvidence.find(item => item.id === id)
    if (id && (!previous || previous.archivedAt || previous.skillId !== fields.skillId || previous.kind !== fields.kind)) {
      throw new Error('记录已变更，请重新打开')
    }
    if (fields.taskId && !s.tasks.some(task => task.id === fields.taskId)) throw new Error('关联任务已不存在')
    const today = localDate(Date.now(), s.settings.timezone)
    if (fields.achievedOn && fields.achievedOn > today) throw new Error('达成日期不能晚于今天')
    if (fields.kind === 'result') {
      if (!fields.achievedOn) throw new Error('请填写成果日期')
      update(s.growthEvidence, { ...fields, kind: 'result', achievedOn: fields.achievedOn }, id)
    } else {
      update(s.growthEvidence, { ...fields, kind: 'milestone' }, id)
    }
  })
}
export const setGrowthEvidenceArchived = (id: string, archived: boolean) => transact(s => {
  const evidence = s.growthEvidence.find(item => item.id === id)
  if (!evidence) throw new Error('记录已不存在')
  evidence.updatedAt = new Date().toISOString()
  evidence.archivedAt = archived ? evidence.updatedAt : undefined
})
export const setGrowthMilestoneReached = (id: string, reached: boolean) => transact(s => {
  const milestone = s.growthEvidence.find(item => item.id === id)
  if (!milestone || milestone.kind !== 'milestone' || milestone.archivedAt ||
    !s.entries.some(skill => skill.id === milestone.skillId && !skill.archivedAt)) throw new Error('里程碑已不存在或已归档')
  if (Boolean(milestone.achievedOn) === reached) return false
  milestone.updatedAt = new Date().toISOString()
  milestone.achievedOn = reached ? localDate(Date.now(), s.settings.timezone) : undefined
  return true
})
export const saveDailyReflection = (date: string, text: string) => transact(s => {
  if (day.parse(date) > localDate(Date.now(), s.settings.timezone)) throw new Error('不能记录未来日期的回顾')
  const entry = s.dailyReflections.find(record => record.localDate === date)
  if (text.trim()) update(s.dailyReflections, { localDate: date, text: text.trim() }, entry?.id)
  else s.dailyReflections = s.dailyReflections.filter(record => record.id !== entry?.id)
})
export const saveReview = (fields: Pick<State['reviews'][number], 'period' | 'startDate' | 'endDate' | 'answers'>) => transact(s => {
  const now = Date.now()
  const date = localDate(now, s.settings.timezone)
  const snapshot = reviewSnapshot(s, fields.period, fields.startDate, fields.endDate, date)
  s.reviews.push({ ...identity(now), ...fields, savedAt: new Date(now).toISOString(), snapshot })
})
export const generateRoutines = (expected: string) => transact(s => {
  const today = localDate(Date.now(), s.settings.timezone)
  if (expected !== today) return
  for (const rule of dueRoutines(s, today)) {
    const task = update(s.tasks, { title: rule.title, status: 'open', priority: 0, notes: '', extraGoalIds: [],
      projectId: rule.projectId, goalId: rule.goalId, scheduledStart: rule.scheduledStart, estimateMinutes: rule.estimateMinutes,
      minimumAction: rule.minimumAction, minimumEstimateMinutes: rule.minimumEstimateMinutes, routineId: rule.id, routineDate: today })
    place(s, task.id, today)
    record(s, 'task', task.id, 'scheduled', today, { to: today, routineId: rule.id })
  }
})
export function saveInboxEntry(fields: InboxContent, id?: string) {
  return transact(state => {
    const existing = state.entries.find(entry => entry.id === id && entry.kind === 'inbox' && !entry.archivedAt && !entry.convertedEntityId)
    if (id && !existing) throw new Error('条目已归档或已转换')
    const content = prepareInboxContent(fields)
    const inboxOriginal = existing?.inboxOriginal ?? (existing ? inboxContent(existing) : content)
    return update(state.entries, { kind: 'inbox', category: '', author: '', rating: 0, metric: 0, taskIds: [],
      ...existing, ...content, inboxOriginal }, id).id
  })
}
export const setInboxArchived = (id: string, archived: boolean) => transact(state => {
  const item = state.entries.find(entry => entry.id === id && entry.kind === 'inbox')
  if (!item || item.convertedEntityId) throw new Error('条目已转换或不存在')
  item.updatedAt = new Date().toISOString()
  item.archivedAt = archived ? item.updatedAt : undefined
})
export const convertInbox = (id: string, kind: InboxTargetKind) => transact(state => {
  const entry = state.entries.find(item => item.id === id && item.kind === 'inbox' && !item.archivedAt && !item.convertedEntityId)
  if (!entry) return
  const now = Date.now()
  const target = identity(now)
  const source = inboxContent(entry)
  const notes = [source.description, source.url].filter(Boolean).join('\n\n')
  if (kind === 'task') state.tasks.push({ ...target, title: source.title, notes, minimumAction: '', extraGoalIds: [], priority: 0, status: 'open' })
  if (kind === 'project') state.projects.push({ ...target, title: source.title, notes, nextAction: '', pauseReason: '', lastProgress: '', resources: '', outcomes: '', color: '#A78BFA', progressMode: 'tasks', progress: 0, target: 0, milestones: [], status: 'draft' })
  if (kind === 'dream') state.vision.push({ ...target, title: source.title, description: notes, kind: 'dream', category: '想做', status: '想法', availability: '', constraints: '', order: now })
  if (kind === 'library') state.entries.push({ ...target, ...source, kind: 'library', category: '链接', author: '', rating: 0, metric: 0, taskIds: [] })
  entry.inboxOriginal ??= source
  entry.inboxConversion = { kind, convertedAt: target.createdAt, source }
  entry.archivedAt = entry.updatedAt = target.createdAt
  entry.convertedEntityId = target.id
  return target.id
})

function closeSegment(f: Focus, now: number) {
  if (f.runningSince === undefined) return
  const end = Math.min(now, f.deadlineAt ?? now)
  if (end > f.runningSince) f.segments.push({ start: f.runningSince, end })
  f.runningSince = f.deadlineAt = undefined
}
function finish(state: State, f: Focus, now: number) {
  closeSegment(f, now)
  f.status = 'completed'
  f.updatedAt = f.endedAt = new Date(now).toISOString()
  addTime(state, f.segments, f.timezone, { taskId: f.taskId, projectId: f.projectId, focusSessionId: f.id })
  record(state, 'focus', f.id, 'focus-completed', localDate(now, f.timezone), {}, now)
}
export const finishFocus = (id: string, now = Date.now()) => transact(s => {
  const f = session(s)
  if (f?.id !== id || f.status !== 'running' || f.deadlineAt === undefined || now < f.deadlineAt) return false
  finish(s, f, f.deadlineAt)
  return true
})
export const toggleFocus = (expectedId: string | undefined, expectedStatus: Focus['status'] | undefined, taskId?: string, now = Date.now()) => transact(s => {
  const f = session(s)
  if (f?.id !== expectedId || f?.status !== expectedStatus) return
  if (!f) {
    const task = s.tasks.find(t => t.id === taskId && !t.archivedAt)
    const plannedSeconds = s.settings.focusDurationMinutes * 60
    s.focus.push({ ...identity(now), taskId: task?.id, projectId: task?.projectId, label: task?.title ?? '自由专注',
      plannedSeconds, status: 'running', runningSince: now, deadlineAt: now + plannedSeconds * 1000,
      segments: [], localDate: localDate(now, s.settings.timezone), timezone: s.settings.timezone })
  } else if (f.status === 'running') {
    if (remaining(f, now) === 0 && f.deadlineAt !== undefined) { finish(s, f, f.deadlineAt); return true }
    closeSegment(f, now)
    f.status = 'paused'
    f.updatedAt = new Date(now).toISOString()
  } else {
    f.status = 'running'
    f.updatedAt = new Date(now).toISOString()
    f.runningSince = now
    f.deadlineAt = now + f.plannedSeconds * 1000 - accumulated(f)
  }
})
export const resetFocus = (id: string, keep: boolean, now = Date.now()) => transact(s => {
  const f = session(s)
  if (f?.id !== id) return
  if (f.status === 'running' && f.deadlineAt !== undefined && now >= f.deadlineAt) {
    finish(s, f, f.deadlineAt)
    return true
  }
  closeSegment(f, now)
  f.status = 'cancelled'
  f.updatedAt = f.endedAt = new Date(now).toISOString()
  if (keep) addTime(s, f.segments, f.timezone, { taskId: f.taskId, projectId: f.projectId, focusSessionId: f.id })
  record(s, 'focus', id, 'focus-cancelled', localDate(now, f.timezone), { keep }, now)
})
