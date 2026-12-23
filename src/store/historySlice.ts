import { createSelector, createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { mergeRecords } from '../lib/sync'
import type { SessionRecord } from '../lib/types'

export interface HistoryState {
  items: SessionRecord[]
  loaded: boolean
}

const slice = createSlice({
  name: 'history',
  initialState: { items: [], loaded: false } as HistoryState,
  reducers: {
    /** Replace from storage (startup, other tab). */
    loaded: (s, a: PayloadAction<SessionRecord[]>) => {
      s.items = mergeRecords(s.items, a.payload)
      s.loaded = true
    },
    /** Add or replace by id. Re-adding the same session id is harmless. */
    upsert: (s, a: PayloadAction<SessionRecord>) => {
      const i = s.items.findIndex((r) => r.id === a.payload.id)
      if (i >= 0) {
        if (s.items[i].updatedAt <= a.payload.updatedAt) s.items[i] = a.payload
      } else s.items.unshift(a.payload)
      s.items.sort((x, y) => y.startedAt - x.startedAt)
    },
    rename: (s, a: PayloadAction<{ id: string; name: string; now: number }>) => {
      const r = s.items.find((x) => x.id === a.payload.id)
      if (r) {
        r.name = a.payload.name.trim() || 'Focus'
        r.updatedAt = a.payload.now
      }
    },
    remove: (s, a: PayloadAction<{ id: string; now: number }>) => {
      const r = s.items.find((x) => x.id === a.payload.id)
      if (r) {
        r.deleted = true
        r.updatedAt = a.payload.now
      }
    },
    /** Result of a sync merge or an import. */
    merged: (s, a: PayloadAction<SessionRecord[]>) => {
      s.items = mergeRecords(s.items, a.payload)
    },
    cleared: (s) => {
      s.items = []
    },
  },
})

export const historyActions = slice.actions
export default slice.reducer

export const selectItems = (st: { history: HistoryState }) => st.history.items
export const selectLive = createSelector(selectItems, (items) => items.filter((r) => !r.deleted))
export const selectNames = createSelector(selectLive, (items) => [...new Set(items.map((r) => r.name))])
