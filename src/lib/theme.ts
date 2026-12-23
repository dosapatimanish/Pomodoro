import { useEffect, useState } from 'react'
import { useAppSelector } from '../hooks'

export type ThemeId = 'system' | 'rose' | 'light' | 'dark' | 'sage' | 'ocean'
export type AppliedTheme = Exclude<ThemeId, 'system'>

/** `paper` and `accent` only paint the swatch in settings; the real colours live in index.css. */
export const THEMES: { id: ThemeId; label: string; paper: string; accent: string }[] = [
  { id: 'system', label: 'System', paper: 'linear-gradient(90deg,#f4f1ec 50%,#1e1b1a 50%)', accent: '#b5443f' },
  { id: 'rose', label: 'Rose', paper: '#e7c6c2', accent: '#b5443f' },
  { id: 'light', label: 'Light', paper: '#f4f1ec', accent: '#b5443f' },
  { id: 'dark', label: 'Dark', paper: '#1e1b1a', accent: '#e0675f' },
  { id: 'sage', label: 'Sage', paper: '#cfdcc9', accent: '#4f7a55' },
  { id: 'ocean', label: 'Ocean', paper: '#c9d8e4', accent: '#3f6f9a' },
]

const BAR: Record<AppliedTheme, string> = {
  rose: '#e7c6c2', light: '#f4f1ec', dark: '#1e1b1a', sage: '#cfdcc9', ocean: '#c9d8e4',
}

const query = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null)

/** The theme to paint: resolves "system" with the OS light/dark preference and follows changes. */
export function useAppliedTheme(): AppliedTheme {
  const chosen = useAppSelector((s) => s.settings.theme ?? 'rose')
  const [dark, setDark] = useState(() => query()?.matches ?? false)
  useEffect(() => {
    const q = query()
    if (!q || chosen !== 'system') return
    const on = () => setDark(q.matches)
    on()
    q.addEventListener('change', on)
    return () => q.removeEventListener('change', on)
  }, [chosen])
  return chosen === 'system' ? (dark ? 'dark' : 'light') : chosen
}

/** Puts the theme on a document's <html>. The mini timer lives in its own window, so it calls this too. */
export function applyTheme(doc: Document, theme: AppliedTheme) {
  doc.documentElement.dataset.theme = theme
  doc.querySelector('meta[name=theme-color]')?.setAttribute('content', BAR[theme])
}
