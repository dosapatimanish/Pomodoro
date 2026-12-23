import type { SessionRecord } from '../lib/types'

export const rec = (id: string, startedAt: number, over: Partial<SessionRecord> = {}): SessionRecord => ({
  id,
  name: 'Focus',
  startedAt,
  endedAt: startedAt + 1500_000,
  lengthSec: 1500,
  updatedAt: startedAt,
  ...over,
})
export const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime()
