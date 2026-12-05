import type { LifeDatabase } from './tasks'
import { migratePrototype, type ImportPlan } from './prototypeMigration'

export const maxImportBytes = 10 * 1024 * 1024

export async function previewFile(file: File) {
  if (file.size > maxImportBytes) throw Error('备份超过 10 MiB')
  return migratePrototype(JSON.parse(await file.text()))
}

type Tables = Record<keyof ImportPlan['rows'], { id: string }[]>
interface Recovery { id: 'previous'; rows: Tables }

async function replace(database: LifeDatabase, incoming?: Tables) {
  await database.transaction('rw', database.tables, async () => {
    const recovery = database.table<Recovery>('recovery')
    const rows = incoming ?? (await recovery.get('previous'))?.rows
    if (!rows) throw Error('没有可以恢复的副本')
    const previous = {} as Tables
    const names = Object.keys(rows) as (keyof Tables)[]
    for (const name of names) previous[name] = await database.table(name).toArray()
    await recovery.put({ id: 'previous', rows: previous })
    for (const name of names) {
      const table = database.table(name)
      await table.clear()
      await table.bulkAdd(rows[name])
    }
  })
}

export function importPreview(database: LifeDatabase, plan: ImportPlan) {
  return replace(database, plan.rows)
}
export function restorePrevious(database: LifeDatabase) {
  return replace(database)
}