import { z } from 'zod'
import { roleRecord, valueRecord, dreamRecord, visionRecord, resourceRecord } from './visionSchema'
import { reviewAnswers, reviewStats } from './prototypeMigration'

const identifier = z.string().min(1)
const optionalReference = identifier.nullable()
const date = z.iso.date()
const monday = date.refine(value => new Date(value).getUTCDay() === 1)
const timestamp = z.iso.datetime({ offset: true })
const amount = z.number().nonnegative()
const projectStatus = z.enum(['active', 'blocked', 'completed', 'draft', 'dormant'])
const goalLevel = z.enum(['year', 'quarter', 'month', 'week'])
const record = <T extends z.ZodRawShape>(fields: T) => z.array(z.looseObject({ id: identifier, ...fields }))

const tableSchemas = {
  tasks: record({ title: identifier, date: date.nullable(), completedAt: timestamp.nullable(),
    done: z.boolean().optional(), completedByFocusSessionId: identifier.optional(), projectId: optionalReference, habitId: optionalReference,
    auto: z.looseObject({ habitId: optionalReference, dayIndex: z.int().min(0).max(6),
      previous: amount, changed: z.boolean() }).nullish() }),
  projects: record({ n: identifier, roleId: optionalReference.optional(), st: projectStatus, lastActivityAt: timestamp.optional(),
    pmode: z.enum(['none', 'count', 'check', 'tasks', 'manual']).optional(),
    pv: z.number().nullable().optional(), pcur: amount.optional(), ptar: amount.optional(),
    punit: z.string().optional(), items: z.array(z.looseObject({ t: z.string(), done: z.boolean() })).optional() }),
  habits: record({ n: identifier, roleId: optionalReference.optional(), projectId: optionalReference, type: z.enum(['qty', 'week', 'daily']) }),
  habitLogs: record({ habitId: identifier, date, value: amount, kind: z.enum(['minutes', 'status']), taskIds: z.array(identifier).optional() }),
  habitWeeks: record({ habitId: identifier, week: monday, value: amount, unit: z.enum(['minutes', 'count']) }),
  sessions: record({ at: timestamp, d: date, min: amount, projectId: optionalReference, taskId: optionalReference }),
  projectEvents: record({ at: timestamp, d: date, n: z.string(), from: z.string(), to: z.string(), projectId: optionalReference }),
  reviews: record({ wk: monday, savedAt: timestamp, answers: reviewAnswers, stats: reviewStats,
    period: z.object({ kind: z.enum(['month', 'quarter', 'year']), start: date, end: date }).optional() }),
  goals: record({ roleId: optionalReference.optional(), lv: goalLevel, pk: identifier, t: identifier, done: z.boolean(), parentId: optionalReference }),
  roles: z.array(roleRecord).default([]), values: z.array(valueRecord).default([]),
  dreams: z.array(dreamRecord).default([]), vision: z.array(visionRecord).default([]),
  resources: z.array(resourceRecord).default([]),
  milestones: record({ mk: identifier, t: identifier, done: z.boolean() }),
  settings: record({ theme: z.enum(['dark', 'light']), calm: z.boolean(), energy: z.enum(['low', 'mid', 'high']).optional() }),
  weekThemes: record({ id: monday, value: z.string() }),
  monthThemes: record({ id: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), value: z.string() }),
  drafts: record({ value: reviewAnswers.partial() }).refine(rows => rows.every(row =>
    monday.safeParse(row.id).success || /^(month|quarter|year):\d{4}-(0[1-9]|1[0-2])-01$/.test(row.id))),
}

export type TableName = keyof typeof tableSchemas
export type BackupRows = Record<TableName, { id: string }[]>
export const backupTables = Object.keys(tableSchemas) as TableName[]
export const backupApp = 'unfinished-life-os'
const envelope = z.strictObject({
  app: z.literal(backupApp),
  schemaVersion: z.literal(1),
  exportedAt: timestamp,
  rows: z.strictObject(tableSchemas),
})

const references = {
  tasks: { projectId: 'projects', habitId: 'habits' },
  projects: { roleId: 'roles' }, habits: { projectId: 'projects', roleId: 'roles' },
  dreams: { projectId: 'projects' }, resources: { projectId: 'projects' }, vision: { roleId: 'roles' },
  habitLogs: { habitId: 'habits' },
  habitWeeks: { habitId: 'habits' },
  sessions: { projectId: 'projects', taskId: 'tasks' },
  projectEvents: { projectId: 'projects' },
  goals: { parentId: 'goals', roleId: 'roles' },
} as const

export function parseNativeBackup(input: unknown) {
  const parsed = envelope.safeParse(input)
  if (!parsed.success) {
    const path = parsed.error.issues[0].path.join('.')
    throw Error('原生备份格式或版本错误' + (path ? '：' + path : ''))
  }

  const { rows } = parsed.data
  const ids = new Map(backupTables.map(name => [name, new Set(rows[name].map(row => row.id))]))
  for (const name of backupTables) {
    if (ids.get(name)?.size !== rows[name].length) throw Error('备份含重复 ID：' + name)
  }

  for (const [name, links] of Object.entries(references)) {
    for (const row of rows[name as keyof typeof references]) {
      for (const [field, target] of Object.entries(links)) {
        const value = (row as Record<string, unknown>)[field]
        if (typeof value === 'string' && !ids.get(target)?.has(value)) throw Error('备份关联无效：' + name + '.' + field)
      }
    }
  }
  const linkedTasks = new Set<string>()
  const logDays = new Set<string>()
  for (const log of rows.habitLogs) {
    const key = JSON.stringify([log.habitId, log.date])
    if (logDays.has(key)) throw Error('备份含重复习惯日期')
    logDays.add(key)
    for (const id of log.taskIds ?? []) {
      if (log.kind !== 'status' || !ids.get('tasks')?.has(id) || linkedTasks.has(id)) throw Error('备份习惯的任务来源无效')
      linkedTasks.add(id)
    }
  }

  const levels = ['year', 'quarter', 'month', 'week']
  const goalLevels = new Map(rows.goals.map(goal => [goal.id, levels.indexOf(goal.lv)]))
  for (const goal of rows.goals) {
    if (goal.parentId && goalLevels.get(goal.parentId)! >= levels.indexOf(goal.lv)) throw Error('备份目标层级无效')
  }
  for (const task of rows.tasks) {
    if (task.auto?.habitId && !ids.get('habits')?.has(task.auto.habitId)) throw Error('备份任务打卡关联无效')
  }
  return parsed.data
}
