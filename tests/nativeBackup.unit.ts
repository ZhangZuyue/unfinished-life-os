import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { addTask, LifeDatabase, setCompleted } from '../src/tasks'
import { exportBackup, importPreview, previewFile } from '../src/importStorage'
import { backupTables } from '../src/nativeBackup'
import fixture from './fixtures/prototype-v1.json'
import { migratePrototype } from '../src/prototypeMigration'

test('native JSON restores every business table without remapping IDs or snapshots', async () => {
  const source = new LifeDatabase(crypto.randomUUID())
  const target = new LifeDatabase(crypto.randomUUID())
  try {
    await importPreview(source, migratePrototype(fixture))
    const id = await addTask(source, '本地新任务')
    await setCompleted(source, id, true)
    const { blob, filename } = await exportBackup(source, new Date('2026-12-05T00:00:00Z'))
    expect(filename).toBe('unfinished-2026-12-05T00-00-00.000Z.json')
    const plan = await previewFile(new File([blob], filename))
    expect(plan.format).toBe('native')
    expect(plan.exportedAt).toBe('2026-12-05T00:00:00.000Z')
    await importPreview(target, plan)
    for (const table of backupTables) {
      expect(await target.table(table).toArray()).toEqual(await source.table(table).toArray())
    }
    expect(await target.tasks.get(id)).toEqual(await source.tasks.get(id))
    expect((await target.table('reviews').toArray())[0].stats).toEqual(fixture.reviews[0].stats)
    expect((await target.table('recovery').get('previous')).rows.tasks).toEqual([])
  } finally {
    await Promise.all([source.delete(), target.delete()])
  }
})

test('damaged, unsupported and oversized files leave existing data intact', async () => {
  const db = new LifeDatabase(crypto.randomUUID())
  try {
    await importPreview(db, migratePrototype(fixture))
    const backup = await exportBackup(db)
    const valid = JSON.parse(await backup.blob.text())
    const bad = [
      '{',
      JSON.stringify({ ...valid, schemaVersion: 99 }),
      JSON.stringify({ ...valid, rows: { ...valid.rows, reviews: undefined } }),
      JSON.stringify({ ...valid, rows: { ...valid.rows, tasks: [valid.rows.tasks[0], valid.rows.tasks[0]] } }),
      JSON.stringify({ ...valid, rows: { ...valid.rows, projects: [] } }),
      JSON.stringify({ ...valid, rows: { ...valid.rows, tasks: [{ ...valid.rows.tasks[0], title: 123 }] } }),
      ' '.repeat(10 * 1024 * 1024 + 1),
    ]
    const read = () => Promise.all(db.tables.map(table => table.toArray()))
    const before = await read()
    for (const content of bad) {
      await expect(previewFile(new File([content], backup.filename))).rejects.toThrow()
    }
    expect(await read()).toEqual(before)
  } finally {
    await db.delete()
  }
})
