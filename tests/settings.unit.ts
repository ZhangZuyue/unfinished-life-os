import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import fixture from './fixtures/prototype-v1.json'
import { clearLocalData, importPreview, restorePrevious } from '../src/importStorage'
import { backupTables } from '../src/nativeBackup'
import { migratePrototype } from '../src/prototypeMigration'
import { changeTimer, timerTable } from '../src/focusTimer'
import { LifeDatabase } from '../src/tasks'

test('clear resets all records and the running timer, preserving the last good recovery on repeated clear', async () => {
  const database = new LifeDatabase(crypto.randomUUID())
  try {
    await importPreview(database, migratePrototype(fixture))
    await database.table('settings').put({ id: 'preferences', theme: 'light', calm: true, focusMin: 45, breakMin: 10 })
    await changeTimer(database, { type: 'start', focusMin: 45, breakMin: 10, taskId: 'task:1' })
    const read = () => Promise.all(backupTables.map(name => database.table(name).toArray()))
    const baseline = await read()
    expect(await Promise.all([clearLocalData(database), clearLocalData(database)])).toEqual([true, false])
    database.close()
    await database.open()
    expect((await read()).every(rows => rows.length === 0)).toBe(true)
    expect(await timerTable(database).count()).toBe(0)
    await restorePrevious(database)
    expect(await read()).toEqual(baseline)
    expect(await timerTable(database).count()).toBe(0)
  } finally { await database.delete() }
})

test('a failed clear preserves the database, timer and prior recovery', async () => {
  const database = new LifeDatabase(crypto.randomUUID())
  try {
    await importPreview(database, migratePrototype(fixture))
    await changeTimer(database, { type: 'start', focusMin: 25, breakMin: 5, taskId: null })
    const read = () => Promise.all(database.tables.map(table => table.toArray()))
    const before = await read()
    database.table('habits').hook('deleting', () => { throw Error('写入失败') })
    await expect(clearLocalData(database)).rejects.toThrow('写入失败')
    expect(await read()).toEqual(before)
  } finally { await database.delete() }
})
