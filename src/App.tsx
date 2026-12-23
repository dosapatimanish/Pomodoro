import { gsap } from 'gsap'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { TimerScreen } from './components/TimerScreen'
import { useMini } from './components/useMini'
import { useAppDispatch, useAppSelector, useDisplaySeconds } from './hooks'
import { fmt } from './lib/format'
import { MOTION, tween } from './lib/motion'
import { applyTheme, useAppliedTheme } from './lib/theme'
import { requestStop, toggleTimer } from './store/thunks'

// Secondary screens load on demand, then are prefetched once the browser is idle.
const loadAnalytics = () => import('./components/Analytics').then((m) => ({ default: m.Analytics }))
const loadSettings = () => import('./components/SettingsSheet').then((m) => ({ default: m.SettingsSheet }))
const Analytics = lazy(loadAnalytics)
const SettingsSheet = lazy(loadSettings)

/** Shows the remaining time in the window title. Its own component, so only it re-renders each second. */
function TitleSync() {
  const sec = useDisplaySeconds()
  const active = useAppSelector((s) => s.timer.status !== 'idle')
  const name = useAppSelector((s) => s.timer.name)
  useEffect(() => {
    document.title = active ? `${fmt(sec)} ${name.trim() || 'Focus'} | Pomodoro` : 'Pomodoro'
  }, [sec, active, name])
  return null
}

export default function App() {
  const dispatch = useAppDispatch()
  const theme = useAppliedTheme()
  useLayoutEffect(() => applyTheme(document, theme), [theme])
  const [page, setPage] = useState<'timer' | 'stats'>('timer')
  const [sheet, setSheet] = useState(false)
  const [sheetUsed, setSheetUsed] = useState(false)
  const mini = useMini()

  const timerEl = useRef<HTMLDivElement>(null)
  const statsEl = useRef<HTMLDivElement>(null)
  const [closing, setClosing] = useState(false)

  // Analytics rises from the bottom over the timer, which recedes a little behind it.
  useLayoutEffect(() => {
    if (page !== 'stats' || !statsEl.current) return
    gsap.set(statsEl.current, { yPercent: 100 })
    tween(statsEl.current, { yPercent: 0, ...MOTION.pageIn, overwrite: true })
    tween(timerEl.current, { scale: 0.96, opacity: 0.5, ...MOTION.pageIn, overwrite: true })
  }, [page])

  const openStats = () => setPage('stats')
  const closeStats = () => {
    if (closing || !statsEl.current) return
    setClosing(true)
    tween(timerEl.current, { scale: 1, opacity: 1, ...MOTION.pageOut, overwrite: true, clearProps: 'transform,opacity' })
    tween(statsEl.current, {
      yPercent: 100,
      ...MOTION.pageOut,
      overwrite: true,
      onComplete: () => {
        setPage('timer')
        setClosing(false)
      },
    })
  }

  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 1500))
    idle(() => {
      void loadAnalytics()
      void loadSettings()
    })
  }, [])

  const openSettings = () => {
    setSheetUsed(true)
    setSheet(true)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (sheet || page !== 'timer' || e.ctrlKey || e.metaKey || e.altKey) return
      if (el.closest('input, textarea, select, [contenteditable]')) return
      if (e.code === 'Space' && !el.closest('button, [role=slider]')) {
        e.preventDefault()
        dispatch(toggleTimer())
      }
      if (e.key.toLowerCase() === 's') dispatch(requestStop())
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [dispatch, sheet, page])

  return (
    <>
      <TitleSync />
      <div ref={timerEl} className="h-full" inert={page === 'stats'}>
        <TimerScreen onStats={openStats} onSettings={openSettings} miniOpen={mini.isOpen} onMini={mini.toggle} />
      </div>
      {page === 'stats' && (
        <div ref={statsEl} className="overlay soft" role="dialog" aria-label="Analytics">
          <Suspense fallback={null}>
            <Analytics onBack={closeStats} />
          </Suspense>
        </div>
      )}
      {sheetUsed && (
        <Suspense fallback={null}>
          <SettingsSheet open={sheet} onClose={() => setSheet(false)} />
        </Suspense>
      )}
      {mini.portal}
    </>
  )
}
