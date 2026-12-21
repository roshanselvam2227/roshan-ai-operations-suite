import { publicDemo } from './lib'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import {
  Truck,
  ArrowRight,
  ArrowUpRight,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Database,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { Busy, Modal, Status, Tabs, Tile, tools, useQuery, useShell } from './ui'
import { advise, day, money, num, type Data } from './lib'
import './world.css'
import {Briefing,Assistant} from './Concierge'
import { Studio } from './Flow'
const World = lazy(() => import('./World'))
const Journey = lazy(() => import('./Journey'))
const steps = tools.slice(1)
const titles = [
  ['Your stock,', 'at a glance'],
  ['See the story', 'in your data'],
  ['Answers,', 'with sources'],
  ['From problem', 'to plan'],
  ['Compare', 'AI answers'],
]
const places = ['Warehouse', 'Data office', 'Library', 'Freight terminal', 'Test laboratory']
const hints = [
  'Check what’s running low and see when to reorder.',
  publicDemo ? 'Explore six months of sales and compare sample products.' : 'Explore six months of sales or upload your own spreadsheet.',
  'Ask a question and open the exact passage behind the answer.',
  'Bring stock, sales and procedures together in one review.',
  'Give real replies the same test. Rate them side by side.',
]

export function MapView({ items, low, focus }: { focus?: string; items?: Data[]; low?: number }) {
  const { scene, setScene } = useShell()
  return (
    <section className="card map">
      <div className="row between">
        <h2>{items ? 'Warehouse shelves' : 'Roshan Manufacturing'}</h2>
        <Tabs
          label="Map view"
          options={['3D', '2D']}
          value={scene ? '3D' : '2D'}
          set={(v) => setScene(v === '3D')}
        />
      </div>
      {scene ? (
        <Suspense fallback={<Busy>Opening 3D view…</Busy>}>
          <World focus={focus} items={items} low={low} />
        </Suspense>
      ) : items ? (
        <div className="bins">
          {items.map((i) => (
            <a className={i.code===focus?'chosenBin':''} href={'#inventory/' + i.code} key={i.code}>
              <b>{i.code}</b>
              <Status tone={i.low ? 'amber' : i.risk ? 'red' : i.excess ? 'violet' : 'green'}>
                {i.status}
              </Status>
            </a>
          ))}
        </div>
      ) : (
        <div className="map2">
          <img src="/campus.svg" alt="Illustration of the Roshan factory, warehouse and offices" />
        </div>
      )}
      <div className="row between small muted">
        <span>
          {scene ? 'Drag to turn · Select a ' + (items ? 'shelf' : 'building') : 'Illustrated layout'}
        </span>
        {items ? '! Risk · ↓ Low or due · ↑ Excess' : 'Illustration · Fictional sample data'}
      </div>
    </section>
  )
}

function Help({ close }: { close: () => void }) {
  const [goal, set] = useState('')
  const pick = advise(goal)
  const list = pick ? steps.filter((t) => t.key === pick) : steps
  return (
    <Modal title="Help me choose" close={close}>
      <div className="askLight">
        <Sparkles />
        <input
          autoFocus
          aria-label="Describe your goal"
          placeholder="What would you like to do today?"
          value={goal}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (pick && e.key === 'Enter') {
              location.hash = pick
              close()
            }
          }}
        />
      </div>
      <p aria-live="polite">
        {pick
          ? 'Try this tool'
          : goal
            ? 'Choose the task that fits best.'
            : 'Type a few words or choose below.'}
      </p>
      {list.map((t) => (
        <a className={'task ' + t.tone} key={t.key} href={'#' + t.key} onClick={close}>
          <Tile name={t.key} />
          <div className="grow">
            <strong>{t.name}</strong>
            <p>{t.sub}</p>
          </div>
          <ChevronRight size={18} />
        </a>
      ))}
    </Modal>
  )
}
function DeliveryNote() {
  const { item } = useQuery('inventory')
  const p = item?.items.find((r:Data) => r.low && r.incoming) || item?.items.find((r:Data) => r.incoming)
  if (!p) return null
  return <a className="routeCargo" href={'#inventory/'+p.code}>
    <b>Simulated load · {p.code} · {num(p.incoming)} units</b>
    {p.name} → Bin {p.bin_location}
    <small>Due {day(p.receipt)}. Inspect before adding to the {num(p.available)} available. View timeline →</small>
  </a>
}
function Tour({ data }: { data?: Data }) {
  const { scene, setScene, dark, quiet } = useShell()
  const [ride, drive] = useState<'off' | 'play' | 'pause'>('off')
  const [step, set] = useState(0),
    [auto, play] = useState(false),
    [help, show] = useState(false)
  const [zoom, scale] = useState(1),
    [reset, restore] = useState(0)
  const [ready, rendered] = useState(false),
    [bad, unavailable] = useState(false)
  const reel = useRef<HTMLDivElement>(null),
    frame = useRef<HTMLDivElement>(null),
    pin = useRef<HTMLAnchorElement>(null)
  const [desktop, wide] = useState(innerWidth > 960 && innerHeight >= 590)
  const shown = useCallback(() => rendered(true), []),
    fail = useCallback(() => unavailable(true), [])
  const long = desktop && !quiet
  const jump = useCallback(
    (index: number, user = true) => {
      if (user) {
        play(false)
        drive('off')
      }
      const next = (index + 5) % 5
      if (long && reel.current && frame.current) {
        const top = scrollY + reel.current.getBoundingClientRect().top
        window.scrollTo({
          top: top + ((reel.current.offsetHeight - frame.current.offsetHeight) * next) / 4,
          behavior: 'instant',
        })
      }
      set(next)
    },
    [long],
  )
  useEffect(() => {
    const width = () => wide(innerWidth > 960 && innerHeight >= 590)
    const scroll = () => {
      if (!frame.current || !reel.current) return
      const rect = reel.current.getBoundingClientRect()
      if (rect.bottom < innerHeight * 0.8) {
        play(false)
        drive('off')
      }
      if (long) {
        const travel = reel.current.offsetHeight - frame.current.offsetHeight
        if (travel > 1) set(Math.max(0, Math.min(4, Math.round((-rect.top / travel) * 4))))
      }
    }
    const key = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') {
        drive('off')
        play(false)
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') play(false)
      if (frame.current && frame.current.getBoundingClientRect().bottom > innerHeight * 0.7) {
        if (e.key === 'ArrowRight') jump(step + 1)
        if (e.key === 'ArrowLeft') jump(step - 1)
      }
    }
    const stop = () => {
      play(false)
      drive('off')
    }
    window.addEventListener('scroll', scroll, { passive: true })
    window.addEventListener('wheel', stop, { passive: true })
    window.addEventListener('resize', width)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('scroll', scroll)
      window.removeEventListener('wheel', stop)
      window.removeEventListener('resize', width)
      window.removeEventListener('keydown', key)
    }
  }, [jump, long, step])
  useEffect(() => {
    if (!auto || quiet) return
    const timer = setTimeout(() => {
      if (!document.hidden && !help) jump(step + 1, false)
      else play(false)
    }, 5900)
    return () => clearTimeout(timer)
  }, [auto, step, jump, quiet, help])
  useEffect(() => {
    if (quiet || !scene || bad) {
      play(false)
      drive('off')
    }
  }, [quiet, scene, bad])
  useEffect(() => {
    scale(1)
    restore((v) => v + 1)
    if (pin.current && !scene) {
      pin.current.removeAttribute('style')
    }
  }, [step, scene])
  useEffect(() => {
    if (!scene) {
      rendered(false)
      unavailable(false)
      return
    }
    try {
      const gl = document.createElement('canvas').getContext('webgl2')
      if (!gl) fail()
      else gl.getExtension('WEBGL_lose_context')?.loseContext()
    } catch {
      fail()
    }
  }, [scene, fail])
  const arrive = useCallback(
    (n: number, end: boolean) => {
      if (end) {
        drive('pause')
      }
      jump(n, false)
    },
    [jump],
  )
  const follow = () => {
    play(false)
    scale(1)
    restore((v) => v + 1)
    if (step === 4) jump(0, false)
    drive('play')
  }
  const tool = steps[step]
  const mark = [
    data ? data.low + ' low stock' : 'View stock',
    data ? num(data.units) + ' units sold' : 'Sales data',
    'Open library',
    'Plan purchases',
    'Manual tests',
  ][step]
  const touch = useRef(0)
  return (
    <>
      <div ref={reel} className={'reel ' + (long ? 'scrolling' : '')}>
        <section
          ref={frame}
          className={'frame zone' + step + (ride === 'off' ? '' : ' driving')}
          aria-label="Explore Roshan Manufacturing"
        >
          <div
            className={'panorama ' + (ready && scene && !bad ? 'ready' : '')}
            onPointerDown={() => play(false)}
            onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
            onTouchEnd={(e) => {
              const d = touch.current - e.changedTouches[0].clientX
              if (!scene && Math.abs(d) > 52) jump(step + Math.sign(d))
            }}
          >
            {(!scene || !ready || bad) && (
              <div className="map2 postcard" key={step}>
                <img
                  alt={places[step] + ' at Roshan Manufacturing'}
                  src={'/scenes/' + (dark ? 'night' : 'day') + step + '.jpg'}
                />
              </div>
            )}
            {scene && !bad && (
              <Suspense fallback={null}>
                <Journey {...{ step, zoom, reset, pin, shown, fail, ride, arrive }} />
              </Suspense>
            )}
            <div className="mist" />
            <a
              ref={pin}
              href={'#' + tool.key}
              aria-label={'Open ' + places[step]}
              className={'pin pointer ' + tool.tone}
            >
              <i />
              {mark}
              <ArrowUpRight size={15} />
            </a>
          </div>
          <div className="hero-copy" hidden={ride !== 'off'}>
            <div className="place">
              <a className="goDesk" href="#home">
                ← Overview
              </a>
              <span>0{step + 1} / 05</span>
              {places[step]}
            </div>
            <div key={step} className="story" aria-live="polite">
              <h1>
                {titles[step][0]} <br />
                {titles[step][1]}
                <em>.</em>
              </h1>
              <p>{hints[step]}</p>
            </div>
            <div className="hero-ops">
              <a className="go" href={'#' + tool.key}>
                <span>{tool.name}</span>
                <ArrowRight size={20} />
              </a>
              <button
                className="askBtn"
                onClick={() => {
                  show(true)
                  play(false)
                }}
              >
                <Sparkles size={17} />
                Help me choose
              </button>
            </div>
          </div>
          {ride !== 'off' && (
            <div className="rider">
              <span>
                <Truck size={17} />
                Roshan Express
              </span>
              <strong aria-live="polite">{places[step]}</strong>
              <small>Illustrated route · {step + 1} of 5</small>
              {(step===0||step===3)&&<DeliveryNote/>}
              <div className="row">
                {ride === 'pause' && step === 4 ? (
                  <button onClick={follow}>Replay</button>
                ) : (
                  <button onClick={() => drive(ride === 'play' ? 'pause' : 'play')}>
                    {ride === 'play' ? (
                      <>
                        <Pause size={15} />
                        Pause ride
                      </>
                    ) : (
                      <>
                        <Play size={15} />
                        Continue
                      </>
                    )}
                  </button>
                )}
                <button onClick={() => drive('off')}>Exit ride</button>
              </div>
            </div>
          )}
          <div className="map-controls">
            {scene && bad ? (
              <button onClick={() => setScene(false)}>Use 2D</button>
            ) : (
              <>
                <Tabs
                  options={['3D', '2D']}
                  label="Map view"
                  value={scene ? '3D' : '2D'}
                  set={(s) => setScene(s === '3D')}
                />
                {scene && ride === 'off' && (
                  <div className="camera">
                    <button
                      aria-label="Zoom in"
                      disabled={zoom >= 1.48}
                      title="Zoom in"
                      onClick={() => scale((v) => Math.min(1.48, v + 0.24))}
                    >
                      <ZoomIn />
                    </button>
                    <button
                      aria-label="Zoom out"
                      disabled={zoom <= 0.78}
                      title="Zoom out"
                      onClick={() => scale((v) => Math.max(0.78, v - 0.24))}
                    >
                      <ZoomOut />
                    </button>
                    <button
                      aria-label="Reset view"
                      title="Reset view"
                      onClick={() => {
                        restore((v) => v + 1)
                        scale(1)
                      }}
                    >
                      <RotateCcw />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
          {bad && scene && (
            <small role="status" className="gl-error">
              3D is unavailable. Showing the still view.
            </small>
          )}
          <div className="controls">
            <div className="pilot">
              <div className="pager">
                <button aria-label="Previous stop" onClick={() => jump(step - 1)}>
                  <ChevronLeft />
                </button>
                {!quiet && ride === 'off' && (
                  <button
                    className="play"
                    aria-label={auto ? 'Pause tour' : 'Play tour'}
                    title={auto ? 'Pause tour' : 'Play tour'}
                    onClick={() => play(!auto)}
                  >
                    {auto ? (
                      <Pause size={16} fill="currentColor" />
                    ) : (
                      <Play size={16} fill="currentColor" />
                    )}
                  </button>
                )}
                <button aria-label="Next stop" onClick={() => jump(step + 1)}>
                  <ChevronRight />
                </button>
              </div>
              {scene && !bad && !quiet && ready && ride === 'off' && (
                <button className="follow" onClick={follow}>
                  <Truck size={17} />
                  Follow lorry
                </button>
              )}
            </div>
            <div className="orbit" role="group" aria-label="Campus stops">
              {steps.map((t, i) => (
                <button
                  key={t.key}
                  aria-label={'Explore ' + places[i]}
                  title={'Explore ' + places[i]}
                  className={t.tone}
                  aria-pressed={i === step}
                  onClick={() => jump(i)}
                >
                  <span className="planet">
                    <Tile name={t.key} />
                    {auto && step === i && (
                      <svg className="timer" viewBox="0 0 60 60">
                        <circle cx="30" cy="30" r="28" />
                      </svg>
                    )}
                  </span>
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
            <button
              className="skipHero"
              onClick={() => {
                play(false)
                drive('off')
                document.getElementById('brief')?.scrollIntoView({ behavior: 'instant' })
                document.getElementById('brief')?.focus({ preventScroll: true })
              }}
            >
              Company snapshot <ArrowDown size={17} />
            </button>
          </div>
          <div className="footnote">
            <span>Roshan Manufacturing · Fictional sample</span>
            <span>
              {long ? 'Scroll to travel · ' : ''}
              {scene && !bad ? 'Drag to rotate' : 'Illustrated view'}
            </span>
          </div>
        </section>
      </div>
      {help && <Help close={() => show(false)} />}
    </>
  )
}
function Ring({
  label,
  part,
  total,
  color,
  href,
}: {
  label: string
  part: number
  total: number
  color: string
  href: string
}) {
  const value = total ? (part * 100) / total : 0
  return (
    <a className={'gauge ' + color} href={href}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="42" />
        <circle pathLength={100} cx="50" cy="50" r="42" strokeDasharray={value + ' 100'} />
      </svg>
      <span>
        <b>{num(value, 2)}%</b>
        {label}
      </span>
    </a>
  )
}
function Desk({ d }: { d?: Data }) {
  const [help, show] = useState(false)
  return (
    <div className="wrap desk">
      <Briefing/>
      <Assistant/>
      <div className="deskTools">
        <h2>What would you like to do?</h2>
        <button onClick={() => document.getElementById('brief')?.focus()}>
          Company snapshot <ArrowDown size={16} />
        </button>
      </div>
      <Shortcuts />
      <div className="deskTools exploreRow">
        <h2>Explore Roshan</h2><div className="row">
        <a href="#inventory/shelves" className="btn">Warehouse scenarios</a>
        <a href="#home/explore" className="btn"><Truck size={17}/>Explore campus</a>
        <button onClick={()=>show(true)}><Sparkles size={17}/>Help me choose</button>
        </div>
      </div>
      <Studio data={d} />
      {help && <Help close={() => show(false)} />}
    </div>
  )
}
function Shortcuts() {
  return (
    <div className="shortcuts">
      {steps.map((t) => (
        <a key={t.key} href={'#' + t.key} className={'task ' + t.tone}>
          <Tile name={t.key} />
          <strong>{t.name}</strong>
          <ChevronRight size={18} />
        </a>
      ))}
    </div>
  )
}
export default function Home({ campus }: { campus: boolean }) {
  const { item: d, pending } = useQuery('overview'),
    { recent } = useShell()
  useEffect(() => {
    const box = document.getElementById('brief')!
    const observer = new IntersectionObserver(([v]) => box.classList.toggle('inview', v.isIntersecting))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])
  return (
    <>
      {campus ? <Tour data={d} /> : <Desk d={d} />}
      <div className="wrap content summary" id="brief" tabIndex={-1}>
        <div className="toolbar">
          <h2>Company snapshot</h2>
          <button onClick={() => window.scrollTo({ top: 0, behavior: 'instant' })}>
            {campus ? 'Back to campus ↑' : 'Back to top ↑'}
          </button>
        </div>
        {pending}
        {d && (
          <>
            <p>
              Stock on {day(d.date)} · Sales from {day(d.start)} to {day(d.end)}
            </p>
            <div className="numbers">
              <a href="#inventory/low" aria-label="Review low stock products" className="stockAlert">
                <span>{d.low} low stock</span>
                <b>Review products</b>
                <ArrowUpRight />
              </a>
              <a href="#inventory">
                <span>Stock value</span>
                <b>{money(d.value)}</b>
              </a>
              <a href="#analyst/sample0">
                <span>Sales revenue</span>
                <b>{money(d.sales)}</b>
              </a>
              <a href="#analyst/sample3">
                <span>Suppliers</span>
                <b>{d.suppliers}</b>
              </a>
            </div>
            <div className="card insight">
              <Ring
                label="At or above safety stock"
                part={d.count - d.low}
                total={d.count}
                color="green"
                href="#inventory"
              />
              <Ring
                label="Below safety stock"
                part={d.low}
                total={d.count}
                color="amber"
                href="#inventory/low"
              />
              <a href="#analyst/sample0">
                <b>{num(d.units)}</b>Units sold
              </a>
            </div>
          </>
        )}
        {campus && (
          <>
            <h2>What would you like to do today?</h2>
            <Shortcuts />
          </>
        )}
        <div className="grid2">
          <section className="card stack">
            <h2>Explore sample data</h2>
            <div className="row">
              {['Demand & sales', 'Inventory', 'Products', 'Suppliers'].map((v, i) => (
                <a className="btn" key={v} href={'#analyst/sample' + i}>
                  <Database size={16} />
                  {v}
                </a>
              ))}
            </div>
          </section>
          <section className="card stack">
            <h2>Recent activity</h2>
            {recent.length ? (
              recent.map((v, i) => (
                <a key={i} href={'#' + v.page}>
                  {tools.find((t) => t.key === v.page)?.label} · {v.label}
                </a>
              ))
            ) : (
              <p>Your analyses and report downloads appear here during this visit.</p>
            )}
          </section>
        </div>
      </div>
    </>
  )
}
