import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeStore } from '../store'
import { finishSession, requestStop, startOrResume, stopTimer, pauseTimer, recoverTimer, renameRecord } from '../store/thunks'
import { selectLive } from '../store/historySlice'
import { settingsActions } from '../store/settingsSlice'
import { timerActions } from '../store/timerSlice'
import { remainingMs } from '../lib/timer'
import { totalsByName } from '../lib/analytics'

// Mirrors what the persistence listener does in the app: every window's timer state is in localStorage.
const fresh = () => {
  const s = makeStore(false)
  s.subscribe(() => localStorage.setItem('pomo.timer', JSON.stringify(s.getState().timer)))
  return s
}
beforeEach(() => {
  localStorage.clear()
  vi.useRealTimers()
})

describe('timer transitions', () => {
  it('start, pause, resume, stop', () => {
    const s = fresh()
    const t0 = 1_000_000
    s.dispatch(timerActions.start({ now: t0, id: 'a', lengthMs: 1500_000, controller: 'x' }))
    expect(s.getState().timer.status).toBe('running')
    expect(remainingMs(s.getState().timer, t0 + 60_000)).toBe(1440_000)
    s.dispatch(timerActions.pause({ now: t0 + 60_000 }))
    expect(s.getState().timer.status).toBe('paused')
    expect(remainingMs(s.getState().timer, t0 + 999_999)).toBe(1440_000) // paused: clock does not matter
    s.dispatch(timerActions.start({ now: t0 + 100_000, id: 'ignored', lengthMs: 1, controller: 'x' }))
    expect(s.getState().timer.sessionId).toBe('a')
    expect(s.getState().timer.endAt).toBe(t0 + 100_000 + 1440_000)
    s.dispatch(timerActions.stop())
    expect(s.getState().timer.status).toBe('idle')
    expect(s.getState().timer.endAt).toBeNull()
  })
  it('stop returns to full length (length comes from settings)', () => {
    const s = fresh()
    s.dispatch(settingsActions.setLength({ mode: 'focus', sec: 2700 }))
    s.dispatch(startOrResume() as never)
    expect(s.getState().timer.durationMs).toBe(2700_000)
    s.dispatch(stopTimer() as never)
    expect(s.getState().settings.lengths.focus).toBe(2700)
  })
  it('switching mode stops the session', () => {
    const s = fresh()
    s.dispatch(startOrResume() as never)
    s.dispatch(timerActions.setMode('long'))
    expect(s.getState().timer).toMatchObject({ mode: 'long', status: 'idle' })
  })
  it('custom length is kept per mode and restored to defaults', () => {
    const s = fresh()
    s.dispatch(settingsActions.setLength({ mode: 'short', sec: 600 }))
    s.dispatch(settingsActions.setLength({ mode: 'focus', sec: 3000 }))
    expect(s.getState().settings.lengths).toMatchObject({ focus: 3000, short: 600, long: 900 })
    s.dispatch(settingsActions.restoreDefaults())
    expect(s.getState().settings.lengths).toEqual({ focus: 1500, short: 300, long: 900 })
  })
  it('add 5 minutes extends the running session', () => {
    const s = fresh()
    s.dispatch(timerActions.start({ now: 0, id: 'a', lengthMs: 60_000, controller: 'x' }))
    s.dispatch(timerActions.addTime({ ms: 300_000 }))
    expect(s.getState().timer).toMatchObject({ endAt: 360_000, durationMs: 360_000 })
  })
})

describe('finishing a session', () => {
  function runningUntil(s: ReturnType<typeof fresh>, endAt: number, mode: 'focus' | 'short' = 'focus', name = 'Write report') {
    s.dispatch(timerActions.setName(name))
    if (mode !== 'focus') s.dispatch(timerActions.setMode(mode))
    s.dispatch(timerActions.start({ now: endAt - 1500_000, id: 's' + endAt, lengthMs: 1500_000, controller: 'x' }))
  }

  it('records the focus session, loads a break and waits', async () => {
    const s = fresh()
    runningUntil(s, Date.now() - 1000)
    await s.dispatch(finishSession() as never)
    const t = s.getState().timer
    expect(t).toMatchObject({ mode: 'short', status: 'idle', cycle: 1 })
    expect(t.notice).toBe('')
    expect(t.name).toBe('')
    const h = selectLive(s.getState())
    expect(h).toHaveLength(1)
    expect(h[0]).toMatchObject({ name: 'Write report', lengthSec: 1500 })
  })
  it('empty name is saved as Focus', async () => {
    const s = fresh()
    runningUntil(s, Date.now() - 1, 'focus', '  ')
    await s.dispatch(finishSession() as never)
    expect(selectLive(s.getState())[0].name).toBe('Focus')
  })
  it('does not end early, and a second call records nothing twice', async () => {
    const s = fresh()
    runningUntil(s, Date.now() + 60_000)
    await s.dispatch(finishSession() as never)
    expect(s.getState().timer.status).toBe('running')
    s.dispatch(timerActions.stop())
    runningUntil(s, Date.now() - 1)
    await Promise.all([s.dispatch(finishSession() as never), s.dispatch(finishSession() as never)])
    expect(selectLive(s.getState())).toHaveLength(1)
  })
  it('two windows ending the same session produce one record', async () => {
    const a = fresh()
    const b = fresh()
    runningUntil(a, Date.now() - 1)
    localStorage.setItem('pomo.timer', JSON.stringify(a.getState().timer))
    b.dispatch(timerActions.hydrate(a.getState().timer))
    await Promise.all([a.dispatch(finishSession() as never), b.dispatch(finishSession() as never)])
    const rows = [...selectLive(a.getState()), ...selectLive(b.getState())]
    expect(new Set(rows.map((r) => r.id)).size).toBe(1)
    // the second window saw the finished state in storage and did nothing
    expect(selectLive(b.getState()).length + selectLive(a.getState()).length).toBe(1)
  })
  it('a long break comes after the 4th focus, then focus again', async () => {
    const s = fresh()
    const modes: string[] = []
    for (let i = 0; i < 4; i++) {
      runningUntil(s, Date.now() - 1000 - i)
      await s.dispatch(finishSession() as never)
      modes.push(s.getState().timer.mode)
      runningUntil(s, Date.now() - 500 - i, s.getState().timer.mode as 'short')
      await s.dispatch(finishSession() as never)
      modes.push(s.getState().timer.mode)
    }
    expect(modes).toEqual(['short', 'focus', 'short', 'focus', 'short', 'focus', 'long', 'focus'])
  })
  it('never auto-starts', async () => {
    const s = fresh()
    runningUntil(s, Date.now() - 1)
    await s.dispatch(finishSession() as never)
    expect(s.getState().timer.status).toBe('idle')
  })
})

describe('reload recovery', () => {
  it('a session that ended while closed is recorded at its end time', async () => {
    const end = Date.now() - 20 * 60_000
    const old = fresh()
    old.dispatch(timerActions.setName('Deep work'))
    old.dispatch(timerActions.start({ now: end - 1500_000, id: 'gone', lengthMs: 1500_000, controller: 'x' }))
    localStorage.setItem('pomo.timer', JSON.stringify(old.getState().timer))
    const s = makeStore(true) // "reload"
    expect(s.getState().timer.status).toBe('running')
    s.dispatch(recoverTimer() as never)
    await vi.waitFor(() => expect(s.getState().timer.status).toBe('idle'))
    const h = selectLive(s.getState())
    expect(h[0]).toMatchObject({ id: 'gone', name: 'Deep work', endedAt: end })
    expect(s.getState().timer.mode).toBe('short')
  })
  it('a session still running keeps running after reload', () => {
    const old = fresh()
    old.dispatch(timerActions.start({ now: Date.now(), id: 'live', lengthMs: 600_000, controller: 'x' }))
    localStorage.setItem('pomo.timer', JSON.stringify(old.getState().timer))
    const s = makeStore(true)
    s.dispatch(recoverTimer() as never)
    expect(s.getState().timer.status).toBe('running')
    expect(remainingMs(s.getState().timer, Date.now())).toBeGreaterThan(590_000)
  })
})

describe('partial time', () => {
  it('stopping after 5+ minutes asks, then saves a partial that does not move the cycle', () => {
    const s = fresh()
    s.dispatch(timerActions.start({ now: Date.now() - 600_000, id: 'p', lengthMs: 1500_000, controller: 'x' }))
    s.dispatch(requestStop() as never)
    expect(s.getState().ui.asking).toBe(true)
    s.dispatch(stopTimer(true) as never)
    const h = selectLive(s.getState())
    expect(h).toHaveLength(1)
    expect(h[0].partial).toBe(true)
    expect(Math.abs(h[0].lengthSec - 600)).toBeLessThan(3)
    expect(s.getState().timer).toMatchObject({ status: 'idle', cycle: 0, mode: 'focus' })
    expect(s.getState().ui.asking).toBe(false)
  })
  it('stopping under 5 minutes just stops', () => {
    const s = fresh()
    s.dispatch(startOrResume() as never)
    s.dispatch(pauseTimer() as never)
    s.dispatch(requestStop() as never)
    expect(s.getState().ui.asking).toBe(false)
    expect(s.getState().timer.status).toBe('idle')
    expect(selectLive(s.getState())).toHaveLength(0)
  })
})

describe('renames', () => {
  it('updates totals and bumps updatedAt for sync', async () => {
    const s = fresh()
    for (let i = 0; i < 2; i++) {
      s.dispatch(timerActions.setMode('focus'))
      s.dispatch(timerActions.setName(i ? 'B' : 'A'))
      s.dispatch(timerActions.start({ now: Date.now() - 1500_000 - i * 5000, id: 'r' + i, lengthMs: 1500_000, controller: 'x' }))
      await s.dispatch(finishSession() as never)
    }
    const before = selectLive(s.getState())
    expect(totalsByName(before, Date.now(), 'all')).toHaveLength(2)
    const id = before.find((r) => r.name === 'A')!.id
    const stamp = before.find((r) => r.id === id)!.updatedAt
    s.dispatch(renameRecord(id, 'B') as never)
    const after = selectLive(s.getState())
    expect(totalsByName(after, Date.now(), 'all')).toEqual([{ name: 'B', minutes: 50, count: 2 }])
    expect(after.find((r) => r.id === id)!.updatedAt).toBeGreaterThan(stamp)
  })
})
