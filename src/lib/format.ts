export const MIN_SEC = 5
export const MAX_SEC = 180 * 60

const pad = (n: number) => String(n).padStart(2, '0')

/** Seconds -> "25:00". Past an hour keeps counting minutes ("90:00"). */
export const fmt = (s: number) => {
  const t = Math.max(0, Math.round(s))
  return pad(Math.floor(t / 60)) + ':' + pad(t % 60)
}

/** Short duration for charts: "45m", "1h 05m". */
export const hm = (minutes: number) => {
  const m = Math.round(minutes)
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${pad(m % 60)}m`
}

/** "45" -> 2700, "50:00" -> 3000. Returns null when invalid or outside 0:05 to 180:00. */
export const parseLength = (text: string): number | null => {
  const m = /^(\d{1,3})(?::([0-5]?\d))?$/.exec(text.trim())
  if (!m) return null
  const s = Number(m[1]) * 60 + Number(m[2] ?? 0)
  return s >= MIN_SEC && s <= MAX_SEC ? s : null
}

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
