import { useEffect, useState } from 'react'
import { useAppDispatch, useAppSelector } from '../hooks'
import { pomodorosToday } from '../lib/analytics'
import { MODE_LABEL, MODES, type Mode } from '../lib/types'
import { SoundBar } from './SoundBar'
import { selectLive, selectNames } from '../store/historySlice'
import { requestStop, stopTimer, toggleTimer } from '../store/thunks'
import { uiActions } from '../store/uiSlice'
import { timerActions } from '../store/timerSlice'
import { Clock } from './Clock'
import { Tape } from './Tape'
import { useSlideIndicator } from '../lib/motion'
import { useInstall } from '../lib/install'

/** Fades the controls after 2.5 s without input during a running session. */
function useQuiet(running: boolean) {
  const [quiet, setQuiet] = useState(false)
  useEffect(() => {
    setQuiet(false)
    if (!running) return
    let t = setTimeout(() => setQuiet(true), 2500)
    const wake = () => {
      setQuiet(false)
      clearTimeout(t)
      t = setTimeout(() => setQuiet(true), 2500)
    }
    const evs = ['pointermove', 'pointerdown', 'keydown', 'focusin', 'touchstart'] as const
    evs.forEach((e) => addEventListener(e, wake))
    return () => {
      clearTimeout(t)
      evs.forEach((e) => removeEventListener(e, wake))
    }
  }, [running])
  return quiet
}

interface Props {
  onStats: () => void
  onSettings: () => void
  miniOpen: boolean
  onMini: () => void
}

export function TimerScreen({ onStats, onSettings, miniOpen, onMini }: Props) {
  const dispatch = useAppDispatch()
  const timer = useAppSelector((s) => s.timer)
  const goal = useAppSelector((s) => s.settings.dailyGoal)
  const items = useAppSelector(selectLive)
  const names = useAppSelector(selectNames)
  const asking = useAppSelector((s) => s.ui.asking)
  const install = useInstall()
  const quiet = useQuiet(timer.status === 'running')
  const today = pomodorosToday(items, Date.now())
  const active = timer.status !== 'idle'

  const status =
    timer.notice || (goal > 0 ? `${today} of ${goal} today` : `${today} pomodoro${today === 1 ? '' : 's'} today`)

  useEffect(() => {
    if (!active) dispatch(uiActions.setAsking(false))
  }, [active, dispatch])

  const pick = (m: Mode) => {
    if (m === timer.mode) return
    if (active && !confirm('Stop this session and switch?')) return
    dispatch(timerActions.setMode(m))
  }

  const modeSlide = useSlideIndicator<HTMLDivElement>(timer.mode)

  const goLabel = { idle: 'Start', running: 'Pause', paused: 'Resume' }[timer.status]

  return (
    <main className={`${quiet ? 'quiet' : ''} soft grid h-full min-h-[560px] grid-rows-[auto_minmax(min-content,1fr)_auto] overflow-x-hidden overflow-y-auto`}>
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2 px-gut pt-[calc(var(--spacing-gut)*.7)]">
        <div className="flex min-w-0 flex-1 basis-64 flex-wrap items-center gap-x-5 gap-y-1 max-sm:basis-full">
          <input
            className="big name-field min-w-0 flex-1 text-ellipsis placeholder:text-current"
            aria-label="Pomodoro name"
            placeholder="Focus"
            list="pomodoro-names"
            value={timer.name}
            maxLength={60}
            autoComplete="off"
            onChange={(e) => dispatch(timerActions.setName(e.target.value))}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
          <datalist id="pomodoro-names">
            {names.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          <p className="shrink-0" role="status" aria-live="polite">
            {status}
          </p>
        </div>
        <nav className="row fade shrink-0 max-sm:w-full max-sm:gap-2 max-sm:[&>button]:flex-1">
          {install.canInstall && <button onClick={install.prompt}>Install app</button>}
          <button onClick={onStats}>Analytics</button>
          <button onClick={onSettings}>Settings</button>
        </nav>
      </header>

      <section className="grid min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(96px,1fr)_auto_auto]" aria-label="Timer">
        <div className="mx-gut mt-3 mb-6 grid min-h-0 max-md:mx-3.5 [&>*]:min-h-0">
          <Clock />
        </div>
        <Tape />
        <SoundBar />
      </section>

      <footer className="foot grid min-h-[52px] grid-cols-[1fr_auto_1fr] items-center gap-5 [&_.row]:h-full px-gut pt-[28px] pb-[calc(var(--spacing-gut)*.7)]">
        <div ref={modeSlide.box} className="row fade max-md:w-full max-md:justify-center" role="group" aria-label="Mode">
          <span ref={modeSlide.ind} className="ind pill" aria-hidden="true" />
          {MODES.map((m) => (
            <button key={m} className="chip seg" aria-pressed={timer.mode === m} onClick={() => pick(m)}>
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
        <div className="row flex-wrap justify-center">
          {asking ? (
            <>
              <button className="go" onClick={() => dispatch(stopTimer(true))}>
                Save time
              </button>
              <button className="chip" onClick={() => dispatch(stopTimer(false))}>
                Discard
              </button>
              <button className="chip" onClick={() => dispatch(uiActions.setAsking(false))}>
                Keep going
              </button>
            </>
          ) : (
            <>
              <button className="go" onClick={() => dispatch(toggleTimer())}>
                {goLabel}
              </button>
              {active && (
                <button className="chip" onClick={() => dispatch(requestStop())}>
                  Stop
                </button>
              )}
              {active && (
                <button className="chip fade" onClick={() => dispatch(timerActions.addTime({ ms: 300_000 }))}>
                  +5 min
                </button>
              )}
            </>
          )}
        </div>
        <div className="row fade justify-end max-md:hidden">
          <button className="chip" aria-pressed={miniOpen} onClick={onMini}>
            Mini timer
          </button>
        </div>
      </footer>
    </main>
  )
}

