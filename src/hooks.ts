import { useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector, type TypedUseSelectorHook } from 'react-redux'
import type { AppDispatch, RootState } from './store'
import { finishSession } from './store/thunks'
import { selectLength } from './store/timerSlice'

export const useAppDispatch: () => AppDispatch = useDispatch
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector

/** Exact seconds on the clock right now, always derived from the end timestamp. */
export function exactSeconds(t: RootState['timer'], lengthSec: number, now: number) {
  if (t.status === 'running' && t.endAt != null) return Math.max(0, (t.endAt - now) / 1000)
  if (t.status === 'paused' && t.pausedMs != null) return t.pausedMs / 1000
  return lengthSec
}

/**
 * Whole seconds to display (rounded up, like a kitchen timer).
 * The store is not touched every second: only this hook's component re-renders, and only when the number changes.
 */
export function useDisplaySeconds() {
  const timer = useAppSelector((s) => s.timer)
  const length = useAppSelector(selectLength)
  const dispatch = useAppDispatch()
  const latest = useRef({ timer, length })
  latest.current = { timer, length }
  const calc = () => Math.ceil(exactSeconds(latest.current.timer, latest.current.length, Date.now()))
  const [sec, setSec] = useState(calc)
  const running = timer.status === 'running'

  useEffect(() => {
    setSec(calc())
    if (!running) return
    const id = setInterval(() => {
      const s = calc()
      setSec(s)
      // Backup for the worker, in case it was suspended.
      if (s <= 0) void dispatch(finishSession())
    }, 200)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timer, length, running, dispatch])

  return sec
}
