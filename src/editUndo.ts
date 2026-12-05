import type { LifeDatabase } from './tasks'

export type EditTarget = { table: string; id: string }
export type EditReceipt = { restore: () => Promise<void>; changes?: Change[] }
type Row = Record<string, unknown> & { id: string }
type Change = EditTarget & { before?: Row; after?: Row; fields: string[] }

const references = { projectId: 'projects', habitId: 'habits', roleId: 'roles', parentId: 'goals' } as const
const equal = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

export async function saveWithUndo(
  database: LifeDatabase, tables: string[], targets: EditTarget[] | (() => Promise<EditTarget[]>),
  save: () => Promise<unknown>, previous?: EditReceipt,
): Promise<EditReceipt | undefined> {
  let changes = await database.transaction('rw', tables, async () => {
    const rows = typeof targets === 'function' ? await targets() : targets
    const before = await Promise.all(rows.map(({ table, id }) => database.table<Row>(table).get(id)))
    await save()
    const after = await Promise.all(rows.map(({ table, id }) => database.table<Row>(table).get(id)))
    return rows.flatMap((target, i) => {
      const fields = [...new Set([...Object.keys(before[i] ?? {}), ...Object.keys(after[i] ?? {})])]
        .filter(key => !equal(before[i]?.[key], after[i]?.[key]))
      return fields.length ? [{ ...target, before: before[i], after: after[i], fields }] : []
    })
  })
  if (!changes.length) return

  if (changes.length === 1 && previous?.changes?.length === 1) {
    const [old] = previous.changes
    const [next] = changes
    if (old.table === next.table && old.id === next.id && equal(old.after, next.before)) {
      const fields = [...new Set([...old.fields, ...next.fields])].filter(key => !equal(old.before?.[key], next.after?.[key]))
      changes = fields.length ? [{ ...next, before: old.before, fields }] : []
    }
  }
  return { changes, restore: () => database.transaction('rw', [...new Set([...tables, ...Object.values(references)])], async () => {
    const writes = await Promise.all(changes.map(async (change: Change) => {
      const current = await database.table<Row>(change.table).get(change.id)
      if (Boolean(current) !== Boolean(change.after) || change.fields.some(key => !equal(current?.[key], change.after?.[key]))) {
        throw Error('记录已有后续修改，无法撤销这次保存。')
      }
      if (!change.before && (!current || !Object.keys(current).every(key => equal(current[key], change.after?.[key])))) {
        throw Error('记录已有后续修改，无法撤销这次保存。')
      }
      if (!change.before) return { change, row: undefined }
      const row = { ...(current ?? change.before) }
      for (const key of change.fields) {
        if (Object.hasOwn(change.before, key)) row[key] = change.before[key]
        else delete row[key]
      }
      return { change, row }
    }))

    for (const { change, row } of writes) {
      if (!row) continue
      for (const [field, table] of Object.entries(references)) {
        const id = row[field]
        if (!change.fields.includes(field) || typeof id !== 'string') continue
        const pending = writes.find(item => item.change.table === table && item.change.id === id)
        const linked = pending ? pending.row : await database.table<Row>(table).get(id)
        if (!linked) throw Error('原关联记录已删除，无法撤销这次保存。')
        if (field === 'roleId') row[change.table === 'projects' ? 'r' : 'role'] = linked.n
      }
      if (change.fields.includes('n') && (change.table === 'projects' || change.table === 'roles')) {
        if (await database.table<Row>(change.table).filter(item => item.id !== row.id && item.n === row.n).first()) {
          throw Error('原名称已被使用，无法撤销这次保存。')
        }
      }
      if (change.table === 'vision' && change.fields.some(field => field === 'yr' || field === 'roleId' || field === 'role')) {
        if (await database.table<Row>('vision').filter(item => item.id !== row.id && item.yr === row.yr &&
            item.roleId === row.roleId && (row.roleId != null || item.role === row.role)).first()) {
          throw Error('原愿景单元格已有记录，无法撤销这次保存。')
        }
      }
      if (change.table === 'goals' && change.fields.some(field => field === 'lv' || field === 'parentId')) {
        const levels = ['year', 'quarter', 'month', 'week']
        const rank = levels.indexOf(String(row.lv))
        const goals = database.table<Row>('goals')
        const parent = typeof row.parentId === 'string' ? await goals.get(row.parentId) : undefined
        const children = await goals.where('parentId').equals(row.id).toArray()
        if ((parent && levels.indexOf(String(parent.lv)) >= rank) || children.some(child => levels.indexOf(String(child.lv)) <= rank)) {
          throw Error('目标层级已有后续变化，无法撤销这次保存。')
        }
      }
    }
    for (const { change, row } of writes) {
      const table = database.table<Row>(change.table)
      if (row) await table.put(row)
      else await table.delete(change.id)
    }
    for (const { change, row } of writes) {
      if (change.table !== 'roles' || !change.fields.includes('n') || !row) continue
      for (const name of roleEditTables.slice(1)) {
        const field = name === 'projects' ? 'r' : 'role'
        await database.table<Row>(name).filter(item => item.roleId === row.id).modify({ [field]: row.n })
      }
    }
  }) }
}

export const roleEditTables = ['roles', 'projects', 'habits', 'goals', 'vision']

export async function roleEditTargets(database: LifeDatabase, id: string) {
  const role = await database.table<Row>('roles').get(id)
  const related = await Promise.all(roleEditTables.slice(1).map(async table => {
    const field = table === 'projects' ? 'r' : 'role'
    const keys = await database.table<Row>(table).filter(row =>
      row.roleId === id || Boolean(role && !row.roleId && row[field] === role.n)).toArray()
    return keys.map(row => ({ table, id: row.id }))
  }))
  return [{ table: 'roles', id }, ...related.flat()]
}
