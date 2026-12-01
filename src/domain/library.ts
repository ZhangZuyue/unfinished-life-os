export const MAX_LIBRARY_ACTIONS = 3
export const libraryCategories = ['书籍', '文章', '课程', '链接'] as const
export type LibraryCategory = typeof libraryCategories[number]

export function libraryCategory(value: string): LibraryCategory {
  return libraryCategories.find(category => category === value) ?? '链接'
}

export function orderedLibraryActions(ids: string[]) {
  return [...new Set(ids)]
}
