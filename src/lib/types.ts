export type Mode = 'focus' | 'short' | 'long'
export const MODES: Mode[] = ['focus', 'short', 'long']
export const MODE_LABEL: Record<Mode, string> = { focus: 'Focus', short: 'Short break', long: 'Long break' }

export type SoundKind = 'off' | 'white' | 'pink' | 'brown' | 'rain' | 'ocean' | 'wind' | 'stream' | 'fan'
export const SOUND_LABEL: Record<SoundKind, string> = {
  off: 'Off',
  white: 'White noise',
  pink: 'Pink noise',
  brown: 'Brown noise',
  rain: 'Rain',
  ocean: 'Ocean',
  wind: 'Wind',
  stream: 'Stream',
  fan: 'Fan',
}
export const SOUND_KINDS = (Object.keys(SOUND_LABEL) as SoundKind[]).filter((k) => k !== 'off')

/** One completed (or saved partial) focus session. Deleted entries stay as tombstones for sync. */
export interface SessionRecord {
  id: string
  name: string
  startedAt: number
  endedAt: number
  lengthSec: number
  partial?: boolean
  updatedAt: number
  deleted?: boolean
}
