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
