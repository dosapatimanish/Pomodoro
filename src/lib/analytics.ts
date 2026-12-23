import type { SessionRecord } from './types'

const DAY = 86_400_000

export const startOfDay = (ts: number) => {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** Whole local days between a timestamp's day and `now`'s day. 0 = today. A session belongs to the day it started. */
export const daysAgo = (ts: number, now: number) => Math.round((startOfDay(now) - startOfDay(ts)) / DAY)

export const live = (items: SessionRecord[]) => items.filter((r) => !r.deleted)

const minutes = (r: SessionRecord) => r.lengthSec / 60
export const sumMinutes = (items: SessionRecord[]) => items.reduce((t, r) => t + minutes(r), 0)
/** Partial sessions count toward time but not toward counts or streaks. */
export const countFull = (items: SessionRecord[]) => items.filter((r) => !r.partial).length

export function todayStats(items: SessionRecord[], now: number) {
  const today = live(items).filter((r) => daysAgo(r.startedAt, now) === 0)
  return { minutes: sumMinutes(today), count: countFull(today) }
}

/** Last `n` days, oldest first. */
export function lastDays(items: SessionRecord[], now: number, n = 7) {
  const rows = live(items)
  return Array.from({ length: n }, (_, i) => {
    const d = n - 1 - i
    return { daysBack: d, minutes: sumMinutes(rows.filter((r) => daysAgo(r.startedAt, now) === d)) }
  })
}

/** Last `n` rolling 7-day blocks, oldest first. Block 0 = the 7 days ending today. */
export function lastWeeks(items: SessionRecord[], now: number, n = 4) {
  const rows = live(items)
  return Array.from({ length: n }, (_, i) => {
    const w = n - 1 - i
    return {
      weeksBack: w,
      minutes: sumMinutes(rows.filter((r) => Math.floor(daysAgo(r.startedAt, now) / 7) === w)),
    }
  })
}

export type Range = 1 | 7 | 28 | 'all'

export function totalsByName(items: SessionRecord[], now: number, range: Range) {
  const by = new Map<string, { minutes: number; count: number }>()
  for (const r of live(items)) {
    if (range !== 'all' && daysAgo(r.startedAt, now) >= range) continue
    const o = by.get(r.name) ?? { minutes: 0, count: 0 }
    o.minutes += minutes(r)
    if (!r.partial) o.count++
    by.set(r.name, o)
  }
  return [...by.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.minutes - a.minutes)
}

/** Current and longest streak of consecutive days with at least one full focus session. */
export function streaks(items: SessionRecord[], now: number) {
  const days = new Set(live(items).filter((r) => !r.partial).map((r) => daysAgo(r.startedAt, now)))
  let current = 0
  let d = days.has(0) ? 0 : 1 // no session yet today does not break the streak
  while (days.has(d)) {
    current++
    d++
  }
  const sorted = [...days].sort((a, b) => a - b)
  let longest = 0
  let run = 0
  let prev = NaN
  for (const x of sorted) {
    run = x === prev + 1 ? run + 1 : 1
    longest = Math.max(longest, run)
    prev = x
  }
  return { current, longest }
}

export function pomodorosToday(items: SessionRecord[], now: number) {
  return todayStats(items, now).count
}
