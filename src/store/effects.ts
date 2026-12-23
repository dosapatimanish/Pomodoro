import { createAction } from '@reduxjs/toolkit'
import { saveMany, loadAll } from '../lib/db'
import { setFocusSound, unlockAudio } from '../lib/audio'
import { readSettings, readTimer, SETTINGS_KEY, TIMER_KEY, write } from '../lib/persist'
import { TAB_ID } from '../lib/tab'
import { historyActions } from './historySlice'
import { listener, type AppStore, type RootState } from './index'
import { settingsActions } from './settingsSlice'
import { driveWasConnected, finishSession, onBroadcast, broadcast, recoverTimer, requestSync } from './thunks'
import { syncActions } from './syncSlice'
import { timerActions } from './timerSlice'

export const appInit = createAction('app/init')

let worker: Worker | null = null

function applyWorker(prev: RootState | undefined, cur: RootState) {
  const a = prev?.timer
  const b = cur.timer
  if (a && a.status === b.status && a.endAt === b.endAt && a.sessionId === b.sessionId) return
  if (!worker) return
  if (b.status === 'running' && b.endAt != null && b.sessionId) worker.postMessage({ type: 'schedule', endAt: b.endAt, id: b.sessionId })
  else worker.postMessage({ type: 'cancel' })
}

/** Fixed in-app level; the user sets loudness with the system volume. */
const SOUND_LEVEL = 0.7

function applySound(prev: RootState | undefined, cur: RootState) {
  const { timer: t, settings: s } = cur
  const same = prev && prev.timer.status === t.status && prev.timer.mode === t.mode && prev.timer.controller === t.controller &&
    prev.settings.sound === s.sound
  if (same) return
  const on = t.status === 'running' && t.mode === 'focus' && t.controller === TAB_ID
  setFocusSound(on ? s.sound : null, SOUND_LEVEL)
}

/** Wire up persistence, worker, sound and cross-window sync. Call once. */
export function initEffects(store: AppStore) {
  if (typeof Worker !== 'undefined') {
    worker = new Worker(new URL('../lib/timerWorker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = () => void store.dispatch(finishSession() as never)
  }

  // Saving and side effects run after every action.
  listener.startListening({
    predicate: () => true,
    effect: (_a, api) => {
      const cur = api.getState() as RootState
      const prev = api.getOriginalState() as RootState
      write(TIMER_KEY, cur.timer)
      write(SETTINGS_KEY, cur.settings)
      applyWorker(prev, cur)
      applySound(prev, cur)
    },
  })

  // Save changed history entries to IndexedDB, tell other windows, and queue a Drive sync.
  listener.startListening({
    matcher: (a): a is never =>
      historyActions.upsert.match(a) || historyActions.rename.match(a) || historyActions.remove.match(a) || historyActions.merged.match(a),
    effect: async (action, api) => {
      const cur = api.getState() as RootState
      const prev = api.getOriginalState() as RootState
      const before = new Map(prev.history.items.map((r) => [r.id, r]))
      const changed = cur.history.items.filter((r) => before.get(r.id) !== r)
      if (changed.length) {
        await saveMany(changed)
        broadcast('history')
      }
      // Merges come from a sync or an import, which queue their own sync.
      if (!historyActions.merged.match(action) && changed.length) api.dispatch(requestSync() as never)
    },
  })

  // Other windows.
  window.addEventListener('storage', (e) => {
    if (e.key === TIMER_KEY) store.dispatch(timerActions.hydrate(readTimer()))
    if (e.key === SETTINGS_KEY) store.dispatch(settingsActions.hydrate(readSettings()))
  })
  onBroadcast(async (msg) => {
    if (msg === 'history') store.dispatch(historyActions.loaded(await loadAll()))
    if (msg === 'cleared') store.dispatch(historyActions.cleared())
  })

  // Browsers need a gesture before audio can play, including after a reload.
  window.addEventListener('pointerdown', unlockAudio, { once: true })

  // Retry waiting changes later.
  window.addEventListener('online', () => store.dispatch(requestSync(500) as never))
  setInterval(() => {
    if (store.getState().sync.status === 'waiting') store.dispatch(requestSync(0) as never)
  }, 60_000)

  store.dispatch(appInit())
  applyWorker(undefined, store.getState())
  applySound(undefined, store.getState())

  void loadAll().then((items) => {
    store.dispatch(historyActions.loaded(items))
    store.dispatch(recoverTimer() as never)
  })
  if (driveWasConnected()) store.dispatch(syncActions.set({ status: 'reconnect' }))
}
