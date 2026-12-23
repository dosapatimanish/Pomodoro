import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAppDispatch } from '../hooks'
import { timerActions } from '../store/timerSlice'
import { MiniView } from './MiniView'

interface PipApi {
  requestWindow(o: { width: number; height: number }): Promise<Window>
}
const pip = () => (window as unknown as { documentPictureInPicture?: PipApi }).documentPictureInPicture

/** Copies the app's styles into the mini window so the same Tailwind classes work there. */
function copyStyles(target: Window) {
  document.querySelectorAll('link[rel="stylesheet"], style').forEach((n) => target.document.head.appendChild(n.cloneNode(true)))
  target.document.title = 'Pomodoro mini timer'
}

/** Floating mini timer: Document Picture-in-Picture when available, otherwise a plain popup. */
export function useMini() {
  const dispatch = useAppDispatch()
  const [win, setWin] = useState<Window | null>(null)

  const close = useCallback(() => {
    win?.close()
    setWin(null)
  }, [win])

  const open = useCallback(async () => {
    let w: Window | null = null
    const api = pip()
    if (api) {
      try {
        w = await api.requestWindow({ width: 320, height: 230 })
      } catch {
        w = null
      }
    } else {
      w = window.open('', 'pomodoro-mini', 'popup=yes,width=320,height=230')
      if (w) dispatch(timerActions.setNotice('This browser cannot keep the mini timer on top of other windows.'))
    }
    if (!w) {
      dispatch(timerActions.setNotice('The mini timer window was blocked.'))
      return
    }
    copyStyles(w)
    w.document.body.className = 'h-full'
    w.document.documentElement.style.height = '100%'
    w.addEventListener('pagehide', () => setWin(null))
    setWin(w)
  }, [dispatch])

  useEffect(() => {
    // Closing the main window closes the mini timer; the session itself is unaffected.
    const h = () => win?.close()
    addEventListener('pagehide', h)
    return () => removeEventListener('pagehide', h)
  }, [win])

  const portal = win ? createPortal(<MiniView />, win.document.body) : null
  return { isOpen: !!win, toggle: () => (win ? close() : void open()), portal }
}
