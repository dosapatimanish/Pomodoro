import type { SessionRecord } from './types'

const esc = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
const p = (n: number) => String(n).padStart(2, '0')
const date = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
const time = (t: number) => {
  const d = new Date(t)
  return `${p(d.getHours())}:${p(d.getMinutes())}`
}

/** One row per pomodoro, readable in Google Sheets. */
export function toCsv(items: SessionRecord[]): string {
  const rows = items
    .filter((r) => !r.deleted)
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((r) =>
      [esc(r.name), date(r.startedAt), time(r.startedAt), time(r.endedAt), String(Math.round((r.lengthSec / 60) * 10) / 10), r.partial ? 'partial' : 'full'].join(','),
    )
  return ['Name,Date,Start,End,Minutes,Type', ...rows].join('\r\n') + '\r\n'
}
