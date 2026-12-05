import { dayKey, type LifeDatabase } from './tasks'
import type { Project } from './projects'
import { dreamRecord, resourceRecord, roleRecord, valueRecord, visionRecord, type Dream, type LifeRole, type Resource, type Vision } from './visionSchema'

const linkedTables = ['projects', 'habits', 'goals', 'vision'] as const
type Linked = { id: string; roleId?: string | null; role?: string; r?: string }

export async function findRole(database: LifeDatabase, name?: string) {
  if (!name?.trim()) return null
  return (await database.table<LifeRole>('roles').filter(role => role.n === name.trim()).first())?.id ?? null
}

export function readVision(database: LifeDatabase) {
  return database.transaction('r', ['roles', 'values', 'dreams', 'vision', 'resources', ...linkedTables.slice(0, 3)], async () => {
    const [roles, values, dreams, vision, resources, projects, habits, goals] = await Promise.all([
      database.table<LifeRole>('roles').toArray(), database.table<import('./visionSchema').LifeValue>('values').toArray(),
      database.table<Dream>('dreams').toArray(), database.table<Vision>('vision').toArray(),
      database.table<Resource>('resources').toArray(), database.table<Project>('projects').toArray(),
      database.table<Linked>('habits').toArray(), database.table<Linked>('goals').toArray(),
    ])
    roles.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    return { roles, values, dreams, vision, resources, projects, habits, goals }
  })
}

export function saveRole(database: LifeDatabase, input: Omit<LifeRole, 'id' | 'order'>, id?: string) {
  return database.transaction('rw', ['roles', ...linkedTables], async () => {
    const roles = database.table<LifeRole>('roles')
    const list = await roles.toArray()
    const current = list.find(item => item.id === id)
    const n = input.n.trim()
    if (id && !current) throw Error('角色已不存在')
    if (list.some(item => item.id !== id && item.n === n)) throw Error('已经有同名角色')
    const role = roleRecord.parse({ ...input, id: id ?? crypto.randomUUID(), n,
      order: current?.order ?? Math.max(-1, ...list.map(item => item.order)) + 1 })
    await roles.put(role)
    for (const name of linkedTables) {
      const field = name === 'projects' ? 'r' : 'role'
      await database.table<Linked>(name)
        .filter(item => item.roleId === role.id || (!item.roleId && item[field] === (current?.n ?? role.n)))
        .modify(item => { item.roleId = role.id; item[field] = role.n })
    }
  })
}

export function moveRole(database: LifeDatabase, id: string, step: -1 | 1) {
  const roles = database.table<LifeRole>('roles')
  return database.transaction('rw', roles, async () => {
    const list = (await roles.toArray()).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    const from = list.findIndex(item => item.id === id)
    const to = from + step
    if (from < 0 || !list[to]) return
    ;[list[from], list[to]] = [list[to], list[from]]
    await roles.bulkPut(list.map((item, order) => ({ ...item, order })))
  })
}

export type VisionTable = 'roles' | 'values' | 'dreams' | 'vision' | 'resources'
const validators = { roles: roleRecord, values: valueRecord, dreams: dreamRecord, vision: visionRecord, resources: resourceRecord }

export function saveVisionEntry(database: LifeDatabase, name: Exclude<VisionTable, 'roles'>, input: Record<string, unknown>, id?: string) {
  const table = database.table(name)
  return database.transaction('rw', [table, 'roles', 'projects'], async () => {
    const previous = id ? await table.get(id) : undefined
    if (id && !previous) throw Error('记录已不存在')
    const row = validators[name].parse({ ...previous, ...input, id: id ?? crypto.randomUUID() })
    if ('projectId' in row && row.projectId && !await database.table('projects').get(row.projectId)) throw Error('项目已不存在')
    if ('roleId' in row) {
      if (row.roleId) {
        const role = await database.table<LifeRole>('roles').get(row.roleId)
        if (!role) throw Error('角色已不存在')
        row.role = role.n
      }
      if (await database.table<Vision>('vision').filter(item =>
        item.id !== id && item.roleId === row.roleId && (item.roleId !== null || item.role === row.role) && item.yr === row.yr).first()) {
        throw Error('该角色在这一年限已有愿景')
      }
    }
    await table.put(row)
  })
}

export function deleteVisionEntry(database: LifeDatabase, name: VisionTable, id: string) {
  return database.transaction('rw', [...new Set([name, ...linkedTables])], async () => {
    const table = database.table(name)
    const row = await table.get(id)
    if (!row) throw Error('记录已不存在')
    await table.delete(id)
    const detached: { name: (typeof linkedTables)[number]; ids: string[] }[] = []
    if (name === 'roles') {
      for (const linked of linkedTables) {
        const ids: string[] = []
        await database.table<Linked>(linked).filter(item => item.roleId === id).modify(item => {
          ids.push(item.id)
          item.roleId = null
        })
        detached.push({ name: linked, ids })
      }
    }
    return () => database.transaction('rw', [...new Set([name, ...linkedTables])], async () => {
      if (name === 'roles' && await table.filter((role: LifeRole) => role.n === row.n).first()) throw Error('该角色名称已被使用')
      await table.add(row)
      for (const link of detached) {
        const field = link.name === 'projects' ? 'r' : 'role'
        await database.table<Linked>(link.name).filter(item =>
          link.ids.includes(item.id) && !item.roleId && item[field] === row.n).modify({ roleId: id })
      }
    })
  })
}

export function convertDream(database: LifeDatabase, id: string) {
  const dreams = database.table<Dream>('dreams')
  const projects = database.table<Project>('projects')
  const tables = ['dreams', 'projects', 'tasks', 'habits', 'resources', 'sessions', 'projectEvents']
  return database.transaction('rw', [dreams, projects], async () => {
    const dream = await dreams.get(id)
    if (!dream || dream.projectId || !['idea', 'explore'].includes(dream.st)) throw Error('当前无法转化该梦想')
    const names = new Set((await projects.toArray()).map(project => project.n))
    let n = dream.t
    for (let i = 1; names.has(n); i++) n = dream.t + '（梦想' + (i === 1 ? '' : i) + '）'
    const project: Project = { id: crypto.randomUUID(), n, st: 'draft', c: '#A78BFA', nx: '写下第一步', pmode: 'none' }
    await projects.add(project)
    await dreams.update(id, { st: 'project', projectId: project.id })
    return () => database.transaction('rw', tables, async () => {
      const current = await dreams.get(id)
      const saved = await projects.get(project.id)
      if (!current || current.st !== 'project' || current.projectId !== project.id ||
        JSON.stringify(saved) !== JSON.stringify(project)) throw Error('关联项目或梦想已有后续修改')
      const references = await Promise.all(tables.filter(name => name !== 'projects').map(name =>
        database.table(name).filter(row => row.id !== id && row.projectId === project.id).count()))
      if (references.some(Boolean)) throw Error('关联项目已有后续记录')
      await projects.delete(project.id)
      await dreams.update(id, { st: dream.st, projectId: dream.projectId })
    })
  })
}

export function activateResourceProject(database: LifeDatabase, resourceId: string, now = new Date()) {
  const projects = database.table<Project>('projects')
  const resources = database.table<Resource>('resources')
  const events = database.table('projectEvents')
  return database.transaction('rw', [projects, resources, events], async () => {
    const resource = await resources.get(resourceId)
    const project = resource?.projectId ? await projects.get(resource.projectId) : undefined
    if (resource?.av !== 'ok' || project?.st !== 'blocked') throw Error('项目已变化或资源尚未就绪')
    const at = now.toISOString()
    const eventId = crypto.randomUUID()
    const lastActivityAt = project.lastActivityAt && project.lastActivityAt > at ? project.lastActivityAt : at
    await projects.update(project.id, { st: 'active', lastActivityAt })
    await events.add({ id: eventId, at, d: dayKey(now), projectId: project.id, n: project.n, from: 'blocked', to: 'active' })
    return () => database.transaction('rw', [projects, events], async () => {
      const current = await projects.get(project.id)
      const latest = (await events.where('projectId').equals(project.id).toArray()).some(event => event.id !== eventId && event.at >= at)
      if (!current || current.st !== 'active' || current.lastActivityAt !== lastActivityAt || latest ||
          !await events.get(eventId)) throw Error('项目已有后续活动')
      await projects.update(project.id, { st: 'blocked', lastActivityAt: project.lastActivityAt })
      await events.delete(eventId)
    })
  })
}
