import { useAppDispatch, useAppSelector } from '../hooks'
import { MODE_LABEL } from '../lib/types'
import { requestStop, stopTimer, toggleTimer } from '../store/thunks'
import { Clock } from './Clock'

/** Content of the mini timer window. Same store and same React app, shown through a portal. */
export function MiniView() {
  const dispatch = useAppDispatch()
  const { name, mode, status } = useAppSelector((s) => s.timer)
  const asking = useAppSelector((s) => s.ui.asking)
  const calm = useAppSelector((s) => s.settings.miniTheme === 'calm')
  const label = { idle: 'Start', running: 'Pause', paused: 'Resume' }[status]
  return (
    <div className={`mini soft ${calm ? 'calm' : ''}`}>
      <div className="tile tile-clock grid min-h-0 [&>*]:min-h-0">
        <Clock editable={false} />
      </div>
      <div className="tile tile-info">
        <p className="truncate font-semibold">{name.trim() || 'Focus'}</p>
        <p className="text-[14px] opacity-80">{MODE_LABEL[mode]}</p>
      </div>
      <div className="tile tile-act row justify-between">
        {asking ? (
          <>
            <button className="link font-bold" onClick={() => dispatch(stopTimer(true))}>
              Save time
            </button>
            <button className="link" onClick={() => dispatch(stopTimer(false))}>
              Discard
            </button>
          </>
        ) : (
          <>
            <button className="link font-bold" onClick={() => dispatch(toggleTimer())}>
              {label}
            </button>
            {status !== 'idle' && (
              <button className="link" onClick={() => dispatch(requestStop())}>
                Stop
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
