import { useMemo, useState } from 'react'
import { useAppDispatch, useAppSelector } from '../hooks'
import { lastDays, lastWeeks, streaks, todayStats, totalsByName, type Range } from '../lib/analytics'
import { hm } from '../lib/format'
import { selectLive } from '../store/historySlice'
import { useSlideIndicator } from '../lib/motion'
import { deleteRecord, renameRecord } from '../store/thunks'

const dayLabel = (back: number, now: number, o: Intl.DateTimeFormatOptions) => {
  const d = new Date(now)
  d.setDate(d.getDate() - back)
  return d.toLocaleDateString('en', o)
}

function Tabs<T extends string | number>({ items, value, onPick, label }: { items: [T, string][]; value: T; onPick: (v: T) => void; label: string }) {
  const slide = useSlideIndicator<HTMLDivElement>(value, true)
  return (
    <div ref={slide.box} className="row" role="group" aria-label={label}>
      <span ref={slide.ind} className="ind line" aria-hidden="true" />
      {items.map(([k, t]) => (
        <button key={String(k)} className="tab" aria-pressed={k === value} onClick={() => onPick(k)}>
          {t}
        </button>
      ))}
    </div>
  )
}

function RenameInput({ id, name }: { id: string; name: string }) {
  const dispatch = useAppDispatch()
  return (
    <input
      key={name}
      aria-label="Pomodoro name"
      defaultValue={name}
      maxLength={60}
      onBlur={(e) => e.target.value.trim() !== name && dispatch(renameRecord(id, e.target.value))}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  )
}

export function Analytics({ onBack }: { onBack: () => void }) {
  const dispatch = useAppDispatch()
  const items = useAppSelector(selectLive)
  const [span, setSpan] = useState<'7' | '28'>('7')
  const [range, setRange] = useState<Range>(7)
  const [shown, setShown] = useState(30)
  const now = useMemo(() => Date.now(), [items])

  const today = todayStats(items, now)
  const { current, longest } = streaks(items, now)
  const cols =
    span === '7'
      ? lastDays(items, now).map((d) => ({ label: d.daysBack ? dayLabel(d.daysBack, now, { weekday: 'short' }) : 'Today', minutes: d.minutes }))
      : lastWeeks(items, now).map((w) => ({ label: w.weeksBack ? dayLabel(w.weeksBack * 7 + 6, now, { day: 'numeric', month: 'short' }) : 'This week', minutes: w.minutes }))
  const max = Math.max(1, ...cols.map((c) => c.minutes))
  const byName = totalsByName(items, now, range)
  const sorted = [...items].sort((a, b) => b.startedAt - a.startedAt)

  return (
    <main className="px-gut pt-[calc(var(--spacing-gut)*.7)] pb-18">
      <header className="flex items-start justify-between gap-6">
        <p className="big">Analytics</p>
        <button className="chip ghost" onClick={onBack}>
          Back to timer
        </button>
      </header>

      <div className="lead">
        <div>
          <strong>{hm(today.minutes)}</strong>
        </div>
        <ul className="big grid list-none gap-1 p-0">
          <li>
            {today.count} pomodoro{today.count === 1 ? '' : 's'} today
          </li>
          <li>{current} day streak</li>
          <li>Longest streak {longest} days</li>
        </ul>
      </div>

      <section className="block">
        <div className="head">
          <h2 className="big">{span === '7' ? 'Last 7 days' : 'Last 4 weeks'}</h2>
          <Tabs label="Chart range" value={span} onPick={setSpan} items={[['7', '7 days'], ['28', '4 weeks']]} />
        </div>
        <div className="bars" key={span}>
          {cols.map((c) => (
            <div key={c.label}>
              <span>
                <b>{c.minutes ? hm(c.minutes) : '0'}</b>
                <u style={{ height: `${(c.minutes / max) * 86}%` }} />
              </span>
              <small className="text-[15px]">{c.label}</small>
            </div>
          ))}
        </div>
      </section>

      <section className="block">
        <div className="head">
          <h2 className="big">Time by name</h2>
          <Tabs<Range> label="Totals range" value={range} onPick={setRange} items={[[1, 'Today'], [7, '7 days'], [28, '4 weeks'], ['all', 'All time']]} />
        </div>
        <div className="names">
          {byName.length === 0 && <p>Nothing recorded in this range.</p>}
          {byName.map((n) => (
            <div key={n.name}>
              <b>{n.name}</b>
              <span>
                {hm(n.minutes)}, {n.count} session{n.count === 1 ? '' : 's'}
              </span>
              <u key={`${range}-${n.name}`} style={{ width: `${(n.minutes / byName[0].minutes) * 100}%` }} />
            </div>
          ))}
        </div>
      </section>

      <section className="block">
        <div className="head">
          <h2 className="big">Past pomodoros</h2>
          <p>Click a name to rename it.</p>
        </div>
        {sorted.length === 0 && <p>No pomodoros yet. Finish a focus session and it shows up here.</p>}
        <ul className="log">
          {sorted.slice(0, shown).map((r) => (
            <li key={r.id}>
              <RenameInput id={r.id} name={r.name} />
              <span>{new Date(r.startedAt).toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
              <span>
                {Math.round(r.lengthSec / 60)} min{r.partial ? ' partial' : ''}
              </span>
              <button onClick={() => confirm(`Delete "${r.name}"?`) && dispatch(deleteRecord(r.id))}>Delete</button>
            </li>
          ))}
        </ul>
        {sorted.length > shown && (
          <button className="link mt-4" onClick={() => setShown(shown + 30)}>
            Show more ({sorted.length - shown} left)
          </button>
        )}
      </section>
    </main>
  )
}

