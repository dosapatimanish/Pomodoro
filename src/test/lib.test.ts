import { describe, expect, it } from 'vitest'
import { daysAgo, streaks, todayStats, totalsByName, lastDays } from '../lib/analytics'
import { toCsv } from '../lib/csv'
import { fmt, parseLength } from '../lib/format'
import { parseBackup, makeBackup } from '../lib/backup'
import { mergeRecords, syncWith, type DriveStore } from '../lib/sync'
import { nextAfter } from '../lib/timer'
import { initialSettings } from '../store/settingsSlice'
import type { SessionRecord } from '../lib/types'
import { at, rec } from './helpers'

describe('format', () => {
  it('shows minutes and seconds, past an hour too', () => {
    expect(fmt(1500)).toBe('25:00')
    expect(fmt(5400)).toBe('90:00')
    expect(fmt(10800)).toBe('180:00')
  })
  it('accepts minutes or minutes:seconds from 0:05 to 180:00', () => {
    expect(parseLength('45')).toBe(2700)
    expect(parseLength('50:00')).toBe(3000)
    expect(parseLength('0:05')).toBe(5)
    expect(parseLength('180:00')).toBe(10800)
    expect(parseLength('0:04')).toBeNull()
    expect(parseLength('181')).toBeNull()
    expect(parseLength('abc')).toBeNull()
    expect(parseLength('5:99')).toBeNull()
  })
})

describe('long-break cycle', () => {
  it('long break after every 4th focus, focus after any break', () => {
    let s = { mode: 'focus' as const, cycle: 0 } as { mode: 'focus' | 'short' | 'long'; cycle: number }
    const seen: string[] = []
    for (let i = 0; i < 8; i++) {
      s = nextAfter(s.mode, s.cycle)
      seen.push(s.mode)
      s = nextAfter(s.mode, s.cycle)
    }
    expect(seen).toEqual(['short', 'short', 'short', 'long', 'short', 'short', 'short', 'long'])
  })
})

describe('analytics', () => {
  const now = at(2026, 3, 10, 15)
  it('counts a session crossing midnight on the day it started', () => {
    const r = rec('a', at(2026, 3, 9, 23, 50), { endedAt: at(2026, 3, 10, 0, 15) })
    expect(daysAgo(r.startedAt, now)).toBe(1)
    expect(todayStats([r], now).count).toBe(0)
    expect(lastDays([r], now)[5].minutes).toBe(25)
  })
  it('totals by name respect the range and rename', () => {
    const items = [
      rec('1', at(2026, 3, 10, 9), { name: 'Report' }),
      rec('2', at(2026, 3, 9, 9), { name: 'Report' }),
      rec('3', at(2026, 3, 1, 9), { name: 'Emails', lengthSec: 600 }),
    ]
    expect(totalsByName(items, now, 1)).toEqual([{ name: 'Report', minutes: 25, count: 1 }])
    expect(totalsByName(items, now, 7).map((x) => x.name)).toEqual(['Report'])
    expect(totalsByName(items, now, 'all').find((x) => x.name === 'Emails')?.minutes).toBe(10)
    const renamed = items.map((r) => (r.name === 'Emails' ? { ...r, name: 'Report' } : r))
    expect(totalsByName(renamed, now, 'all')).toEqual([{ name: 'Report', minutes: 60, count: 3 }])
  })
  it('streak: no session yet today does not break it', () => {
    const items = [rec('1', at(2026, 3, 9)), rec('2', at(2026, 3, 8)), rec('3', at(2026, 3, 7)), rec('4', at(2026, 3, 1)), rec('5', at(2026, 2, 28))]
    expect(streaks(items, now)).toEqual({ current: 3, longest: 3 })
    expect(streaks([...items, rec('6', at(2026, 3, 10, 8))], now).current).toBe(4)
    expect(streaks([rec('x', at(2026, 3, 7))], now).current).toBe(0)
  })
  it('partial time counts toward time, not counts or streaks', () => {
    const p = rec('p', at(2026, 3, 10, 9), { partial: true, lengthSec: 600 })
    expect(todayStats([p], now)).toEqual({ minutes: 10, count: 0 })
    expect(streaks([p], now).current).toBe(0)
  })
  it('ignores deleted entries', () => {
    expect(todayStats([rec('d', at(2026, 3, 10, 9), { deleted: true })], now)).toEqual({ minutes: 0, count: 0 })
  })
})

describe('sync merge', () => {
  it('latest edit wins', () => {
    const a = rec('1', 1000, { name: 'Old', updatedAt: 5 })
    const b = rec('1', 1000, { name: 'New', updatedAt: 9 })
    expect(mergeRecords([a], [b])[0].name).toBe('New')
    expect(mergeRecords([b], [a])[0].name).toBe('New')
  })
  it('union of both sides', () => {
    expect(mergeRecords([rec('1', 1)], [rec('2', 2)]).map((r) => r.id).sort()).toEqual(['1', '2'])
  })
  it('deleted entries do not come back', () => {
    const live = rec('1', 1000, { updatedAt: 5 })
    const gone = { ...live, deleted: true, updatedAt: 8 }
    expect(mergeRecords([gone], [live])[0].deleted).toBe(true)
    expect(mergeRecords([live], [gone])[0].deleted).toBe(true)
  })
  it('a re-edit after delete elsewhere wins if newer', () => {
    const gone = rec('1', 1000, { deleted: true, updatedAt: 8 })
    const edited = rec('1', 1000, { name: 'Back', updatedAt: 12 })
    expect(mergeRecords([gone], [edited])[0].deleted).toBeUndefined()
  })
})

class FakeDrive implements DriveStore {
  data: SessionRecord[] = []
  report = ''
  async readData() {
    return structuredClone(this.data)
  }
  async writeData(items: SessionRecord[]) {
    this.data = structuredClone(items)
  }
  async writeReport(csv: string) {
    this.report = csv
  }
}

describe('Drive sync against a fake Drive', () => {
  it('pushes local, pulls remote, writes both files', async () => {
    const d = new FakeDrive()
    d.data = [rec('remote', 100, { name: 'From PC 2' })]
    const merged = await syncWith(d, [rec('local', 200, { name: 'Here, now' })])
    expect(merged.map((r) => r.id).sort()).toEqual(['local', 'remote'])
    expect(d.data).toHaveLength(2)
    expect(d.report).toContain('"Here, now"')
    expect(d.report.split('\r\n')[0]).toBe('Name,Date,Start,End,Minutes,Type')
  })
  it('rename and delete propagate to both files', async () => {
    const d = new FakeDrive()
    const a = rec('1', at(2026, 1, 5), { name: 'A' })
    let local = await syncWith(d, [a])
    local = local.map((r) => ({ ...r, name: 'B', updatedAt: r.updatedAt + 10 }))
    local = await syncWith(d, local)
    expect(d.data[0].name).toBe('B')
    expect(d.report).toContain('B,')
    local = local.map((r) => ({ ...r, deleted: true, updatedAt: r.updatedAt + 10 }))
    await syncWith(d, local)
    expect(d.report.trim().split('\r\n')).toHaveLength(1)
    // another device still holding the old copy cannot bring it back
    const back = await syncWith(d, [a])
    expect(back[0].deleted).toBe(true)
  })
})

describe('csv', () => {
  it('escapes quotes and marks partial', () => {
    const csv = toCsv([rec('1', at(2026, 1, 5, 9), { name: 'He said "hi"', partial: true })])
    expect(csv).toContain('"He said ""hi"""')
    expect(csv).toContain('partial')
  })
})

describe('backup validation', () => {
  it('accepts its own export', () => {
    const text = JSON.stringify(makeBackup([rec('1', 1)], initialSettings()))
    expect(parseBackup(text).ok).toBe(true)
  })
  it('rejects bad files', () => {
    expect(parseBackup('nope').ok).toBe(false)
    expect(parseBackup('{"app":"pomodoro","version":1,"sessions":[{"id":1}],"settings":{}}').ok).toBe(false)
    expect(parseBackup('{"x":1}').ok).toBe(false)
  })
})
