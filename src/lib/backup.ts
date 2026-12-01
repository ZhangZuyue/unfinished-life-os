import { z } from 'zod'
import { assertGoal } from '../application/actions'
import { MAX_LIBRARY_ACTIONS } from '../domain/library'
import { inboxDestination } from '../domain/inbox'
import { stateSchema, type State } from '../domain/model'
import { addDays } from './calendar'

export const maxBackupBytes = 20 * 1024 * 1024
const envelope = z.object({ schemaVersion: z.literal(1), exportedAt: z.iso.datetime(), data: stateSchema })
export function serialize(state: State) {
  return JSON.stringify({ schemaVersion: 1, exportedAt: new Date().toISOString(), data: state }, null, 2)
}
export async function validateBackup(file: File) {
  if (file.size > maxBackupBytes) throw new Error('备份超过 20 MB 导入上限')
  let state: State
  try { state = envelope.parse(JSON.parse(await file.text())).data }
  catch { throw new Error('备份格式、字段或版本无效') }
  const fail = () => { throw new Error('备份包含重复记录、无效关联或不一致的状态') }
  const collections = [state.tasks, state.items, state.projects, state.habits, state.habitLogs, state.events, state.focus,
    state.timeLogs, state.roles, state.vision, state.goals, state.plans, state.reviews, state.entries, state.routines, state.dailyReflections, state.growthEvidence]
  const ids = collections.flat().map(row => row.id)
  const unique = (keys: string[]) => new Set(keys).size === keys.length
  if (!unique(ids) || !unique(state.items.map(i => i.taskId + '/' + i.localDate)) ||
      !unique(state.dailyReflections.map(entry => entry.localDate)) || !unique(state.energy.map(e => e.localDate)) || !unique(state.celebrations.map(c => c.localDate)) ||
      !unique(state.plans.map(p => p.period + '/' + p.startDate)) ||
      !unique(state.timeLogs.filter(l => l.focusSessionId).map(l => l.focusSessionId + '/' + l.startAt + '/' + l.endAt)) ||
      !unique(state.habitLogs.filter(l => state.habits.some(h => h.id === l.habitId && h.unit === 'check')).map(l => l.habitId + '/' + l.localDate))) fail()
  function link(value: string | undefined, rows: { id: string }[]) {
    if (value && !rows.some(row => row.id === value)) fail()
  }
  for (const t of state.tasks) {
    link(t.projectId, state.projects); link(t.habitId, state.habits); link(t.routineId, state.routines)
    if (Boolean(t.routineId) !== Boolean(t.routineDate)) fail()
    for (const g of [t.goalId, ...t.extraGoalIds]) link(g, state.goals)
    if (t.scheduledEnd && (!t.scheduledStart || t.scheduledEnd <= t.scheduledStart)) fail()
  }
  if (!unique(state.tasks.filter(t => t.routineId).map(t => t.routineId + '/' + t.routineDate))) fail()
  for (const r of state.routines) {
    link(r.projectId, state.projects); link(r.goalId, state.goals)
    if (!r.weekdays.length || (r.endDate && r.startDate > r.endDate)) fail()
  }
  for (const p of state.projects) { link(p.roleId, state.roles); link(p.goalId, state.goals); if (!unique(p.milestones.map(m => m.id))) fail() }
  for (const h of state.habits) {
    link(h.projectId, state.projects); link(h.roleId, state.roles)
    if ((h.endDate && h.endDate < h.startDate) || (h.frequency === 'weekdays' && !h.weekdays.length)) fail()
  }
  for (const g of state.goals) { link(g.roleId, state.roles); link(g.visionId, state.vision.filter(v => v.kind === 'vision')); assertGoal(state.goals, g) }
  for (const v of state.vision) { link(v.roleId, state.roles); link(v.projectId, state.projects) }
  for (const p of state.plans) {
    if (p.startDate > p.endDate) fail()
    for (const g of p.goalIds) link(g, state.goals)
  }
  for (const r of state.reviews) {
    if (r.startDate > r.endDate) fail()
    const { trends, dailyNotes, ...totals } = r.snapshot
    if (dailyNotes && (!unique(dailyNotes.map(note => note.localDate)) || dailyNotes.some(note =>
      note.localDate < r.startDate || note.localDate > (trends?.asOf ?? r.endDate)))) fail()
    if (!trends) continue
    const { asOf, buckets, completedTasks, timeLogCount } = trends
    if (asOf > r.endDate || buckets[0].start !== r.startDate || buckets.at(-1)?.end !== r.endDate ||
        totals.timed > completedTasks || completedTasks > totals.completed ||
        timeLogCount < buckets.filter(b => b.minutes !== null).length) fail()
    for (const [index, b] of buckets.entries()) {
      if (b.start > b.end || (index > 0 && addDays(buckets[index - 1].end, 1) !== b.start) ||
          b.minimum > b.completed || b.extra > b.completed || b.restarted > b.projectChanges ||
          (b.start > asOf && (b.completed || b.minutes !== null || b.projectChanges || b.milestones))) fail()
    }
    for (const key of ['completed', 'minimum', 'projectChanges', 'restarted', 'milestones'] as const) {
      if (buckets.reduce((sum, b) => sum + b[key], 0) !== totals[key]) fail()
    }
    if (Math.abs(buckets.reduce((sum, b) => sum + (b.minutes ?? 0), 0) - totals.minutes) > .0001) fail()
  }
  for (const e of state.entries) {
    link(e.roleId, state.roles)
    link(e.convertedEntityId, [...state.tasks, ...state.projects, ...state.vision, ...state.entries])
    if (e.inboxConversion && (e.kind !== 'inbox' || !e.archivedAt ||
      inboxDestination(state, e.convertedEntityId)?.kind !== e.inboxConversion.kind)) fail()
    for (const t of e.taskIds) link(t, state.tasks)
    if (e.kind === 'library' && e.taskIds.length > MAX_LIBRARY_ACTIONS) fail()
  }
  const skillIds = new Set(state.entries.filter(entry => entry.kind === 'growth').map(skill => skill.id))
  for (const item of state.growthEvidence) {
    if (!skillIds.has(item.skillId)) fail()
    link(item.taskId, state.tasks)
  }
  for (const i of state.items) {
    link(i.taskId, state.tasks); link(i.eventId, state.events)
    if (i.status === 'completed' && (!i.completedAt || !i.variant || !state.events.some(e => e.id === i.eventId && e.entityId === i.taskId && e.type === 'task-completed' && e.payload.itemId === i.id))) fail()
  }
  for (const h of state.habitLogs) {
    link(h.habitId, state.habits)
    for (const id of h.sourceEventIds) link(id, state.events)
    if ((h.status === 'rest' && (h.value !== 0 || h.sourceEventIds.length)) || (h.status === 'done' && h.value <= 0)) fail()
  }
  if (state.focus.filter(f => f.status === 'running' || f.status === 'paused').length > 1) fail()
  for (const f of state.focus) {
    link(f.taskId, state.tasks); link(f.projectId, state.projects)
    const active = f.status === 'running'
    if (active ? f.runningSince === undefined || f.deadlineAt === undefined || f.deadlineAt <= f.runningSince
      : f.runningSince !== undefined || f.deadlineAt !== undefined) fail()
    if (f.segments.some((seg, index) => index > 0 && seg.start < f.segments[index - 1].end)) fail()
  }
  for (const l of state.timeLogs) {
    link(l.taskId, state.tasks); link(l.projectId, state.projects); link(l.focusSessionId, state.focus)
    if (l.skillId && !skillIds.has(l.skillId)) fail()
    if (Date.parse(l.startAt) >= Date.parse(l.endAt) || Math.abs(l.actualMinutes - (Date.parse(l.endAt) - Date.parse(l.startAt)) / 60000) > .0001) fail()
  }
  for (const e of state.events) {
    link(e.entityId, { task: state.tasks, project: state.projects, habit: state.habits, focus: state.focus }[e.entity])
    if (typeof e.payload.eventId === 'string') link(e.payload.eventId, state.events)
    if (typeof e.payload.itemId === 'string') link(e.payload.itemId, state.items)
  }
  return state
}
export function download(name: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const anchor = document.createElement('a')
  anchor.href = url; anchor.download = name; anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function markdown(state: State) {
  const title = (text: string) => text.replace(/[\r\n]+/g, ' ').replace(/[#*_<>]/g, '\\$&')
  const block = (heading: string, rows: { title: string; body: string }[]) =>
    ['## ' + heading, ...rows.map(row => '### ' + title(row.title) + '\n\n' + row.body)].join('\n\n')
  return [
    '# Unfinished Life OS',
    block('项目', state.projects.map(p => ({ title: p.title, body: [p.nextAction, p.outcomes, p.notes].filter(Boolean).join('\n\n') }))),
    block('目标', state.goals.map(g => ({ title: g.title, body: g.startDate + ' — ' + g.endDate + '\n\n' + g.notes }))),
    block('复盘', state.reviews.map(r => ({ title: r.startDate + ' — ' + r.endDate, body: Object.entries(r.answers).map(([q, a]) => '**' + title(q) + '**\n\n' + a).join('\n\n') }))),
    block('阅读记录', state.entries.filter(e => e.kind === 'library').map(e => ({ title: e.title, body: [e.author, e.url, e.description].filter(Boolean).join('\n\n') }))),
  ].join('\n\n') + '\n'
}
