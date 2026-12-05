import type { LifeDatabase } from './tasks'
import { migratePrototype } from './prototypeMigration'
import { backupApp, backupTables, parseNativeBackup, type BackupRows } from './nativeBackup'

export const maxImportBytes = 10 * 1024 * 1024

export interface BackupPreview {
  rows: BackupRows
  warnings: string[]
  format: 'prototype' | 'native'
  exportedAt?: string
}

export async function previewFile(file: Blob): Promise<BackupPreview> {
  if (file.size > maxImportBytes) throw Error('备份超过 10 MiB')
  const input = JSON.parse(await file.text())
  if (input?.app === backupApp) {
    const { rows, exportedAt } = parseNativeBackup(input)
    return { rows, exportedAt, format: 'native', warnings: [] }
  }
  return { ...migratePrototype(input), format: 'prototype' }
}

async function readRows(database: LifeDatabase): Promise<BackupRows> {
  const entries = await Promise.all(backupTables.map(async name => [name, await database.table(name).toArray()] as const))
  return Object.fromEntries(entries) as BackupRows
}

export async function exportBackup(database: LifeDatabase, now = new Date()) {
  if (database.isDemo) throw Error('示例数据无法导出')
  const rows = await database.transaction('r', backupTables, () => readRows(database))
  const exportedAt = now.toISOString()
  const content = parseNativeBackup({ app: backupApp, schemaVersion: 1, exportedAt, rows })
  const blob = new Blob([JSON.stringify(content) + '\n'], { type: 'application/json' })
  if (blob.size > maxImportBytes) throw Error('备份超过 10 MiB')
  return { blob, filename: 'unfinished-' + exportedAt.replaceAll(':', '-') + '.json' }
}

interface Recovery { id: 'previous'; rows: BackupRows }

export async function preserveRecovery(database: LifeDatabase) {
  const rows = await readRows(database)
  await database.table<Recovery>('recovery').put({ id: 'previous', rows })
}

function replace(database: LifeDatabase, incoming?: BackupRows | null) {
  return database.transaction('rw', database.tables, async () => {
    const recovery = database.table<Recovery>('recovery')
    const timer = database.table('focusTimer')
    const clearing = incoming === null
    const rows = incoming === undefined ? (await recovery.get('previous'))?.rows : incoming
    if (rows === undefined) throw Error('没有可以恢复的副本')
    const previous = await readRows(database)
    const hasRecords = backupTables.some(name => previous[name].length > 0)
    if (clearing && !hasRecords && !await timer.count()) return false
    if (!clearing || hasRecords) await recovery.put({ id: 'previous', rows: previous })
    await timer.clear()
    for (const name of backupTables) {
      const table = database.table(name)
      await table.clear()
      if (rows?.[name]?.length) await table.bulkAdd(rows[name])
    }
    return true
  })
}

export function clearLocalData(database: LifeDatabase) {
  return replace(database, null)
}

export function importPreview(database: LifeDatabase, plan: Pick<BackupPreview, 'rows'>) {
  return replace(database, plan.rows)
}

export function restorePrevious(database: LifeDatabase) {
  return replace(database)
}
