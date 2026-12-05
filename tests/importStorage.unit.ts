import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { expect, test } from 'vitest'
import fixture from './fixtures/prototype-v1.json'
import { migratePrototype } from '../src/prototypeMigration'
import { addTask, LifeDatabase, isCompleted } from '../src/tasks'
import { importPreview, restorePrevious } from '../src/importStorage'

test('v1 engineering database upgrades and survives import, failure and recovery', async () => {
  const name = crypto.randomUUID()
  const legacy = new Dexie(name)
  legacy.version(1).stores({ tasks: 'id, date, projectId, habitId' })
  const oldTask = { id: 'original', title: '原任务', date: '2026-12-02', completedAt: null, projectId: null, habitId: null }
  await legacy.table('tasks').add(oldTask)
  legacy.close()
  const db = new LifeDatabase(name)
  expect(await db.tasks.toArray()).toEqual([oldTask])
  const plan = migratePrototype(fixture)
  await importPreview(db, plan)
  expect(isCompleted((await db.tasks.get('task:15'))!)).toBe(true)
  expect((await db.tasks.get('task:15'))?.completedAt).toBeNull()
  await addTask(db, '导入后增加的行动')
  const snapshot = async () => Promise.all(db.tables.map(t => t.toArray()))
  const before = await snapshot()
  const broken = structuredClone(plan)
  broken.rows.drafts.push({ id: 'bad', value: {} }, { id: 'bad', value: {} })
  await expect(importPreview(db, broken)).rejects.toThrow()
  expect(await snapshot()).toEqual(before)
  await restorePrevious(db)
  expect(await db.tasks.toArray()).toEqual([oldTask])
  expect(await db.table('reviews').count()).toBe(0)
  await restorePrevious(db)
  expect(await db.tasks.count()).toBe(plan.rows.tasks.length + 1)
  expect((await db.table('reviews').toArray())[0].stats).toEqual(fixture.reviews[0].stats)
  await db.delete()
})