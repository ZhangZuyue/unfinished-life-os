import { shiftMonth } from './planPeriods'
import { weekDates } from './todayData'

export const reviewKinds = ['week', 'month', 'quarter', 'year'] as const
export type ReviewKind = typeof reviewKinds[number]
export const reviewNames = { week: '周', month: '月', quarter: '季', year: '年' }
export interface Window { start: string; end: string }
export interface ReviewPeriod extends Window { kind: ReviewKind }

const monthWidth = { month: 1, quarter: 3, year: 12 }
function daysFrom(day: string, delta: number) {
  const date = new Date(day)
  date.setUTCDate(date.getUTCDate() + delta)
  return date.toISOString().slice(0, 10)
}

export function reviewPeriod(day: string, kind: ReviewKind, offset = 0): ReviewPeriod {
  if (kind === 'week') {
    const dates = weekDates(day, offset)
    return { kind, start: dates[0], end: dates[6] }
  }
  const width = monthWidth[kind]
  const firstMonth = Math.floor((Number(day.slice(5, 7)) - 1) / width) * width + 1
  const anchor = day.slice(0, 4) + '-' + String(firstMonth).padStart(2, '0')
  return { kind, start: shiftMonth(anchor, offset * width) + '-01',
    end: daysFrom(shiftMonth(anchor, (offset + 1) * width) + '-01', -1) }
}

export function reviewKey(period: ReviewPeriod) {
  return period.kind === 'week' ? period.start : period.kind + ':' + period.start
}

export function inPeriod(day: string, period: Window) {
  return day >= period.start && day <= period.end
}

export function weekWindows(period: Window) {
  const windows = []
  let dates = weekDates(period.start)
  while (dates[0] <= period.end) {
    const included = dates.filter(day => inPeriod(day, period))
    windows.push({ week: dates[0], dates: included, full: included.length === 7 })
    dates = weekDates(dates[0], 1)
  }
  return windows
}

export function reviewBuckets(period: ReviewPeriod): Window[] {
  if (period.kind === 'month') {
    return weekWindows(period).map(window => ({ start: window.dates[0], end: window.dates.at(-1)! }))
  }
  if (period.kind === 'week') return [{ start: period.start, end: period.end }]
  return Array.from({ length: monthWidth[period.kind] }, (_, index) => {
    const start = shiftMonth(period.start.slice(0, 7), index) + '-01'
    return { start, end: daysFrom(shiftMonth(start.slice(0, 7), 1) + '-01', -1) }
  })
}
