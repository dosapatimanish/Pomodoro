import type { ThunkAction, UnknownAction } from '@reduxjs/toolkit'
import { clearAllRecords } from '../lib/db'
import { playChime, unlockAudio } from '../lib/audio'
import { makeBackup, parseBackup } from '../lib/backup'
import * as drive from '../lib/drive'
import { DRIVE_EMAIL_KEY, DRIVE_KEY, readTimer, write, TIMER_KEY } from '../lib/persist'
import { syncWith } from '../lib/sync'
import { TAB_ID } from '../lib/tab'
import { historyActions } from './historySlice'
import type { RootState } from './index'
import { settingsActions } from './settingsSlice'
import { syncActions } from './syncSlice'
import { selectLength, timerActions } from './timerSlice'
import { uiActions } from './uiSlice'

type Thunk<R = void> = ThunkAction<R, RootState, unknown, UnknownAction>

const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('pomodoro') : null
export const broadcast = (msg: string) => channel?.postMessage(msg)
export const onBroadcast = (fn: (msg: string) => void) => {
  channel?.addEventListener('message', (e) => fn(String(e.data)))
}

const uuid = () => crypto.randomUUID()
const displayName = (n: string) => n.trim() || 'Focus'

/** Start, or resume when paused. */
export const startOrResume = (): Thunk => (dispatch, getState) => {
  unlockAudio()
  if (typeof Notification !== 'undefined' && Notification.permission === 'default') void Notification.requestPermission()
  const { timer, settings } = getState()
  if (timer.status === 'running') return
  dispatch(
    timerActions.start({ now: Date.now(), id: uuid(), lengthMs: selectLength({ timer, settings }) * 1000, controller: TAB_ID }),
  )
}

export const pauseTimer = (): Thunk => (dispatch) => {
  dispatch(timerActions.pause({ now: Date.now() }))
}

export const toggleTimer = (): Thunk => (dispatch, getState) => {
  if (getState().timer.status === 'running') dispatch(pauseTimer())
  else dispatch(startOrResume())
}

/** Elapsed focus time of the current session, in seconds. */
export const elapsedSec = (s: RootState['timer'], now: number) => {
  const left = s.status === 'running' && s.endAt != null ? Math.max(0, s.endAt - now) : (s.pausedMs ?? 0)
  return Math.max(0, (s.durationMs - left) / 1000)
}

export const PARTIAL_MIN_SEC = 300

/** Stops the session. For a focus session of 5 minutes or more, `savePartial` stores the time done so far. */
export const stopTimer = (savePartial = false): Thunk => (dispatch, getState) => {
  const { timer } = getState()
  const now = Date.now()
  if (savePartial && timer.mode === 'focus' && timer.status !== 'idle' && timer.sessionId) {
    const sec = Math.round(elapsedSec(timer, now))
    if (sec >= PARTIAL_MIN_SEC) {
      dispatch(
        historyActions.upsert({
          id: timer.sessionId,
          name: displayName(timer.name),
          startedAt: now - sec * 1000,
          endedAt: now,
          lengthSec: sec,
          partial: true,
          updatedAt: now,
        }),
      )
    }
  }
  dispatch(uiActions.setAsking(false))
  dispatch(timerActions.stop())
}

/** Stop button: a focus session of 5+ minutes first asks whether to keep the time. */
export const requestStop = (): Thunk => (dispatch, getState) => {
  const { timer } = getState()
  if (timer.status === 'idle') return
  if (timer.mode === 'focus' && elapsedSec(timer, Date.now()) >= PARTIAL_MIN_SEC) dispatch(uiActions.setAsking(true))
  else dispatch(stopTimer(false))
}

function notify(title: string, body: string, tag: string) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  try {
    const n = new Notification(title, { body, tag, icon: 'icon-192.png', silent: true })
    n.onclick = () => {
      window.focus()
      n.close()
    }
  } catch {
    /* some browsers only allow notifications from a service worker */
  }
}

/**
 * Ends the running session once. Safe to call from several windows at the same time:
 * a Web Lock makes the check-and-finish atomic, and the record id is the session id.
 */
export const finishSession = (): Thunk<Promise<void>> => async (dispatch, getState) => {
  const run = () => {
    const persisted = readTimer()
    if (localStorage.getItem(TIMER_KEY)) dispatch(timerActions.hydrate(persisted))
    const t = getState().timer
    const now = Date.now()
    if (t.status !== 'running' || t.endAt == null || t.sessionId == null || t.endAt > now) return
    const name = displayName(t.name)
    const wasFocus = t.mode === 'focus'
    if (wasFocus) {
      dispatch(
        historyActions.upsert({
          id: t.sessionId,
          name,
          startedAt: t.endAt - t.durationMs,
          endedAt: t.endAt,
          lengthSec: Math.round(t.durationMs / 1000),
          updatedAt: t.endAt,
        }),
      )
    }
    const notice = wasFocus ? `${name} finished. Time for a break.` : 'Break finished. Ready to focus.'
    const late = now - t.endAt > 120_000
    const id = t.sessionId
    dispatch(uiActions.setAsking(false))
    dispatch(timerActions.completed({ notice: '', countsForCycle: true })) // the system notification says it; no banner on screen
    write(TIMER_KEY, getState().timer) // publish before releasing the lock
    if (!late) {
      playChime(getState().settings.chimeVolume)
      notify(notice, '', id)
    }
  }
  if (navigator.locks) await navigator.locks.request('pomodoro-finish', async () => run())
  else run()
}

/** Called once at startup: finish a session whose end time passed while the app was closed. */
export const recoverTimer = (): Thunk => (dispatch, getState) => {
  const t = getState().timer
  if (t.status === 'running' && t.endAt != null && t.endAt <= Date.now()) void dispatch(finishSession())
}

export const renameRecord = (id: string, name: string): Thunk => (dispatch) => {
  dispatch(historyActions.rename({ id, name, now: Date.now() }))
}
export const deleteRecord = (id: string): Thunk => (dispatch) => {
  dispatch(historyActions.remove({ id, now: Date.now() }))
}

// ---- Drive ----

let syncing = false
let again = false
let timerId: ReturnType<typeof setTimeout> | undefined

export const driveWasConnected = () => localStorage.getItem(DRIVE_KEY) === '1'

export const requestSync = (delay = 1500): Thunk => (dispatch, getState) => {
  if (!driveWasConnected()) return
  clearTimeout(timerId)
  timerId = setTimeout(() => void dispatch(syncNow()), delay)
  if (getState().sync.status !== 'syncing') dispatch(syncActions.set({ status: drive.hasToken() ? 'waiting' : 'reconnect' }))
}

export const syncNow = (store: import('../lib/sync').DriveStore = drive.realDrive, hasAuth = drive.hasToken): Thunk<Promise<void>> =>
  async (dispatch, getState) => {
    if (!hasAuth()) return void dispatch(syncActions.set({ status: 'reconnect' }))
    if (syncing) {
      again = true
      return
    }
    syncing = true
    dispatch(syncActions.set({ status: 'syncing' }))
    try {
      const merged = await syncWith(store, getState().history.items)
      dispatch(historyActions.merged(merged))
      dispatch(syncActions.set({ status: 'synced' }))
    } catch (e) {
      if (e instanceof drive.AuthError) dispatch(syncActions.set({ status: 'reconnect' }))
      else if (e instanceof drive.NetworkError || !navigator.onLine) dispatch(syncActions.set({ status: 'waiting', error: 'Offline. Will retry.' }))
      else dispatch(syncActions.set({ status: 'failed', error: e instanceof Error ? e.message : 'Unknown error' }))
    } finally {
      syncing = false
      if (again) {
        again = false
        dispatch(requestSync(500))
      }
    }
  }

/** Must run from a click, because it opens the Google sign-in window. */
export const connectDrive = (): Thunk<Promise<void>> => async (dispatch) => {
  try {
    await drive.connect()
    localStorage.setItem(DRIVE_KEY, '1')
    const email = await drive.accountEmail()
    if (email) {
      localStorage.setItem(DRIVE_EMAIL_KEY, email)
      dispatch(syncActions.setEmail(email))
    }
    await dispatch(syncNow())
  } catch (e) {
    dispatch(
      syncActions.set({
        status: driveWasConnected() ? 'reconnect' : 'failed',
        error: e instanceof Error ? e.message : 'Sign-in failed.',
      }),
    )
  }
}

export const disconnectDrive = (): Thunk => (dispatch) => {
  drive.disconnect()
  localStorage.removeItem(DRIVE_KEY)
  localStorage.removeItem(DRIVE_EMAIL_KEY)
  dispatch(syncActions.setEmail(''))
  dispatch(syncActions.set({ status: 'disconnected' }))
}

// ---- Data ----

export const exportData = (): Thunk<string> => (_d, getState) =>
  JSON.stringify(makeBackup(getState().history.items, getState().settings), null, 2)

export const importData = (text: string): Thunk<{ ok: boolean; message: string }> => (dispatch) => {
  const r = parseBackup(text)
  if (!r.ok) return { ok: false, message: r.error }
  dispatch(historyActions.merged(r.data.sessions))
  dispatch(settingsActions.hydrate(r.data.settings))
  dispatch(requestSync())
  return { ok: true, message: `Imported ${r.data.sessions.filter((s) => !s.deleted).length} pomodoros.` }
}

export const clearAllData = (): Thunk<Promise<void>> => async (dispatch) => {
  await clearAllRecords()
  dispatch(historyActions.cleared())
  dispatch(settingsActions.resetSettings())
  dispatch(timerActions.reset())
  broadcast('cleared')
}
