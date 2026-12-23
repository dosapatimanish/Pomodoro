import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { clamp, MAX_SEC, MIN_SEC } from '../lib/format'
import type { ThemeId } from '../lib/theme'
import type { Mode, SoundKind } from '../lib/types'

export interface Preset {
  id: string
  name: string
  focus: number
  short: number
}

export interface SettingsState {
  /** Storage version. 2: main-screen edits no longer change saved lengths, so older saved lengths are reset once. */
  v?: number
  lengths: Record<Mode, number>
  presets: Preset[]
  sound: SoundKind
  soundVolume: number
  chimeVolume: number
  dailyGoal: number
  /** Mini timer look: 'default' matches the app, 'calm' is muted and distraction free. */
  miniTheme?: 'default' | 'calm'
  /** App colours. Missing in older saved settings, which means 'rose'. */
  theme?: ThemeId
}

export const DEFAULT_LENGTHS: Record<Mode, number> = { focus: 1500, short: 300, long: 900 }

export const initialSettings = (): SettingsState => ({
  lengths: { ...DEFAULT_LENGTHS },
  presets: [
    { id: 'p1', name: '25 / 5', focus: 1500, short: 300 },
    { id: 'p2', name: '45 / 10', focus: 2700, short: 600 },
    { id: 'p3', name: '50 / 10', focus: 3000, short: 600 },
  ],
  sound: 'off',
  soundVolume: 0.4,
  chimeVolume: 0.7,
  dailyGoal: 8,
  v: 2,
})

const slice = createSlice({
  name: 'settings',
  initialState: initialSettings(),
  reducers: {
    hydrate: (_s, a: PayloadAction<SettingsState>) => ({ ...a.payload, v: 2 }),
    setLength: (s, a: PayloadAction<{ mode: Mode; sec: number }>) => {
      s.lengths[a.payload.mode] = clamp(Math.round(a.payload.sec), MIN_SEC, MAX_SEC)
    },
    restoreDefaults: (s) => {
      s.lengths = { ...DEFAULT_LENGTHS }
    },
    applyPreset: (s, a: PayloadAction<string>) => {
      const p = s.presets.find((x) => x.id === a.payload)
      if (p) {
        s.lengths.focus = p.focus
        s.lengths.short = p.short
      }
    },
    addPreset: (s, a: PayloadAction<string>) => {
      const f = Math.round(s.lengths.focus / 60)
      const b = Math.round(s.lengths.short / 60)
      s.presets.push({ id: a.payload, name: `${f} / ${b}`, focus: s.lengths.focus, short: s.lengths.short })
    },
    renamePreset: (s, a: PayloadAction<{ id: string; name: string }>) => {
      const p = s.presets.find((x) => x.id === a.payload.id)
      if (p) p.name = a.payload.name.trim() || p.name
    },
    deletePreset: (s, a: PayloadAction<string>) => {
      s.presets = s.presets.filter((x) => x.id !== a.payload)
    },
    setSound: (s, a: PayloadAction<SoundKind>) => {
      s.sound = a.payload
    },
    setSoundVolume: (s, a: PayloadAction<number>) => {
      s.soundVolume = clamp(a.payload, 0, 1)
    },
    setChimeVolume: (s, a: PayloadAction<number>) => {
      s.chimeVolume = clamp(a.payload, 0, 1)
    },
    setTheme: (s, a: PayloadAction<ThemeId>) => {
      s.theme = a.payload
    },
    setMiniTheme: (s, a: PayloadAction<'default' | 'calm'>) => {
      s.miniTheme = a.payload
    },
    setDailyGoal: (s, a: PayloadAction<number>) => {
      s.dailyGoal = clamp(Math.round(a.payload) || 0, 0, 50)
    },
    resetSettings: () => initialSettings(),
  },
})

export const settingsActions = slice.actions
export default slice.reducer
