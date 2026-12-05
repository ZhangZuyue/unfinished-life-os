import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import sample from '../src/prototypeSample.json'
import legacy from './fixtures/prototype-v1.json'
import { exportBackup, importPreview, previewFile } from '../src/importStorage'
import { migratePrototype } from '../src/prototypeMigration'
import { LifeDatabase } from '../src/tasks'

test('latest and older prototype snapshots round trip through the native backup format', async () => {
  const source = new LifeDatabase('vision-migration')
  const target = new LifeDatabase('vision-restore')
  try {
    const plan = migratePrototype(sample)
    expect(plan.rows.roles).toHaveLength(4)
    expect(plan.rows.dreams.find(dream => dream.id === 'dream:909')?.projectId).toBeTruthy()
    expect(plan.rows.vision.find(item => item.id === 'vision:912')?.roleId).toBe('role:901')
    await importPreview(source, plan)
    const { blob } = await exportBackup(source)
    const native = await previewFile(blob)
    await importPreview(target, native)
    for (const name of ['roles', 'values', 'dreams', 'vision', 'resources', 'reviews']) {
      expect(await target.table(name).toArray()).toEqual(await source.table(name).toArray())
    }
    expect(migratePrototype(legacy).rows.roles).toEqual([])
    await expect(previewFile(new Blob([JSON.stringify({ ...sample, vision: [{ id: 1, yr: 4 }] })])))
      .rejects.toThrow('vision')
    expect(await target.table('roles').count()).toBe(4)
  } finally {
    await source.delete()
    await target.delete()
  }
})
