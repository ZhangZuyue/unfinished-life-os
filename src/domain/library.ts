import type { State } from './model'

export const MAX_LIBRARY_ACTIONS = 3
export const libraryCategories = ['书籍', '文章', '课程', '链接'] as const
export type LibraryCategory = typeof libraryCategories[number]

export function libraryCategory(value: string): LibraryCategory {
  return libraryCategories.find(category => category === value) ?? '链接'
}

export function orderedLibraryActions(ids: string[]) {
  return [...new Set(ids)]
}

export function libraryPractice(state: State, today: string) {
  const linked = new Set(state.entries.filter(entry => entry.kind === 'library').flatMap(entry => entry.taskIds))
  const minutes = new Map<string, number>()
  const minimum = new Map<string, string>()
  for (const log of state.timeLogs) {
    if (log.taskId && linked.has(log.taskId) && log.localDate <= today && log.actualMinutes > 0) {
      minutes.set(log.taskId, (minutes.get(log.taskId) ?? 0) + log.actualMinutes)
    }
  }
  for (const item of state.items) {
    if (linked.has(item.taskId) && item.status === 'completed' && item.variant === 'minimum' && item.localDate <= today &&
      item.localDate > (minimum.get(item.taskId) ?? '')) minimum.set(item.taskId, item.localDate)
  }
  return { minutes, minimum }
}
