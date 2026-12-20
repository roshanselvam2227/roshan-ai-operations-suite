import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Coins,
  ArrowRight,
  Boxes,
  ChartNoAxesCombined,
  ChevronDown,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react'
import { day, money, num, type Data } from './lib'
import { useQuery, useShell } from './ui'
import { Warehouse, Vault, label, type Month } from './Crew'

function runLabel(playing: boolean, pos: number, start: string) {
  return playing ? 'Pause' : pos >= 1 ? 'Replay' : pos ? 'Continue' : start
}

function useClock(ms: number, active: boolean) {
  const { quiet } = useShell()
  const [pos, set] = useState(0),
    [playing, play] = useState(false)
  const elapsed = useRef(0)
  function seek(next: number) {
    play(false)
    elapsed.current = next
    set(next)
  }
  function toggle() {
    if (playing) play(false)
    else if (quiet) seek(1)
    else {
      if (elapsed.current >= 1) seek(0)
      play(true)
    }
  }
  useEffect(() => {
    if (!playing || !active || quiet) return
    let frame = 0,
      prev = performance.now()
    const tick = (now: number) => {
      const next = Math.min(1, elapsed.current + Math.min(65, Math.max(0, now - prev)) / ms)
      prev = now
      elapsed.current = next
      set(next)
      if (next >= 1) play(false)
      else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [ms, playing, active, quiet])
  return { pos, playing: playing && !quiet, seek, toggle, quiet }
}
function PlayButton({
  playing,
  label,
  action,
  disabled = false,
}: {
  playing: boolean
  label: string
  action: () => void
  disabled?: boolean
}) {
  return (
    <button className="perform" onClick={action} disabled={disabled}>
      {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
      {label}
    </button>
  )
}
function useGroups(available: number, qty: number, out: boolean, active: boolean, limit = 8) {
  const base = available - (out ? qty : 0),
    total = base + qty
  // Each illustrated group contains at least one whole unit or one sen.
  const trips = qty
    ? Math.min(qty, base ? limit - 1 : limit, Math.max(1, Math.round((limit * qty) / total)))
    : 0
  const fixed = base ? Math.min(base, limit - trips) : 0
  const clock = useClock(Math.max(1350, trips * 1150), active)
  const done = Math.min(trips, Math.floor(clock.pos * trips + (out ? 0 : 0.38)))
  const moved = trips ? Math.round((done * qty) / trips) : 0
  return { ...clock, fixed, trips, done, moved }
}
function StockMovement({ p, active, select }: { p: Data; active: boolean; select?: ReactNode }) {
  const suggested = p.incoming || p.quantity || p.multiple || 1
  const [out, remove] = useState(false),
    [raw, edit] = useState(String(suggested))
  const max = out ? p.available : 999999
  const valid = /^\d+$/.test(raw) && Number(raw) > 0 && Number(raw) <= max
  const qty = valid ? Number(raw) : 0
  const { pos, playing, seek, toggle, quiet, fixed, trips, done, moved } = useGroups(
    p.available,
    qty,
    out,
    active,
  )
  const sign = out ? -1 : 1,
    available = p.available + sign * moved,
    after = p.available + sign * qty
  const change = (v: string) => {
    edit(v)
    seek(0)
  }
  const switchTo = (take: boolean) => {
    if (take !== out) {
      remove(take)
      change(String(take ? Math.min(p.available, p.multiple || 1) : suggested))
    }
  }
  const defaultAmount = qty === suggested && !out
  const note =
    defaultAmount && p.incoming
      ? 'Due ' + day(p.receipt) + ' · if inspection passes'
      : defaultAmount && p.quantity
        ? 'Suggested order · approval needed'
        : out
          ? 'Only available units can leave'
          : 'Custom quantity'
  const complete = pos === 1
  return (
    <div className="sceneBody">
      <div className="sceneCopy">
        {select || <h2>{p.name}</h2>}
        <div className={available >= 10000 ? 'readout long' : 'readout'}>
          <strong data-testid="balance">{num(available)}</strong>
          <span>
            units
            <br />
            {pos ? 'in preview' : 'available'}
          </span>
        </div>
        <div className="worth">
          <b>{money((available * p.cost_sen) / 100)}</b> in available stock
        </div>
        <div className="changeControls">
          <div className="direction" role="group" aria-label="Stock movement">
            <button aria-pressed={!out} onClick={() => switchTo(false)}>
              Add
            </button>
            <button aria-pressed={out} disabled={!p.available} onClick={() => switchTo(true)}>
              Take out
            </button>
          </div>
          <label>
            <input
              aria-label="Units to move"
              type="number"
              inputMode="numeric"
              min="1"
              max={max}
              step="1"
              value={raw}
              aria-invalid={!valid}
              onChange={(e) => change(e.target.value)}
            />{' '}
            units
          </label>
        </div>
        {valid ? (
          <div className="math">
            <span>{note}</span>
            <b>
              {num(p.available)} {out ? '−' : '+'} {num(qty)} = {num(after)} units
            </b>
          </div>
        ) : (
          <p role="alert">Enter a whole number from 1 to {num(max)}.</p>
        )}
        <div className="flowButtons">
          <PlayButton
            disabled={!valid}
            playing={playing}
            action={toggle}
            label={
              quiet ? 'Show result' : runLabel(playing, pos, out ? 'Preview removal' : 'Preview delivery')
            }
          />
          <button
            className="rewind"
            aria-label="Reset preview"
            title="Reset preview"
            onClick={() => {
              remove(false)
              change(String(suggested))
            }}
          >
            <RotateCcw size={18} />
          </button>
          {select && (
            <a href={'#inventory/' + p.code}>
              Stock plan <ArrowRight size={16} />
            </a>
          )}
        </div>
      </div>
      <div className="sceneFigure">
        <Warehouse bin={p.bin_location} fixed={fixed} trips={trips} progress={pos} out={out} done={done} />
        <div className="scrub">
          <span>
            {out ? 'Out' : 'In'} · {num(moved)} / {num(qty)}
          </span>
          <input
            type="range"
            aria-label="Preview progress"
            aria-valuetext={num(moved) + ' of ' + num(qty) + ' units'}
            min="0"
            max="1000"
            value={Math.round(pos * 1000)}
            disabled={!valid}
            onChange={(e) => seek(Number(e.target.value) / 1000)}
          />
          <span>{Math.round(pos * 100)}%</span>
        </div>
        <div className="sceneFoot" role="status">
          {complete ? (
            <b>
              {num(after)} units · {money((after * p.cost_sen) / 100)} · Preview only
            </b>
          ) : (
            'Each amber box represents a group of units. Stock stays unchanged.'
          )}
        </div>
      </div>
    </div>
  )
}
export function ProductPreview({ p, active }: { p: Data; active: boolean }) {
  return (
    <section className="motionBoard mini">
      <div className="boardTop">
        <h2>Try a stock change</h2>
        <span>Preview only · No records change</span>
      </div>
      <StockMovement key={p.code} p={p} active={active} />
    </section>
  )
}
function InventoryFlow() {
  const { item: d, pending } = useQuery('inventory')
  const [code, pick] = useState('')
  if (!d) return pending
  const rows: Data[] = d.items
  const p = rows.find((r) => r.code === code) ?? rows.find((r) => r.low && r.incoming) ?? rows[0]
  if (!p) return <p>No products found.</p>
  return (
    <StockMovement
      key={p.code}
      p={p}
      active
      select={
        <div className="productPick">
          <label>
            <span>
              {p.code} · {p.status}
            </span>
            <b>
              {p.name} <ChevronDown size={21} />
            </b>
            <select aria-label="Choose product" value={p.code} onChange={(e) => pick(e.target.value)}>
              {rows.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.code} · {r.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      }
    />
  )
}

function Sales({
  months,
  active = true,
  home = false,
}: {
  months: Month[]
  active?: boolean
  home?: boolean
}) {
  const [index, select] = useState(months.length - 1)
  const [running, play] = useState(false)
  const { quiet } = useShell()
  const playing = running && !quiet
  useEffect(() => {
    if (!playing || !active) return
    const timer = setTimeout(() => {
      if (index + 1 < months.length) select(index + 1)
      else play(false)
    }, 1550)
    return () => clearTimeout(timer)
  }, [index, months.length, playing, active])
  function choose(i: number) {
    play(false)
    select(i)
  }
  const m = months[index],
    prior = months[index - 1]
  const total = months.slice(0, index + 1).reduce((s, row) => s + row.sen, 0)
  const delta = prior ? m.sen - prior.sen : 0
  return (
    <div className="sceneBody">
      <div className="sceneCopy">
        <div className="period">{label(m, true)} · Sales revenue</div>
        <div className="monthly" key={m.month}>
          <span>RM</span> {money(m.sen / 100).slice(3)}
        </div>
        <div className="worth">
          {m.units != null && <b>{num(m.units)} units sold</b>}{' '}
          {prior
            ? delta === 0
              ? 'Same revenue as the previous month'
              : money(Math.abs(delta) / 100) + (delta > 0 ? ' more' : ' less') + ' than ' + label(prior)
            : 'First month shown'}
        </div>
        <div className="runningTotal">
          <span>
            Total from {label(months[0])} through {label(m)}
          </span>
          <b data-testid="revenue">{money(total / 100)}</b>
        </div>
        <div className="flowButtons">
          {months.length > 1 && (
            <PlayButton
              playing={playing}
              action={() => {
                if (quiet) choose((index + 1) % months.length)
                else {
                  if (!playing && index === months.length - 1) select(0)
                  play(!playing)
                }
              }}
              label={
                quiet
                  ? 'Next month'
                  : playing
                    ? 'Pause'
                    : index === months.length - 1
                      ? 'Play sales'
                      : 'Continue'
              }
            />
          )}
          {home && (
            <a href="#analyst/sample0">
              Explore sales <ArrowRight size={16} />
            </a>
          )}
        </div>
      </div>
      <div className="sceneFigure">
        <Vault months={months} index={index} playing={playing} choose={choose} />
        <div className="sceneFoot">Choose a stack to see that month’s sales. Height shows revenue.</div>
      </div>
    </div>
  )
}
export function ChartPlayback({ points, active }: { points: [string, number][]; active: boolean }) {
  const [open, show] = useState(false)
  if (
    !points.length ||
    points.length > 6 ||
    points.some(([m, v]) => !/^\d{4}-\d{2}$/.test(m) || !Number.isFinite(v) || v <= 0)
  )
    return null
  const months = points.map(([month, v]) => ({ month, sen: Math.round(v * 100) }))
  return (
    <>
      <button aria-expanded={open} onClick={() => show(!open)}>
        {open ? 'Close sales playback' : 'Watch monthly sales'}
      </button>
      {open && (
        <section className="motionBoard revenue inlineSales">
          <Sales months={months} active={active} />
        </section>
      )}
    </>
  )
}
// All arithmetic is in integer sen. Practice values never leave this view.
function sen(text: string) {
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(text)) return -1
  const [ringgit, digits = ''] = text.split('.')
  return 100 * Number(ringgit) + Number(digits.padEnd(2, '0'))
}
const rm = (n: number) => money(n / 100)
function CashPractice() {
  const [start, setStart] = useState('0'),
    [amount, setAmount] = useState(''),
    [out, spend] = useState(false)
  const base = sen(start),
    qty = sen(amount),
    sign = out ? -1 : 1
  const error =
    base < 0
      ? 'Enter a starting balance from RM 0 to RM 999,999.99.'
      : qty < 1
        ? 'Enter a positive amount with up to two decimal places.'
        : out && qty > base
          ? 'You can take out up to ' + rm(base) + '.'
          : base + sign * qty > 99999999
            ? 'Keep the result below RM 1 million.'
            : ''
  const change = error ? 0 : qty,
    final = Math.max(0, base) + sign * change
  const { pos, playing, seek, toggle, quiet, fixed, trips, done, moved } = useGroups(
    Math.max(0, base),
    change,
    out,
    true,
    4,
  )
  const total = rm(Math.max(0, base) + sign * moved)
  const reset = () => {
    setStart('0')
    setAmount('')
    spend(false)
    seek(0)
  }
  return (
    <div className="sceneBody">
      <div className="sceneCopy">
        <div className="period">Practice with money</div>
        <div className="monthly" data-testid="amount">
          {base < 0 ? '—' : total}
        </div>
        <div className="cashInputs">
          <label>
            Start with (RM)
            <input
              className="cashInput"
              inputMode="decimal"
              value={start}
              onChange={(e) => {
                seek(0)
                setStart(e.target.value)
              }}
            />
          </label>
          <label>
            Amount (RM)
            <input
              className="cashInput"
              inputMode="decimal"
              value={amount}
              placeholder="0.00"
              onChange={(e) => {
                seek(0)
                setAmount(e.target.value)
              }}
            />
          </label>
        </div>
        <div className="changeControls">
          <div className="direction" role="group" aria-label="Money movement">
            <button
              aria-pressed={!out}
              onClick={() => {
                spend(false)
                seek(0)
              }}
            >
              Add
            </button>
            <button
              aria-pressed={out}
              onClick={() => {
                spend(true)
                seek(0)
              }}
            >
              Take out
            </button>
          </div>
        </div>
        {error ? (
          amount || base < 0 ? (
            <p role="alert">{error}</p>
          ) : (
            <p>Enter an amount to try a transfer.</p>
          )
        ) : (
          <div className="math">
            <b>
              {rm(base)} {out ? '−' : '+'} {rm(change)} = {rm(final)}
            </b>
          </div>
        )}
        <div className="flowButtons">
          <PlayButton
            disabled={!!error}
            playing={playing}
            action={toggle}
            label={quiet ? 'Show result' : runLabel(playing, pos, out ? 'Move money out' : 'Move money in')}
          />
          <button className="rewind" aria-label="Reset money" onClick={reset}>
            <RotateCcw size={18} />
          </button>
          {pos === 1 && (
            <button
              onClick={() => {
                setStart((final / 100).toFixed(2))
                setAmount('')
                seek(0)
              }}
            >
              Use result
            </button>
          )}
        </div>
      </div>
      <div className="sceneFigure">
        <Warehouse bin="money" fixed={fixed} trips={trips} progress={pos} out={out} done={done} />
        <div className="scrub">
          <span>
            {out ? 'Out' : 'In'} · {rm(moved)}
          </span>
          <input
            aria-label="Money progress"
            aria-valuetext={rm(moved) + ' of ' + rm(change)}
            type="range"
            min="0"
            max="1000"
            value={Math.round(pos * 1000)}
            disabled={!!error}
            onChange={(e) => seek(Number(e.target.value) / 1000)}
          />
          <span>{Math.round(pos * 100)}%</span>
        </div>
        <div className="sceneFoot" role="status">
          {pos === 1
            ? 'Practice balance · ' + total
            : 'Coins show groups of ringgit and sen. No money moves in real life.'}
        </div>
      </div>
    </div>
  )
}
export function Studio({ data }: { data?: Data }) {
  const [mode, switchMode] = useState('stock')
  const sales = mode === 'sales',
    cash = mode === 'cash'
  return (
    <section
      className={'motionBoard ' + (sales ? 'revenue' : cash ? 'cash' : '')}
      aria-label="Explore company figures"
    >
      <div className="boardTop">
        <div role="group" aria-label="Explore the numbers" className="chooser">
          <button aria-pressed={mode === 'stock'} onClick={() => switchMode('stock')}>
            <Boxes size={17} />
            Inventory
          </button>
          <button aria-pressed={sales} onClick={() => switchMode('sales')}>
            <ChartNoAxesCombined size={17} />
            Sales
          </button>
          <button aria-pressed={cash} onClick={() => switchMode('cash')}>
            <Coins size={17} />
            Money
          </button>
        </div>
        <span>{sales ? 'Recorded sales' : 'Preview only · No records change'}</span>
      </div>
      <div key={mode} className="changeScene">
        {cash ? (
          <CashPractice />
        ) : sales ? (
          data?.monthly?.length ? (
            <Sales months={data.monthly} home />
          ) : (
            <p>Monthly sales are unavailable. Check the company snapshot below.</p>
          )
        ) : (
          <InventoryFlow />
        )}
      </div>
    </section>
  )
}
