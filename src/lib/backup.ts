import type { SettingsState } from '../store/settingsSlice'
import { SOUND_LABEL, type SessionRecord } from './types'

export interface BackupFile {
  app: 'pomodoro'
  version: 1
  sessions: SessionRecord[]
  settings: SettingsState
}

export const makeBackup = (sessions: SessionRecord[], settings: SettingsState): BackupFile => ({
  app: 'pomodoro',
  version: 1,
  sessions,
  settings,
})

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isStr = (v: unknown): v is string => typeof v === 'string'

function validSession(r: unknown): r is SessionRecord {
  if (!r || typeof r !== 'object') return false
  const x = r as Record<string, unknown>
  return (
    isStr(x.id) && x.id.length > 0 && isStr(x.name) && isNum(x.startedAt) && isNum(x.endedAt) &&
    isNum(x.lengthSec) && x.lengthSec > 0 && isNum(x.updatedAt) &&
    (x.partial === undefined || typeof x.partial === 'boolean') &&
    (x.deleted === undefined || typeof x.deleted === 'boolean')
  )
}

function validSettings(s: unknown): s is SettingsState {
  if (!s || typeof s !== 'object') return false
  const x = s as Record<string, unknown>
  const l = x.lengths as Record<string, unknown> | undefined
  return (
    !!l && [l.focus, l.short, l.long].every((n) => isNum(n) && n >= 5 && n <= 10800) &&
    Array.isArray(x.presets) &&
    x.presets.every((p) => p && isStr(p.id) && isStr(p.name) && isNum(p.focus) && isNum(p.short)) &&
    Object.keys(SOUND_LABEL).includes(x.sound as string) &&
    isNum(x.soundVolume) && isNum(x.chimeVolume) && isNum(x.dailyGoal)
  )
}

/** Returns the parsed backup, or an error message. Nothing is changed here. */
export function parseBackup(text: string): { ok: true; data: BackupFile } | { ok: false; error: string } {
  let v: unknown
  try {
    v = JSON.parse(text)
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' }
  }
  const x = v as Partial<BackupFile> | null
  if (!x || x.app !== 'pomodoro' || x.version !== 1) return { ok: false, error: 'This is not a Pomodoro export file.' }
  if (!Array.isArray(x.sessions) || !x.sessions.every(validSession)) return { ok: false, error: 'The session list has invalid entries.' }
  if (!validSettings(x.settings)) return { ok: false, error: 'The settings in this file are invalid.' }
  return { ok: true, data: x as BackupFile }
}
