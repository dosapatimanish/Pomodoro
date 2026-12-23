import { useEffect, useRef, useState } from 'react'
import { useAppDispatch, useAppSelector, useDisplaySeconds } from '../hooks'
import { fmt, parseLength } from '../lib/format'
import { timerActions } from '../store/timerSlice'

/** The time. Fills its container, with a fixed-width slot per digit so nothing shifts. */
export function Clock({ editable = true }: { editable?: boolean }) {
  const sec = useDisplaySeconds()
  const dispatch = useAppDispatch()
  const status = useAppSelector((s) => s.timer.status)
  const endedCount = useAppSelector((s) => s.timer.endedCount)
  const startCount = useRef(endedCount)
  const [editing, setEditing] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const part = useRef<'min' | 'sec'>('sec')
  const t = fmt(sec)

  useEffect(() => {
    const el = input.current
    if (editing && el) {
      el.focus()
      // Caret goes where you clicked: end of the minutes, or end of the seconds.
      const colon = el.value.indexOf(':')
      const pos = part.current === 'min' && colon >= 0 ? colon : el.value.length
      el.setSelectionRange(pos, pos)
    }
  }, [editing])
  useEffect(() => {
    if (status !== 'idle') setEditing(false)
  }, [status])

  const commit = (save: boolean) => {
    if (!editing) return
    const text = (input.current?.value ?? '').trim()
    setEditing(false)
    const s = parseLength(text)
    if (!save || !text) dispatch(timerActions.setNotice(''))
    else if (s) {
      dispatch(timerActions.setOverride(s))
      dispatch(timerActions.setNotice(''))
    } else dispatch(timerActions.setNotice('Enter a length from 0:05 to 180:00.'))
  }

  return (
    <div className="clock min-h-0" style={{ ['--w' as string]: t.length > 5 ? 2.96 : 2.42 }}>
      {editing ? (
        <input
          ref={input}
          className="time time-edit"
          defaultValue={t}
          autoComplete="off"
          maxLength={6}
          inputMode="numeric"
          aria-label="Session length in minutes, or minutes and seconds"
          onBlur={() => commit(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit(true)
            if (e.key === 'Escape') commit(false)
          }}
        />
      ) : (
        <button
          key={endedCount}
          className={`time time-btn ${endedCount !== startCount.current ? 'pulse' : ''}`}
          disabled={!editable || status !== 'idle'}
          aria-label={status === 'idle' ? `Length ${t}. Edit` : `${t} left`}
          onClick={(e) => {
            const c = e.currentTarget.querySelector('i.c')?.getBoundingClientRect()
            part.current = c && e.clientX < c.left + c.width / 2 ? 'min' : 'sec'
            setEditing(true)
          }}
        >
          {[...t].map((c, i) => (
            <i key={i} className={c === ':' ? 'c' : ''}>
              {c}
            </i>
          ))}
        </button>
      )}
    </div>
  )
}
