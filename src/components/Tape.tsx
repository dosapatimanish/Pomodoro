import { gsap } from 'gsap'
import { useEffect, useMemo, useRef } from 'react'
import { exactSeconds, useAppDispatch, useAppSelector } from '../hooks'
import { clamp, fmt } from '../lib/format'
import { reduced } from '../lib/motion'
import { selectLength, timerActions } from '../store/timerSlice'

const PPM = () => (typeof innerWidth !== 'undefined' && innerWidth < 760 ? 11 : 16)

/** Sliding minute scale. Drag or use the keyboard to set the length while stopped; it slides toward 0 while running. */
export function Tape() {
  const dispatch = useAppDispatch()
  const timer = useAppSelector((s) => s.timer)
  const length = useAppSelector(selectLength)
  const ppm = useMemo(PPM, [])
  const g = useRef<SVGGElement>(null)
  const latest = useRef({ timer, length })
  latest.current = { timer, length }
  const drag = useRef<{ x: number; m: number } | null>(null)
  const idle = timer.status === 'idle'

  // Shown position = true position + a leftover that eases to 0. Any jump (new length, mode switch,
  // +5 min, drag) feeds the leftover, so the strip glides instead of snapping. No React state involved.
  const lag = useRef({ v: 0 })
  const lastRaw = useRef<number | null>(null)
  const dragging = useRef(false)

  useEffect(() => {
    let raf = 0
    const raw = () => {
      const { timer: t, length: l } = latest.current
      return -(exactSeconds(t, l, Date.now()) / 60) * ppm
    }
    const draw = () => {
      const r = raw()
      lastRaw.current = r
      g.current?.setAttribute('transform', `translate(${r + lag.current.v} 0)`)
    }
    const now = raw()
    if (lastRaw.current !== null && Math.abs(lastRaw.current - now) > 0.5 && !reduced()) {
      lag.current.v += lastRaw.current - now
      gsap.to(lag.current, {
        v: 0,
        duration: dragging.current ? 0.22 : 0.7,
        ease: dragging.current ? 'power2.out' : 'power3.out',
        overwrite: true,
        onUpdate: draw,
      })
    } else if (lastRaw.current === null) lag.current.v = 0
    draw()
    if (timer.status !== 'running') return () => {}
    const frame = () => {
      draw()
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [timer, length, ppm])

  const marks = useMemo(
    () =>
      Array.from({ length: 181 }, (_, i) => {
        const five = i % 5 === 0
        return (
          <g key={i}>
            <rect x={i * ppm - 1} width={2} height={five ? 34 : 18} />
            {five && (
              <text x={i * ppm} y={74} textAnchor="middle">
                {i}
              </text>
            )}
          </g>
        )
      }),
    [ppm],
  )

  const set = (minutes: number) => dispatch(timerActions.setOverride(clamp(Math.round(minutes), 1, 180) * 60))
  const exact = exactSeconds(timer, length, Date.now())

  return (
    <div
      className="tape"
      role="slider"
      tabIndex={0}
      aria-label="Session length in minutes"
      aria-valuemin={1}
      aria-valuemax={180}
      aria-valuenow={Math.round(exact / 60)}
      aria-valuetext={fmt(Math.ceil(exact))}
      aria-disabled={!idle}
      onPointerDown={(e) => {
        if (!idle) return
        dragging.current = true
        drag.current = { x: e.clientX, m: length / 60 }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (drag.current) set(drag.current.m - (e.clientX - drag.current.x) / ppm)
      }}
      onPointerUp={() => (drag.current = null, dragging.current = false)}
      onPointerCancel={() => (drag.current = null, dragging.current = false)}
      onKeyDown={(e) => {
        const d = ({ ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 } as Record<string, number>)[e.key]
        if (!d || !idle) return
        e.preventDefault()
        set(Math.round(length / 60) + d)
      }}
    >
      <svg width={1} aria-hidden="true">
        <g ref={g} transform="translate(0 0)">
          {marks}
        </g>
      </svg>
    </div>
  )
}
