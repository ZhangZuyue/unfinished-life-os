import type { Period, Segment } from '../domain/model'

const formatters = new Map<string, Intl.DateTimeFormat>()
export function localDate(ms: number, zone: string) {
  let formatter = formatters.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' })
    formatters.set(zone, formatter)
  }
  return formatter.format(ms)
}
export function addDays(date: string, count: number) {
  const utc = new Date(date)
  utc.setUTCDate(utc.getUTCDate() + count)
  return utc.toISOString().slice(0, 10)
}
export const weekday = (date: string) => new Date(date).getUTCDay()
export const weekdayLabel = (date: string) => '日一二三四五六'[weekday(date)]
export function dateLabel(date: string) {
  return Number(date.slice(5, 7)) + '月' + Number(date.slice(8)) + '日 周' + weekdayLabel(date)
}
export function periodBounds(date: string, period: Period, weekStart = 1) {
  const month = Number(date.slice(5, 7)) - 1
  if (period === 'week') {
    const start = addDays(date, -((weekday(date) - weekStart + 7) % 7))
    return { start, end: addDays(start, 6) }
  }
  const first = period === 'year' ? 0 : period === 'quarter' ? Math.floor(month / 3) * 3 : month
  const length = period === 'year' ? 12 : period === 'quarter' ? 3 : 1
  const iso = (offset: number) => {
    const value = new Date(date)
    value.setUTCMonth(first + offset, 1)
    return value.toISOString().slice(0, 10)
  }
  return { start: iso(0), end: addDays(iso(length), -1) }
}
export function weekDates(date: string, weekStart = 1) {
  const { start } = periodBounds(date, 'week', weekStart)
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}
export function splitSegment(segment: Segment, zone: string) {
  const parts: (Segment & { localDate: string })[] = []
  let start = segment.start
  while (start < segment.end) {
    const date = localDate(start, zone)
    let end = segment.end
    if (localDate(end - 1, zone) !== date) {
      let lo = start + 1, hi = end
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2)
        if (localDate(mid, zone) === date) lo = mid + 1
        else hi = mid
      }
      end = lo
    }
    parts.push({ start, end, localDate: date })
    start = end
  }
  return parts
}

