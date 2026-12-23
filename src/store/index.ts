import { configureStore, createListenerMiddleware } from '@reduxjs/toolkit'
import { readSettings, readTimer } from '../lib/persist'
import history from './historySlice'
import settings from './settingsSlice'
import sync from './syncSlice'
import timer from './timerSlice'
import ui from './uiSlice'

export const listener = createListenerMiddleware()

export function makeStore(preloaded = true) {
  return configureStore({
    reducer: { timer, history, settings, sync, ui },
    preloadedState: preloaded ? ({ timer: readTimer(), settings: readSettings() } as never) : undefined,
    middleware: (gdm) => gdm().prepend(listener.middleware),
  })
}

export const store = makeStore()
export type AppStore = ReturnType<typeof makeStore>
export type RootState = ReturnType<AppStore['getState']>
export type AppDispatch = AppStore['dispatch']
