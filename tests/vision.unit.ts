import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { LifeDatabase } from '../src/tasks'
import { activateResourceProject, convertDream, deleteVisionEntry, findRole, moveRole, readVision, saveRole, saveVisionEntry } from '../src/visionData'

test('role order, stable relations and safe deletion undo', async () => {
  const db = new LifeDatabase('role-logic')
  try {
    await db.table('projects').add({ id: 'p', n: '项目', r: '旧角色', st: 'draft' })
    await db.table('habits').add({ id: 'h', role: '旧角色' })
    await db.table('goals').add({ id: 'g', role: '旧角色' })
    await saveRole(db, { n: '旧角色', on: true, c: '#A78BFA', d: '' })
    const id = (await findRole(db, '旧角色'))!
    await saveRole(db, { n: '新角色', on: false, c: '#A78BFA', d: '' }, id)
    await saveRole(db, { n: '另一角色', on: true, c: '#A78BFA', d: '' })
    await moveRole(db, id, 1)
    expect((await readVision(db)).roles.map(role => role.n)).toEqual(['另一角色', '新角色'])
    for (const [name, key, field] of [['projects', 'p', 'r'], ['habits', 'h', 'role'], ['goals', 'g', 'role']]) {
      expect(await db.table(name).get(key)).toMatchObject({ [field]: '新角色', roleId: id })
    }
    const restore = await deleteVisionEntry(db, 'roles', id)
    expect(await db.table('projects').get('p')).toMatchObject({ r: '新角色', roleId: null })
    await restore()
    expect(await db.table('projects').get('p')).toMatchObject({ r: '新角色', roleId: id })
  } finally { await db.delete() }
})

test('resource activation and undo record the correct event and prevent double actions', async () => {
  const db = new LifeDatabase('resource-logic')
  try {
    await db.table('projects').add({ id: 'p', n: '项目', st: 'blocked' })
    await saveVisionEntry(db, 'resources', { n: '工作台', type: 'equipment', av: 'ok', projectId: 'p' })
    const resource = (await readVision(db)).resources[0]
    const undo = await activateResourceProject(db, resource.id)
    await expect(activateResourceProject(db, resource.id)).rejects.toThrow()
    expect(await db.table('projectEvents').count()).toBe(1)
    await undo()
    expect(await db.table('projectEvents').count()).toBe(0)
    expect(await db.table('projects').get('p')).toMatchObject({ st: 'blocked' })
    await saveVisionEntry(db, 'dreams', { t: '展览', k: 'do', st: 'idea', projectId: null })
    const dream = (await readVision(db)).dreams[0]
    const revert = await convertDream(db, dream.id)
    const converted = await db.table('dreams').get(dream.id)
    await db.table('projects').update(converted.projectId, { n: '修改后' })
    await expect(revert()).rejects.toThrow('后续修改')
    expect(await db.table('projects').get(converted.projectId)).toMatchObject({ n: '修改后' })
  } finally { await db.delete() }
})
