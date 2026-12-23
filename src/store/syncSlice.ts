import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

export type SyncStatus = 'disconnected' | 'synced' | 'waiting' | 'syncing' | 'reconnect' | 'failed'

export interface SyncState {
  status: SyncStatus
  error: string
  lastSyncedAt: number | null
  email: string
}

const slice = createSlice({
  name: 'sync',
  initialState: { status: 'disconnected', error: '', lastSyncedAt: null, email: localStorage.getItem('pomo.driveEmail') ?? '' } as SyncState,
  reducers: {
    set: (s, a: PayloadAction<{ status: SyncStatus; error?: string }>) => {
      s.status = a.payload.status
      s.error = a.payload.error ?? ''
      if (a.payload.status === 'synced') s.lastSyncedAt = Date.now()
    },
    setEmail: (s, a: PayloadAction<string>) => {
      s.email = a.payload
    },
  },
})

export const syncActions = slice.actions
export default slice.reducer
