import type { State } from './model'

export const inboxTargetKinds = ['task', 'project', 'dream', 'library'] as const
export type InboxTargetKind = typeof inboxTargetKinds[number]
export const inboxTargetLabels: Record<InboxTargetKind, string> = { task: '任务', project: '项目', dream: '梦想', library: '资料' }

export type InboxContent = { title: string; description: string; url: string }

export function inboxContent({ title, description, url }: InboxContent): InboxContent {
  return { title, description, url }
}

export function prepareInboxContent(fields: InboxContent): InboxContent {
  let { title, description, url } = fields
  title = title.trim()
  description = description.trim()
  url = url.trim()
  if (!url && /^https?:\/\/\S+$/i.test(title)) {
    url = title
    title = ''
  }
  if (!title && !description && !url) throw new Error('请填写想法或链接')
  let hostname = ''
  if (url) {
    let address: URL
    try { address = new URL(url) } catch { throw new Error('请输入有效的 HTTP 或 HTTPS 链接') }
    if (address.protocol !== 'https:' && address.protocol !== 'http:') throw new Error('请输入有效的 HTTP 或 HTTPS 链接')
    hostname = address.hostname
  }
  return { title: title || description.split(/\r?\n/, 1)[0].slice(0, 120) || hostname.slice(0, 120), description, url }
}

export function sameInboxContent(a: InboxContent, b: InboxContent) {
  return a.title === b.title && a.description === b.description && a.url === b.url
}


export function inboxDestination(state: State, id?: string): { kind: InboxTargetKind; title: string; href: string; action: string } | undefined {
  if (!id) return undefined
  const task = state.tasks.find(item => item.id === id)
  if (task) return { kind: 'task', title: task.title, href: '#plan', action: '打开计划' }
  const project = state.projects.find(item => item.id === id)
  if (project) return { kind: 'project', title: project.title, href: '#projects/' + project.id, action: '打开项目' }
  const dream = state.vision.find(item => item.id === id && item.kind === 'dream')
  if (dream) return { kind: 'dream', title: dream.title, href: '#vision', action: '打开人生规划' }
  const resource = state.entries.find(item => item.id === id && item.kind === 'library')
  if (resource) return { kind: 'library', title: resource.title, href: '#library', action: '打开资料库' }
}
