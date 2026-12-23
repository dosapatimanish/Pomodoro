import { useEffect, useState } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
}

export interface InstallApi {
  canInstall: boolean
  installed: boolean
  prompt: () => void
}

/** Offers the install prompt when the browser allows it, and hides it once installed. */
export function useInstall(): InstallApi {
  const [evt, setEvt] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(() => matchMedia('(display-mode: standalone)').matches)
  useEffect(() => {
    const before = (e: Event) => {
      e.preventDefault()
      setEvt(e as BeforeInstallPromptEvent)
    }
    const done = () => {
      setInstalled(true)
      setEvt(null)
    }
    addEventListener('beforeinstallprompt', before)
    addEventListener('appinstalled', done)
    return () => {
      removeEventListener('beforeinstallprompt', before)
      removeEventListener('appinstalled', done)
    }
  }, [])
  return {
    canInstall: !!evt && !installed,
    installed,
    prompt: () => {
      void evt?.prompt()
      setEvt(null)
    },
  }
}
