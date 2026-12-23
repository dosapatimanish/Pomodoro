import { useAppDispatch, useAppSelector } from '../hooks'
import { SOUND_KINDS, SOUND_LABEL, type SoundKind } from '../lib/types'
import { settingsActions } from '../store/settingsSlice'
import { useSlideIndicator } from '../lib/motion'

/** Focus sounds, one button each. Loudness follows the system volume. */
export function SoundBar() {
  const dispatch = useAppDispatch()
  const sound = useAppSelector((s) => s.settings.sound)
  const slide = useSlideIndicator<HTMLDivElement>(sound, true)
  const options: [SoundKind, string][] = [['off', 'No sound'], ...SOUND_KINDS.map((k): [SoundKind, string] => [k, SOUND_LABEL[k]])]

  return (
    <div ref={slide.box} className="sounds fade px-gut" role="group" aria-label="Focus sound">
      <span ref={slide.ind} className="ind line" aria-hidden="true" />
      {options.map(([k, label]) => (
        <button key={k} className="tab" aria-pressed={sound === k} onClick={() => dispatch(settingsActions.setSound(k))}>
          {label}
        </button>
      ))}
    </div>
  )
}
