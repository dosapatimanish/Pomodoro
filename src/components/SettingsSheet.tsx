import { gsap } from 'gsap'
import { useEffect, useRef, useState } from 'react'
import { useAppDispatch, useAppSelector } from '../hooks'
import { MOTION, tween } from '../lib/motion'
import { CLIENT_ID } from '../lib/drive'
import { fmt, parseLength } from '../lib/format'
import { THEMES } from '../lib/theme'
import { MODE_LABEL, MODES } from '../lib/types'
import { settingsActions } from '../store/settingsSlice'
import { connectDrive, disconnectDrive, syncNow } from '../store/thunks'

const SYNC_TEXT = {
  disconnected: 'Not connected. Your pomodoros are saved on this PC.',
  synced: 'Synced.',
  waiting: 'Waiting to sync.',
  syncing: 'Syncing.',
  reconnect: 'Sign-in expired. Your pomodoros are still saved on this PC.',
  failed: 'Sync failed.',
} as const

function LengthField({ mode }: { mode: (typeof MODES)[number] }) {
  const dispatch = useAppDispatch()
  const sec = useAppSelector((s) => s.settings.lengths[mode])
  const [bad, setBad] = useState(false)
  return (
    <label>
      {MODE_LABEL[mode]}
      <span className="flex items-center gap-3">
        {bad && <span className="text-[14px]">0:05 to 180:00</span>}
        <input
          key={sec}
          type="text"
          inputMode="numeric"
          aria-label={`${MODE_LABEL[mode]} length`}
          defaultValue={fmt(sec)}
          onBlur={(e) => {
            const s = parseLength(e.target.value)
            setBad(!s)
            if (s) dispatch(settingsActions.setLength({ mode, sec: s }))
            else e.target.value = fmt(sec)
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </span>
    </label>
  )
}

export function SettingsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const dispatch = useAppDispatch()
  const s = useAppSelector((x) => x.settings)
  const sync = useAppSelector((x) => x.sync)
  const [editPresets, setEditPresets] = useState(false)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open) {
      if (!d.open) {
        d.showModal()
        gsap.set(d, { xPercent: 100 })
      }
      tween(d, { xPercent: 0, ...MOTION.panelIn, overwrite: true })
    } else if (d.open) {
      tween(d, { xPercent: 100, ...MOTION.panelOut, overwrite: true, onComplete: () => d.open && d.close() })
    }
  }, [open])

  useEffect(() => {
    const d = ref.current
    return () => {
      if (d) gsap.killTweensOf(d)
    }
  }, [])

  const connected = sync.status !== 'disconnected'

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label="Settings"
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === ref.current && e.clientX < ref.current.getBoundingClientRect().left && onClose()}
    >
      <div className="row justify-between">
        <p className="big">Settings</p>
        <button onClick={onClose}>Close</button>
      </div>

      <h3>Length</h3>
      {MODES.map((m) => (
        <LengthField key={m} mode={m} />
      ))}
      <div className="wrap" aria-label="Presets">
        {s.presets.map((p) => (
          <button key={p.id} className="link" onClick={() => dispatch(settingsActions.applyPreset(p.id))}>
            {p.name}
          </button>
        ))}
        <button className="link" onClick={() => setEditPresets(!editPresets)} aria-expanded={editPresets}>
          {editPresets ? 'Done' : 'Edit presets'}
        </button>
      </div>
      {editPresets && (
        <div className="mt-2">
          {s.presets.map((p) => (
            <label key={p.id}>
              <input
                type="text"
                className="!w-full !text-left !text-[18px]"
                aria-label="Preset name"
                defaultValue={p.name}
                onBlur={(e) => dispatch(settingsActions.renamePreset({ id: p.id, name: e.target.value }))}
              />
              <button className="link" onClick={() => dispatch(settingsActions.deletePreset(p.id))}>
                Delete
              </button>
            </label>
          ))}
          <button className="link" onClick={() => dispatch(settingsActions.addPreset(crypto.randomUUID()))}>
            Save current lengths as preset
          </button>
        </div>
      )}
      <button className="link" onClick={() => dispatch(settingsActions.restoreDefaults())}>
        Restore defaults
      </button>

      <h3>Daily goal</h3>
      <label>
        Pomodoros per day (0 is off)
        <input
          type="text"
          inputMode="numeric"
          aria-label="Daily goal"
          defaultValue={s.dailyGoal}
          onBlur={(e) => dispatch(settingsActions.setDailyGoal(Number(e.target.value)))}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </label>

      <h3>Theme</h3>
      <div className="themes" role="group" aria-label="Theme">
        {THEMES.map((t) => (
          <button key={t.id} className="theme-opt" aria-pressed={(s.theme ?? 'rose') === t.id} onClick={() => dispatch(settingsActions.setTheme(t.id))}>
            <span className="swatch" style={{ background: t.paper, borderColor: t.accent }} aria-hidden="true" />
            {t.label}
          </button>
        ))}
      </div>

      <h3>Mini timer</h3>
      <label>
        Calm theme (muted, no highlights)
        <input
          type="checkbox"
          className="size-5"
          checked={s.miniTheme === 'calm'}
          onChange={(e) => dispatch(settingsActions.setMiniTheme(e.target.checked ? 'calm' : 'default'))}
        />
      </label>

      <h3>Chime</h3>
      <label>
        Chime volume
        <input type="range" min={0} max={100} value={Math.round(s.chimeVolume * 100)} onChange={(e) => dispatch(settingsActions.setChimeVolume(+e.target.value / 100))} />
      </label>

      <h3>Google Drive</h3>
      <p className="mb-3.5" role="status">
        {SYNC_TEXT[sync.status]} {sync.error}
      </p>
      {connected && sync.email && <p className="mb-3.5">Account: {sync.email}</p>}
      {!CLIENT_ID && (
        <p className="mb-3.5">Google Drive is off because no client ID is set. Set VITE_GOOGLE_CLIENT_ID and rebuild; see the README.</p>
      )}
      <div className="wrap">
        {(sync.status === 'disconnected' || sync.status === 'reconnect' || sync.status === 'failed') && (
          <button className="solid" disabled={!CLIENT_ID} onClick={() => dispatch(connectDrive())}>
            {sync.status === 'reconnect' ? 'Reconnect' : 'Connect Google Drive'}
          </button>
        )}
        {connected && sync.status !== 'reconnect' && (
          <button className="link" onClick={() => dispatch(syncNow())}>
            Sync now
          </button>
        )}
        {connected && (
          <button className="link" onClick={() => dispatch(disconnectDrive())}>
            Disconnect
          </button>
        )}
      </div>
    </dialog>
  )
}
