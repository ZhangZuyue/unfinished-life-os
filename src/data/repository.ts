import Dexie, { type EntityTable } from 'dexie'
import { emptyState, stateSchema, type State } from '../domain/model'

const KEY = 'local' as const
const db = new Dexie('UnfinishedLifeOS') as Dexie & {
  documents: EntityTable<{ key: typeof KEY; state: State }, 'key'>
}
db.version(1).stores({ documents: 'key' })
db.version(2).stores({ documents: 'key' }).upgrade(tx => tx.table('documents').toCollection().modify(row => {
  row.state.routines ??= []
}))

db.version(3).stores({ documents: 'key' }).upgrade(tx => tx.table('documents').toCollection().modify(row => {
  row.state.dailyReflections ??= []
}))

db.version(4).stores({ documents: 'key' }).upgrade(tx => tx.table('documents').toCollection().modify(row => {
  row.state.growthEvidence ??= []
}))

export async function readState() {
  return (await db.documents.get(KEY))?.state ?? emptyState()
}
export function transact<T>(change: (state: State) => T) {
  return db.transaction('rw', db.documents, async () => {
    const state = await readState()
    const result = change(state)
    await db.documents.put({ key: KEY, state: stateSchema.parse(state) })
    return result
  })
}
export function replaceState(state: State, beforeReplace: (old: State) => void) {
  return db.transaction('rw', db.documents, async () => {
    const validated = stateSchema.parse(state)
    beforeReplace(await readState())
    await db.documents.put({ key: KEY, state: validated })
  })
}
