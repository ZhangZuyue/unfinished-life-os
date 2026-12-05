import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { LifeDatabase } from '../src/tasks'
import { roleEditTables, roleEditTargets, saveWithUndo } from '../src/editUndo'
import { saveRole } from '../src/visionData'

test('undo preserves untouched concurrent fields and rolls back all contested role edits', async () => {
  const database = new LifeDatabase('safe-edit-undo')
  try {
    const projects = database.table('projects')
    const roles = database.table('roles')
    const role = { id: 'r', n: 'Before', d: '', c: '#A78BFA', on: true, order: 0 }
    await roles.add(role)
    await projects.add({ id: 'p', n: 'Workspace', roleId: 'r', r: 'Before', st: 'active', last: 'old value' })
    const rename = () => saveWithUndo(database, roleEditTables, () => roleEditTargets(database, 'r'),
      () => saveRole(database, { ...role, n: 'After' }, 'r'))
    const receipt = await rename()
    await projects.update('p', { last: undefined, lastActivityAt: '2026-12-05T10:00:00Z' })
    await projects.add({ id: 'later', n: 'Later', roleId: 'r', r: 'After', st: 'active' })
    await receipt!.restore()
    const restored = await projects.get('p')
    expect(restored).toMatchObject({ r: 'Before', lastActivityAt: '2026-12-05T10:00:00Z' })
    expect(restored).not.toHaveProperty('last')
    expect(await projects.get('later')).toMatchObject({ r: 'Before', roleId: 'r' })

    const contested = await rename()
    await projects.update('p', { r: 'Changed again', roleId: null })
    await expect(contested!.restore()).rejects.toThrow('后续修改')
    expect(await roles.get('r')).toMatchObject({ n: 'After' })
    expect(await projects.get('later')).toMatchObject({ r: 'After' })
  } finally { await database.delete() }
})
