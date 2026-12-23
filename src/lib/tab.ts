/** Stable id of this window. Survives reloads of the same tab. */
function makeId() {
  try {
    const k = 'pomo.tab'
    let v = sessionStorage.getItem(k)
    if (!v) {
      v = crypto.randomUUID()
      sessionStorage.setItem(k, v)
    }
    return v
  } catch {
    return crypto.randomUUID()
  }
}
export const TAB_ID = makeId()
