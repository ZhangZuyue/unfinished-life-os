import { z } from 'zod'
import { roleFields, valueFields, dreamFields, visionFields, resourceFields } from './visionSchema'

const number = z.number().nonnegative()
const id = z.union([z.number().int(), z.string().min(1)]).transform(String)
const name = z.string().min(1)
const date = z.iso.date()
const monday = date.refine(value => new Date(value).getUTCDay() === 1)
const timestamp = z.iso.datetime({ offset: true })
const textMap = z.record(z.string(), z.string())
export const reviewAnswers = z.looseObject({ a: z.string(), b: z.string(), c: z.string(), d: z.string(), e: z.string().optional(), f: z.string().optional() })
const seriesBucket = z.object({ start: date, end: date, planned: number, done: number, est: number,
  focus: number, sessions: number, habMin: number })
export const reviewStats = z.looseObject({
  series: z.array(seriesBucket).optional(), milestones: z.object({ total: number, done: number }).optional(),
  excludedSummaries: number.optional(),
  wk: monday, planned: number, done: number, est: number, focus: number, sessions: number,
  habMin: number, achieved: number, tracked: number, theme: z.string(),
  ev: z.looseObject({ pause: number, restart: number, complete: number, start: number }),
  habits: z.array(z.looseObject({ n: name, k: number.nullable(), t: number, u: z.string(), ok: z.boolean(), src: z.enum(['live','hist','none']) })),
})
const v1 = z.object({
  app: z.literal('unfinished'), v: z.literal(1), weekKey: monday,
  projects: z.array(z.looseObject({ id, n: name, st: z.enum(['active','blocked','completed','draft','dormant']) })),
  tasks: z.array(z.looseObject({ id, t: name, done: z.boolean(), d: date.nullable(), min: number,
    doneAt: timestamp.nullish(), pr: z.string().optional(), hab: z.string().optional(),
    auto: z.object({ n: name, i: z.int().min(0).max(6), prev: number, set: z.boolean() }).nullish() })),
  habits: z.array(z.looseObject({ n: name, proj: z.string().optional(), type: z.enum(['qty','week','daily']),
    w: z.array(number).length(7), hist: z.array(number).max(6).default([]) })),
  sessions: z.array(z.looseObject({ at: timestamp, d: date, min: number, pr: z.string().optional(), tid: id.nullish() })).default([]),
  events: z.array(z.looseObject({ at: timestamp, d: date, id: id.nullish(), n: z.string(), from: z.string(), to: z.string() })).default([]),
  reviews: z.array(z.looseObject({ id, wk: monday, savedAt: timestamp, answers: reviewAnswers, stats: reviewStats })).default([]),
  goals: z.array(z.looseObject({ id, parent: id.nullish(), lv: z.enum(['year','quarter','month','week']), pk: name, t: name, done: z.boolean() })).default([]),
  milestones: z.array(z.looseObject({ id, mk: name, t: name, done: z.boolean() })).default([]),
  roles: z.array(z.object({ id, ...roleFields })).default([]),
  values: z.array(z.object({ id, ...valueFields })).default([]),
  dreams: z.array(z.object({ id, ...dreamFields, proj: z.string().optional() })).default([]),
  vision: z.array(z.object({ id, ...visionFields })).default([]),
  resources: z.array(z.object({ id, ...resourceFields, proj: z.string().optional() })).default([]),
  settings: z.looseObject({ theme: z.enum(['dark','light']), calm: z.boolean() }).optional(),
  weekThemes: textMap.default({}), monthThemes: textMap.default({}), drafts: z.record(z.string(), reviewAnswers.partial()).default({}),
})

function withIds<T extends { id: string }>(rows: T[], prefix: string) {
  const ids = new Set<string>()
  return rows.map(row => {
    const id = prefix + ':' + row.id
    if (ids.has(id)) throw Error('备份含重复 ID：' + id)
    ids.add(id)
    return { ...row, id }
  })
}

function offsetDate(week: string, days: number) {
  const value = new Date(week)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

export function migratePrototype(input: unknown) {
  const parsed = v1.safeParse(input)
  if (!parsed.success) throw Error('v1 备份格式错误：' + parsed.error.issues[0].path.join('.'))
  const data = parsed.data
  const warnings = new Set<string>()
  function reference(rows: { id: string; n: string }[], label?: string) {
    if (!label) return null
    const matches = rows.filter(row => row.n === label)
    if (matches.length === 1) return matches[0].id
    if (label !== '未分类') warnings.add('无法唯一关联：' + label)
    return null
  }
  const roles = withIds(data.roles, 'role').map((role, order) => ({ ...role, order }))
  const projects = withIds(data.projects, 'project').map(project => ({
    ...project, roleId: reference(roles, typeof project.r === 'string' ? project.r : undefined),
  }))
  const occurrences = new Map<string, number>()
  const habits = data.habits.map(({ proj, w, hist, ...habit }, order) => {
    const occurrence = occurrences.get(habit.n) ?? 0
    occurrences.set(habit.n, occurrence + 1)
    return { ...habit, order, id: JSON.stringify(['habit', habit.n, occurrence]), projectId: reference(projects, proj), roleId: reference(roles, typeof habit.role === 'string' ? habit.role : undefined), w, hist }
  })
  const habitLogs = habits.flatMap(h => h.w.flatMap((value, i) => {
    if (h.type !== 'qty' && ![0,1,2,3].includes(value)) throw Error('无效打卡状态')
    const date = offsetDate(data.weekKey, i)
    return value ? [{ id: h.id + '/' + date, habitId: h.id, date, value, kind: h.type === 'qty' ? 'minutes' : 'status' }] : []
  }))
  const habitWeeks = habits.flatMap(h => h.hist.map((value, i) => {
    const week = offsetDate(data.weekKey, 7 * (i - h.hist.length))
    return { id: h.id + '/' + week, habitId: h.id, week, value, unit: h.type === 'qty' ? 'minutes' : 'count' }
  }))
  const tasks = withIds(data.tasks, 'task').map(({ t, pr, hab, d, doneAt, auto, ...row }) => ({
    ...row, title: t, date: d, completedAt: row.done ? doneAt ?? null : null,
    projectId: reference(projects, pr), habitId: reference(habits, hab),
    auto: auto ? { habitId: reference(habits, auto.n), dayIndex: auto.i, previous: auto.prev, changed: auto.set } : null,
  }))
  const goals = withIds(data.goals, 'goal')
  const levels = ['year','quarter','month','week']
  const rows = {
    tasks, projects, habits: habits.map(h => dataHabit(h)), habitLogs, habitWeeks,
    reviews: withIds(data.reviews, 'review'),
    sessions: data.sessions.map(({ pr, tid, ...s }, i) => {
      const taskId = tid == null ? null : 'task:' + tid
      const exists = tasks.some(t => t.id === taskId)
      if (taskId && !exists) warnings.add('专注记录关联的任务已缺失：' + tid)
      return { ...s, id: 'session:' + i, projectId: reference(projects, pr), taskId: exists ? taskId : null }
    }),
    projectEvents: data.events.map(({ id, ...e }, i) => ({
      ...e, id: 'event:' + i, projectId: projects.find(p => p.id === 'project:' + id)?.id ?? reference(projects, e.n),
    })),
    milestones: withIds(data.milestones, 'milestone'),
    goals: goals.map(({ parent, ...goal }) => {
      const target = goals.find(g => g.id === 'goal:' + parent)
      if (parent != null && (!target || levels.indexOf(target.lv) >= levels.indexOf(goal.lv))) throw Error('目标父级无效')
      return { ...goal, parentId: target?.id ?? null, roleId: reference(roles, typeof goal.role === 'string' ? goal.role : undefined) }
    }),
    roles, values: withIds(data.values, 'value'),
    dreams: withIds(data.dreams, 'dream').map(({ proj, ...dream }) => ({ ...dream, projectId: reference(projects, proj) })),
    vision: withIds(data.vision, 'vision').map(item => ({ ...item, roleId: reference(roles, item.role) })),
    resources: withIds(data.resources, 'resource').map(({ proj, ...resource }) => ({ ...resource, projectId: reference(projects, proj) })),
    settings: data.settings ? [{ id: 'preferences', ...data.settings }] : [],
    weekThemes: entries(data.weekThemes), monthThemes: entries(data.monthThemes), drafts: entries(data.drafts),
  }
  return { rows, warnings: [...warnings] }
}

function dataHabit<T extends { w: number[]; hist: number[] }>(habit: T) {
  const { w, hist, ...record } = habit
  void w
  void hist
  return record
}
function entries<T>(map: Record<string, T>) {
  return Object.entries(map).map(([id, value]) => ({ id, value }))
}
export type ImportPlan = ReturnType<typeof migratePrototype>