import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { MAX_SEC, MIN_SEC } from '../lib/format'
import { nextAfter } from '../lib/timer'
import type { Mode } from '../lib/types'

export type Status = 'idle' | 'running' | 'paused'

export interface TimerState {
  mode: Mode
  status: Status
  /** Wall-clock end of the running session. Remaining time is always derived from this. */
  endAt: number | null
  /** Remaining time while paused. */
  pausedMs: number | null
  /** Length of the current session, including any added time. */
  durationMs: number
  sessionId: string | null
  /** Id of the window that started or resumed the session. Only it plays focus sound. */
  controller: string | null
  name: string
  /** Completed focus sessions, for the long-break cycle. */
  cycle: number
  notice: string
  /** One-off length (seconds) set on the main screen for the current mode. Dropped when the mode changes. */
  override: number | null
  /** Bumped whenever a session ends, so the clock can pulse once. */
  endedCount: number
}

export const initialTimer = (): TimerState => ({
  mode: 'focus',
  status: 'idle',
  endAt: null,
  pausedMs: null,
  durationMs: 0,
  sessionId: null,
  controller: null,
  name: '',
  cycle: 0,
  notice: '',
  override: null,
  endedCount: 0,
})

const slice = createSlice({
  name: 'timer',
  initialState: initialTimer(),
  reducers: {
    hydrate: (_s, a: PayloadAction<TimerState>) => a.payload,
    setName: (s, a: PayloadAction<string>) => {
      s.name = a.payload
    },
    setOverride: (s, a: PayloadAction<number | null>) => {
      s.override = a.payload == null ? null : Math.min(MAX_SEC, Math.max(MIN_SEC, Math.round(a.payload)))
    },
    setNotice: (s, a: PayloadAction<string>) => {
      s.notice = a.payload
    },
    /** Start from idle, or resume from paused. */
    start: {
      reducer(s, a: PayloadAction<{ now: number; id: string; lengthMs: number; controller: string }>) {
        const { now, id, lengthMs, controller } = a.payload
        s.controller = controller
        s.notice = ''
        if (s.status === 'paused' && s.pausedMs != null) {
          s.endAt = now + s.pausedMs
          s.pausedMs = null
          s.status = 'running'
        } else if (s.status === 'idle') {
          s.durationMs = lengthMs
          s.endAt = now + lengthMs
          s.pausedMs = null
          s.sessionId = id
          s.status = 'running'
        }
      },
      prepare: (p: { now: number; id: string; lengthMs: number; controller: string }) => ({ payload: p }),
    },
    pause: (s, a: PayloadAction<{ now: number }>) => {
      if (s.status !== 'running' || s.endAt == null) return
      s.pausedMs = Math.max(0, s.endAt - a.payload.now)
      s.endAt = null
      s.status = 'paused'
    },
    /** Stop ends the session and returns the timer to its full length. */
    stop: (s) => {
      s.name = ''
      s.status = 'idle'
      s.endAt = null
      s.pausedMs = null
      s.sessionId = null
      s.controller = null
    },
    setMode: (s, a: PayloadAction<Mode>) => {
      s.mode = a.payload
      s.override = null
      s.status = 'idle'
      s.endAt = null
      s.pausedMs = null
      s.sessionId = null
      s.controller = null
    },
    addTime: (s, a: PayloadAction<{ ms: number }>) => {
      const room = MAX_SEC * 1000 - s.durationMs
      const ms = Math.min(a.payload.ms, room)
      if (ms <= 0 || s.status === 'idle') return
      s.durationMs += ms
      if (s.status === 'running' && s.endAt != null) s.endAt += ms
      if (s.status === 'paused' && s.pausedMs != null) s.pausedMs += ms
    },
    /** A session ended. Load the next one and wait. */
    completed: (s, a: PayloadAction<{ notice: string; countsForCycle: boolean }>) => {
      const n = nextAfter(s.mode, s.cycle)
      s.name = '' // every session end gives the next one a fresh title
      s.mode = n.mode
      s.override = null
      s.cycle = a.payload.countsForCycle ? n.cycle : s.cycle
      s.status = 'idle'
      s.endAt = null
      s.pausedMs = null
      s.sessionId = null
      s.controller = null
      s.notice = a.payload.notice
      s.endedCount += 1
    },
    reset: () => initialTimer(),
  },
})

export const timerActions = slice.actions
export default slice.reducer

/** Length of the current mode: the one-off edit if there is one, else the saved length. */
export const selectLength = (st: { timer: TimerState; settings: { lengths: Record<Mode, number> } }) =>
  st.timer.override ?? st.settings.lengths[st.timer.mode]
