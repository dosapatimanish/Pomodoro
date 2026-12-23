import { gsap } from 'gsap'
import { useEffect, useLayoutEffect, useRef } from 'react'

/** True when the user asked the OS for less motion. Animations then jump to their end state. */
export const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Durations and eases. Arrivals ease out, exits ease in and run a little shorter, moves between rest points ease both ways. */
export const MOTION = {
  slide: { duration: 0.5, ease: 'power3.inOut' },
  panelIn: { duration: 0.6, ease: 'power3.out' },
  panelOut: { duration: 0.42, ease: 'power2.in' },
  pageIn: { duration: 0.7, ease: 'power3.out' },
  pageOut: { duration: 0.5, ease: 'power2.in' },
} as const

export const tween = (target: gsap.TweenTarget, vars: gsap.TweenVars) =>
  gsap.to(target, reduced() ? { ...vars, duration: 0, delay: 0 } : vars)

/**
 * Moves one shared indicator under whichever child has aria-pressed=true.
 * `underline` gives a 3px line at the bottom of the active child; otherwise it fills the child (a pill).
 */
export function useSlideIndicator<T extends HTMLElement>(active: unknown, underline = false) {
  const box = useRef<T>(null)
  const ind = useRef<HTMLSpanElement>(null)
  const first = useRef(true)

  const place = (animate: boolean) => {
    const b = box.current
    const i = ind.current
    if (!b || !i) return
    const on = b.querySelector<HTMLElement>('[aria-pressed=true]')
    if (!on) {
      gsap.set(i, { autoAlpha: 0 })
      return
    }
    const vars = {
      x: on.offsetLeft,
      y: on.offsetTop + (underline ? on.offsetHeight - 3 : 0),
      width: on.offsetWidth,
      height: underline ? 3 : on.offsetHeight,
      autoAlpha: 1,
    }
    if (animate && !reduced()) gsap.to(i, { ...vars, ...MOTION.slide, overwrite: true })
    else {
      gsap.killTweensOf(i)
      gsap.set(i, vars)
    }
  }

  useLayoutEffect(() => {
    place(!first.current)
    first.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])

  useEffect(() => {
    const b = box.current
    if (!b || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => place(false))
    ro.observe(b)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return { box, ind }
}

/**
 * Press feedback for every button, in one place. Anticipation: it squashes in fast on press;
 * follow-through: it springs back with a small overshoot on release. Pill buttons also grow a hair on hover.
 */
export function installButtonMotion() {
  if (typeof document === 'undefined') return () => {}
  const hoverable = matchMedia('(hover: hover)').matches
  const pick = (e: Event) => {
    const b = (e.target as Element | null)?.closest?.('button')
    return b && !b.disabled && !b.matches('.time-btn') ? (b as HTMLButtonElement) : null
  }
  const pill = (b: HTMLElement) => b.matches('.go, .chip, .solid')
  const down = (e: PointerEvent) => {
    const b = pick(e)
    if (b) tween(b, { scale: pill(b) ? 0.93 : 0.96, duration: 0.12, ease: 'power2.out', overwrite: 'auto' })
  }
  const release = (e: Event) => {
    const b = pick(e)
    if (!b) return
    const rest = hoverable && pill(b) && b.matches(':hover') ? 1.04 : 1
    tween(b, { scale: rest, duration: 0.6, ease: 'elastic.out(1, 0.45)', overwrite: 'auto' })
  }
  const enter = (e: PointerEvent) => {
    const b = pick(e)
    if (b && hoverable && pill(b) && e.pointerType === 'mouse') tween(b, { scale: 1.04, duration: 0.35, ease: 'power3.out', overwrite: 'auto' })
  }
  const leave = (e: PointerEvent) => {
    const b = pick(e)
    if (b && !b.contains((e as PointerEvent).relatedTarget as Node | null)) tween(b, { scale: 1, duration: 0.4, ease: 'power3.out', overwrite: 'auto' })
  }
  document.addEventListener('pointerdown', down, true)
  document.addEventListener('pointerup', release, true)
  document.addEventListener('pointercancel', release, true)
  document.addEventListener('pointerover', enter, true)
  document.addEventListener('pointerout', leave, true)
  return () => {
    document.removeEventListener('pointerdown', down, true)
    document.removeEventListener('pointerup', release, true)
    document.removeEventListener('pointercancel', release, true)
    document.removeEventListener('pointerover', enter, true)
    document.removeEventListener('pointerout', leave, true)
  }
}
