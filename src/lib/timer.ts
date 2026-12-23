import type { Mode } from './types'

/** Number of focus sessions before a long break. */
export const CYCLE = 4

/** What to load after a session ends. `cycle` is the count of completed focus sessions. */
export function nextAfter(mode: Mode, cycle: number): { mode: Mode; cycle: number } {
  if (mode === 'focus') {
    const c = cycle + 1
    return { mode: c % CYCLE === 0 ? 'long' : 'short', cycle: c }
  }
  return { mode: 'focus', cycle }
}

/** Remaining milliseconds from the clock, never from tick counting. */
export function remainingMs(t: { status: string; endAt: number | null; pausedMs: number | null }, now: number): number {
  if (t.status === 'running' && t.endAt != null) return Math.max(0, t.endAt - now)
  if (t.status === 'paused' && t.pausedMs != null) return t.pausedMs
  return 0
}
