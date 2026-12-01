import { z } from 'zod'
import { inboxTargetKinds } from './inbox'

export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const parsed = new Date(value)
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === value
}, '日期无效')
const id = z.uuid()
const stamp = z.iso.datetime()
const base = { id, createdAt: stamp, updatedAt: stamp }
const title = z.string().trim().min(1).max(400)
const minutes = z.number().finite().nonnegative().max(525600)
const timezone = z.string().refine(value => {
  try { new Intl.DateTimeFormat('zh-CN', { timeZone: value }); return true }
  catch { return false }
}, '时区无效')
export const energyLevel = z.enum(['low', 'normal', 'high'])
export const projectStatus = z.enum(['draft', 'active', 'dormant', 'blocked', 'completed', 'archived'])
export const periodType = z.enum(['week', 'month', 'quarter', 'year'])
const variant = z.enum(['full', 'minimum'])
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const segment = z.object({ start: z.number().int().nonnegative(), end: z.number().int().nonnegative() }).refine(s => s.end > s.start)
const settings = z.object({
  timezone, locale: z.literal('zh-CN'), weekStart: z.union([z.literal(0), z.literal(1)]),
  theme: z.enum(['dark', 'light', 'system']), motionLevel: z.enum(['full', 'reduced']),
  celebrationEnabled: z.boolean(), focusDurationMinutes: z.number().int().min(1).max(180), focusDimmingEnabled: z.boolean(),
})
const task = z.object({
  ...base, title, status: z.enum(['open', 'done']), completedAt: stamp.optional(), priority: z.number().int().min(0).max(2),
  estimateMinutes: minutes.optional(), minimumAction: z.string(), minimumEstimateMinutes: minutes.optional(),
  projectId: id.optional(), goalId: id.optional(), extraGoalIds: z.array(id), habitId: id.optional(), dueDate: day.optional(),
  scheduledStart: clockTime.optional(), scheduledEnd: clockTime.optional(),
  notes: z.string(), archivedAt: stamp.optional(), routineId: id.optional(), routineDate: day.optional(),
})
const routine = z.object({
  ...base, title, startDate: day, endDate: day.optional(), weekdays: z.array(z.number().int().min(0).max(6)),
  projectId: id.optional(), goalId: id.optional(), estimateMinutes: minutes.optional(), scheduledStart: clockTime.optional(),
  minimumAction: z.string(), minimumEstimateMinutes: minutes.optional(), paused: z.boolean(),
})
const item = z.object({
  ...base, taskId: id, localDate: day, timezone, status: z.enum(['planned', 'completed', 'removed']),
  completedAt: stamp.optional(), variant: variant.optional(), eventId: id.optional(), pinned: z.boolean(), order: z.number(), manualOrder: z.number().optional(),
})
const project = z.object({
  ...base, title, status: projectStatus, roleId: id.optional(), goalId: id.optional(),
  nextAction: z.string(), pauseReason: z.string(), lastProgress: z.string(), resources: z.string(), resumeDate: day.optional(),
  notes: z.string(), outcomes: z.string(), color: z.string().regex(/^#[\da-f]{6}$/i),
  progressMode: z.enum(['manual', 'tasks', 'metric', 'milestones']), progress: minutes, target: minutes,
  milestones: z.array(z.object({ id, title, done: z.boolean() })),
})
const habit = z.object({
  ...base, title, projectId: id.optional(), roleId: id.optional(),
  frequency: z.enum(['daily', 'weekdays', 'weekly', 'monthly', 'total']),
  weekdays: z.array(z.number().int().min(0).max(6)), target: z.number().positive().max(525600),
  unit: z.enum(['check', 'minutes', 'quantity']), minimum: z.string(), startDate: day, endDate: day.optional(), pausedAt: day.optional(), pastPauses: z.array(z.object({ start: day, end: day })).optional(),
})
const habitLog = z.object({
  ...base, habitId: id, localDate: day, status: z.enum(['done', 'rest']), value: minutes, sourceEventIds: z.array(id),
  manual: z.boolean(),
})
const event = z.object({
  ...base, entity: z.enum(['task', 'project', 'habit', 'focus']), entityId: id,
  type: z.string().min(1), localDate: day, payload: z.record(z.string(), z.unknown()),
})
const focus = z.object({
  ...base, taskId: id.optional(), projectId: id.optional(), label: title, plannedSeconds: z.number().int().min(60).max(10800),
  status: z.enum(['running', 'paused', 'completed', 'cancelled']),
  runningSince: z.number().int().optional(), deadlineAt: z.number().int().optional(),
  segments: z.array(segment), localDate: day, timezone, endedAt: stamp.optional(),
})
const timeLog = z.object({
  ...base, taskId: id.optional(), projectId: id.optional(), focusSessionId: id.optional(), skillId: id.optional(),
  startAt: stamp, endAt: stamp, actualMinutes: minutes, localDate: day,
})
const role = z.object({ ...base, title, description: z.string(), color: z.string().regex(/^#[\da-f]{6}$/i), archivedAt: stamp.optional(), order: z.number() })
const visionEntry = z.object({
  ...base, title, description: z.string(), kind: z.enum(['value', 'dream', 'vision', 'resource']),
  category: z.string(), status: z.string(), roleId: id.optional(), projectId: id.optional(), year: z.number().int().optional(),
  availability: z.string(), constraints: z.string(), order: z.number(),
})
const goal = z.object({
  ...base, title, parentId: id.optional(), roleId: id.optional(), visionId: id.optional(), period: periodType,
  startDate: day, endDate: day, metric: z.enum(['manual', 'tasks', 'quantity']),
  target: minutes, current: minutes, status: z.enum(['active', 'paused', 'completed']), notes: z.string(),
})
const plan = z.object({ ...base, period: periodType, startDate: day, endDate: day, theme: z.string(), goalIds: z.array(id), milestones: z.string(), repeated: z.string(), deadlines: z.string() })
const count = z.number().int().nonnegative()
const reviewBucket = z.object({
  start: day, end: day, completed: count, minimum: count, extra: count,
  minutes: z.number().nonnegative().nullable(), projectChanges: count, restarted: count, milestones: count,
})
const reflectionContent = { localDate: day, text: z.string().trim().min(1).max(280) }
const snapshot = z.object({
  completed: z.number(), minimum: z.number(), minutes: z.number(), timed: z.number(),
  habits: z.array(z.object({ title, achieved: z.number(), target: z.number(), unit: z.string(), rate: z.number() })),
  restarted: z.number(), projectChanges: z.number(), milestones: z.number(),
  dailyNotes: z.array(z.object(reflectionContent)).optional(),
  trends: z.object({ asOf: day, completedTasks: count, timeLogCount: count, buckets: z.array(reviewBucket).min(1).max(12) }).optional(),
})
const dailyReflection = z.object({ ...base, ...reflectionContent })
const review = z.object({
  ...base, period: periodType, startDate: day, endDate: day, savedAt: stamp,
  answers: z.record(z.string(), z.string()), snapshot,
})
const webUrl = z.union([z.literal(''), z.url({ protocol: /^https?$/ })])
const inboxSource = z.object({ title, description: z.string(), url: webUrl })
const inboxConversion = z.object({ kind: z.enum(inboxTargetKinds), convertedAt: stamp, source: inboxSource })
const entry = z.object({
  ...base, title, kind: z.enum(['inbox', 'library', 'growth']), category: z.string(), description: z.string(),
  url: webUrl, inboxOriginal: inboxSource.optional(), inboxConversion: inboxConversion.optional(), author: z.string(), rating: z.number().min(0).max(5),
  archivedAt: stamp.optional(), convertedEntityId: id.optional(), taskIds: z.array(id), roleId: id.optional(), metric: minutes,
  resourceDate: day.optional(),
})
const growthEvidenceBase = { ...base, skillId: id, title, description: z.string(), taskId: id.optional(), archivedAt: stamp.optional() }
const growthEvidence = z.discriminatedUnion('kind', [
  z.object({ ...growthEvidenceBase, kind: z.literal('result'), achievedOn: day }),
  z.object({ ...growthEvidenceBase, kind: z.literal('milestone'), targetDate: day.optional(), achievedOn: day.optional() }),
])
export const stateSchema = z.object({
  settings, tasks: z.array(task), items: z.array(item), projects: z.array(project), habits: z.array(habit),
  habitLogs: z.array(habitLog), events: z.array(event), focus: z.array(focus), timeLogs: z.array(timeLog),
  energy: z.array(z.object({ localDate: day, level: energyLevel, updatedAt: stamp })),
  dailyReflections: z.array(dailyReflection).default([]),
  growthEvidence: z.array(growthEvidence).default([]),
  celebrations: z.array(z.object({ localDate: day, milestone: z.literal('all-planned'), celebratedAt: stamp })),
  routines: z.array(routine).default([]), roles: z.array(role), vision: z.array(visionEntry), goals: z.array(goal), plans: z.array(plan), reviews: z.array(review), entries: z.array(entry),
})
export type State = z.infer<typeof stateSchema>
export type GrowthEvidence = z.infer<typeof growthEvidence>
export type ReviewSnapshot = z.infer<typeof snapshot>
export type ReviewBucket = z.infer<typeof reviewBucket>
export type Task = z.infer<typeof task>
export type PlanItem = z.infer<typeof item>
export type Project = z.infer<typeof project>
export type Habit = z.infer<typeof habit>
export type Focus = z.infer<typeof focus>
export type Goal = z.infer<typeof goal>
export type Routine = z.infer<typeof routine>
export type Period = z.infer<typeof periodType>
export type Energy = z.infer<typeof energyLevel>
export type Segment = z.infer<typeof segment>
export const defaults: State['settings'] = {
  locale: 'zh-CN', timezone: 'Asia/Tokyo', weekStart: 1, theme: 'dark',
  motionLevel: 'full', celebrationEnabled: true, focusDurationMinutes: 25, focusDimmingEnabled: true,
}
export function emptyState(): State {
  return { settings: { ...defaults }, tasks: [], items: [], projects: [], habits: [], habitLogs: [], events: [], focus: [],
    timeLogs: [], energy: [], dailyReflections: [], growthEvidence: [], celebrations: [], routines: [], roles: [], vision: [], goals: [], plans: [], reviews: [], entries: [] }
}
export function identity(ms = Date.now()) {
  const timestamp = new Date(ms).toISOString()
  return { id: crypto.randomUUID(), createdAt: timestamp, updatedAt: timestamp }
}
