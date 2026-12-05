import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { addTask, dayKey, LifeDatabase, progress, setCompleted } from '../src/tasks'

test('Tokyo midnight moves the task into the new year', () => {
  expect(dayKey(new Date('2026-12-31T15:00:00Z'))).toBe('2027-01-01')
})

test('empty, completed, repeated completion and undo persist across reopening', async () => {
  const name = crypto.randomUUID()
  const first = new LifeDatabase(name)
  expect(progress(await first.tasks.toArray())).toBeNull()
  await expect(addTask(first, '   ')).rejects.toThrow()
  const id = await addTask(first, '  练习  ')
  await setCompleted(first, id, true)
  const before = await first.tasks.get(id)
  await setCompleted(first, id, true)
  first.close()
  const second = new LifeDatabase(name)
  expect(await second.tasks.get(id)).toEqual(before)
  expect(before?.title).toBe('练习')
  expect(progress(await second.tasks.toArray())).toBe(100)
  await setCompleted(second, id, false)
  expect(progress(await second.tasks.toArray())).toBe(0)
  await second.delete()
})
