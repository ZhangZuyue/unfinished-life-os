import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { changeProject, projectProgress, saveProject, type Project } from '../src/projects'
import { addTask, LifeDatabase, setCompleted, type Task } from '../src/tasks'
import { todayActions } from '../src/todayData'
import { canCheckHabit, type Habit } from '../src/habitLogs'

const project: Project = { id: 'p', n: '项目', st: 'active' }
const task: Task = { id: 't', title: '行动', projectId: 'p', date: null, habitId: null, completedAt: null, done: true }
const draft = { name: '写作', role: '', next: '写提纲', start: '', end: '', initialStatus: 'active' as const,
  mode: 'check' as const, count: 0, target: 1, unit: '', percentage: 0, items: ['提纲', '初稿'] }
const now = new Date('2026-12-02T01:00:00Z')

test('five progress modes use original denominators and preserve legacy stored percentages', () => {
  expect(projectProgress(project, [])).toEqual({ fraction: null, text: '进度方式未设定' })
  expect(projectProgress({ ...project, pv: .375 }, [])).toEqual({ fraction: .375, text: '手动 38%' })
  expect(projectProgress({ ...project, pmode: 'count', pcur: 5, ptar: 4, punit: '页' }, []))
    .toEqual({ fraction: 1, text: '累计 5 / 4 页' })
  const items = [{ t: '一', done: true }, { t: '二', done: false }]
  expect(projectProgress({ ...project, pmode: 'check', items }, []).fraction).toBe(.5)
  const taskProject = { ...project, pmode: 'tasks' as const }
  expect(projectProgress(taskProject, [])).toEqual({ fraction: null, text: '还没有关联任务' })
  expect(projectProgress(taskProject, [task, { ...task, id: '2', done: false, date: '2026-11-20' },
    { ...task, id: '3', projectId: 'other' }])).toEqual({ fraction: .5, text: '任务 1 / 2' })
})

test('state changes retain task and habit links, milestones and exact status events across reopen', async () => {
  const db = new LifeDatabase(crypto.randomUUID())
  try {
    const id = await saveProject(db, draft)
    const taskId = await addTask(db, '行动', now, null, id)
    const habit: Habit = { id: 'h', n: '练习', type: 'week', projectId: id }
    await db.table('habits').add(habit)
    await setCompleted(db, taskId, true, undefined, now)
    await changeProject(db, id, 'active', { kind: 'milestone', title: '提纲', index: 0, done: true }, now)
    await saveProject(db, { ...draft, name: '写作计划', items: ['初稿', '提纲'] }, id)
    const sleep = { kind: 'sleep', reason: '等待资源', reviewDate: '2026-12-05' } as const
    expect(await Promise.all([changeProject(db, id, 'active', sleep, now), changeProject(db, id, 'active', sleep, now)]))
      .toEqual([true, false])
    db.close()
    await db.open()
    const projects = db.table<Project>('projects')
    const sleeping = (await projects.get(id))!
    const tasks = await db.tasks.toArray()
    expect(sleeping).toMatchObject({ st: 'dormant', why: '等待资源', back: '2026-12-05' })
    expect(todayActions(tasks, [sleeping], 'mid').tasks).toEqual([])
    expect(canCheckHabit(habit, [sleeping])).toBe(false)
    expect(projectProgress(sleeping, tasks).fraction).toBe(.5)
    await changeProject(db, id, 'dormant', { kind: 'activate', next: '续写' }, now)
    const active = (await projects.get(id))!
    expect(active).toMatchObject({ st: 'active', nx: '续写' })
    expect(todayActions(tasks, [active], 'mid').tasks[0]).toMatchObject({ id: taskId, done: true })
    expect(canCheckHabit(habit, [active])).toBe(true)
    expect(await db.table('projectEvents').count()).toBe(2)
    await expect(saveProject(db, { ...draft, start: '2026-12-07', end: '2026-12-05' }, id)).rejects.toThrow()
    expect((await projects.get(id))?.n).toBe('写作计划')
  } finally { await db.delete() }
})
