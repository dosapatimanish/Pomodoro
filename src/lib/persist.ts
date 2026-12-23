import { initialSettings, type SettingsState } from '../store/settingsSlice'
import { initialTimer, type TimerState } from '../store/timerSlice'

export const TIMER_KEY = 'pomo.timer'
export const SETTINGS_KEY = 'pomo.settings'
export const DRIVE_KEY = 'pomo.drive'
export const DRIVE_EMAIL_KEY = 'pomo.driveEmail'

function read<T extends object>(key: string, base: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return base
    const v = JSON.parse(raw)
    return v && typeof v === 'object' ? { ...base, ...v } : base
  } catch {
    return base
  }
}

export const readTimer = (): TimerState => read(TIMER_KEY, initialTimer())
export const readSettings = (): SettingsState => {
  const s = read(SETTINGS_KEY, initialSettings())
  const base = initialSettings()
  // One-time reset: earlier versions saved quick edits (like 0:10) as the mode's length.
  const lengths = s.v === 2 ? { ...base.lengths, ...s.lengths } : base.lengths
  return { ...s, lengths, v: 2 }
}

/** Writes only when the value changed. Returns true when it wrote. */
export function write(key: string, value: unknown): boolean {
  try {
    const next = JSON.stringify(value)
    if (localStorage.getItem(key) === next) return false
    localStorage.setItem(key, next)
    return true
  } catch {
    return false
  }
}
