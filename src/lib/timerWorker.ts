// Dedicated worker: fires the end-of-session signal on time even when the window is minimized.
// It compares against the wall clock, so a slow or paused tick cannot make it late.
let end = 0
let id = ''
let iv: ReturnType<typeof setInterval> | undefined

self.onmessage = (e: MessageEvent<{ type: 'schedule'; endAt: number; id: string } | { type: 'cancel' }>) => {
  clearInterval(iv)
  if (e.data.type === 'cancel') return
  end = e.data.endAt
  id = e.data.id
  iv = setInterval(() => {
    if (Date.now() >= end) {
      clearInterval(iv)
      self.postMessage({ type: 'end', id })
    }
  }, 250)
}
