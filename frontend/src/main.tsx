/// <reference types="vite/client" />
import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, Check, Menu, Moon, Play, Settings2, Sun, X } from 'lucide-react'
import './base.css'
import './layout.css'
import { Busy, Context, Modal, Tabs, tools } from './ui'
import { publicDemo, pages, reduced, route, type Page } from './lib'
import Home from './Home'
import './studio.css'
import './flow.css'
import {Conversation,AskButton} from './Concierge'
import './brief.css'
const modules = import.meta.glob<{ default: React.ComponentType<{ id: string; active: boolean }> }>(
  './pages/*.tsx',
)
const views = Object.fromEntries(
  Object.entries(modules).map(([file, fn]) => [file.split('/').pop()!.split('.')[0], lazy(fn)]),
)
const steps = [
  'Open your priorities, then ask Roshan AI about a product.',
  'Open a low item and check its stock plan.',
  'Analyse sample sales and choose a month.',
  'Ask who approves an order. Open its source.',
  'Choose a sample problem and run the checks.',
  'Review the prompt and see which answers are still needed.',
]
const demoRoutes = ['home', 'inventory/low', 'analyst/sample0', 'knowledge', 'workflow', 'benchmark']
class Recover extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false }
  static getDerivedStateFromError() {
    return { error: true }
  }
  render() {
    return this.state.error ? (
      <div className="card stack" role="alert">
        This view could not open. Refresh the page to try again.
        <button onClick={() => location.reload()}>Reload app</button>
      </div>
    ) : (
      this.props.children
    )
  }
}
const motion = matchMedia('(prefers-reduced-motion: reduce)')
function App() {
  const [link, select] = useState(() => route(location.hash)),
    [seen, visit] = useState<Record<string, string>>({ [link.page]: link.id || '' })
  const page = link.page,
    [settings, show] = useState(false),
    [open, menu] = useState(false),
    [tour, demo] = useState(false)
  const [dark, theme] = useState(localStorage.roshanAppearance === 'dark'),
    [system, setSystem] = useState(motion.matches),
    [reduce, mute] = useState(localStorage.quiet === 'yes')
  const quiet = reduced(reduce ? 'yes' : '', system)
  const [scene, setScene] = useState(
    localStorage.view ? localStorage.view === '3D' : !quiet && innerWidth > 900,
  )
  const [toast, notify] = useState(''),
    [recent, setRecent] = useState<{ page: Page; label: string }[]>([])
  const record = (page: Page, label: string) =>
    setRecent((old) =>
      [{ page, label }, ...old.filter((o) => o.page !== page || o.label !== label)].slice(0, 4),
    )
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const update = () => {
      const next = route(location.hash)
      menu(false)
      show(false)
      select(next)
      visit((prev) => ({ ...prev, [next.page]: next.id || '' }))
      window.scrollTo(0, 0)
      document.querySelector('main')?.focus({ preventScroll: true })
    }
    const check = () => setSystem(motion.matches)
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) {
        menu(false)
        toggle.current?.focus()
      }
    }
    addEventListener('hashchange', update)
    motion.addEventListener('change', check)
    addEventListener('keydown', esc)
    return () => {
      removeEventListener('hashchange', update)
      motion.removeEventListener('change', check)
      removeEventListener('keydown', esc)
    }
  }, [open])
  useEffect(() => {
    document.documentElement.classList.toggle('light', !dark)
    document.documentElement.classList.toggle('quiet', quiet)
    localStorage.roshanAppearance = dark ? 'dark' : 'light'
    localStorage.quiet = reduce ? 'yes' : 'no'
  }, [dark, quiet, reduce])
  useEffect(() => {
    document.title = tools[pages.indexOf(page)].label + ' · Roshan AI Operations Suite 3.0'
  }, [page])
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => notify(''), 3200)
      return () => clearTimeout(timer)
    }
  }, [toast])
  const step = pages.indexOf(page)
  const toggleScene = (v: boolean) => {
    localStorage.view = v ? '3D' : '2D'
    setScene(v)
  }
  return (
    <Context.Provider value={{ quiet, dark, scene, setScene: toggleScene, notify, recent, record }}>
      <Conversation><a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.querySelector('main')?.focus()
        }}
      >
        Skip to main content
      </a>
      <header className={page === 'home' && link.id === 'explore' ? 'at-home' : ''}>
        <div className="wrap nav">
          <a href="#home" className="brands">
            <img src="/mark.svg" alt="" />
            <span>
              Roshan AI<small>Operations Suite 3.0{publicDemo ? ' · Demo' : ''}</small>
            </span>
          </a>
          <nav className={open ? 'open' : ''} aria-label="Tools">
            {tools.map((t) => (
              <a
                key={t.key}
                href={'#' + t.key}
                aria-current={t.key === page ? 'page' : undefined}
                onClick={() => menu(false)}
                className={t.key === page ? 'active' : ''}
              >
                <t.icon size={17} />
                {t.label}
              </a>
            ))}
          </nav>
          <div className="navtools row"><AskButton/>
            <button
              className="demo" aria-label={tour?"End demo":"Demo"}
              aria-pressed={tour}
              onClick={() => {
                menu(false)
                if (!tour) location.hash = 'home'
                demo(!tour)
              }}
            >
              <Play size={15} />
              <span>{tour ? 'End demo' : 'Demo'}</span>
            </button>
            <button
              className="round theme"
              aria-label="Switch theme"
              title="Switch theme"
              onClick={() => theme(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <button
              className="round"
              aria-label="Settings"
              title="Settings"
              onClick={() => {
                menu(false)
                show(true)
              }}
            >
              <Settings2 />
            </button>
            <button
              ref={toggle}
              aria-label="Menu"
              className="mobile round"
              aria-expanded={open}
              onClick={() => menu(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main
        tabIndex={-1}
        id="main"
        className={page === 'home' ? 'home-layout' : 'wrap content workspace'}
        onClick={() => menu(false)}
      >
        {tour && (
          <aside className="inset row tour">
            <b>Demo · {step + 1}/6</b>
            <span className="grow">{steps[step]}</span>
            {step > 0 && (
              <a className="btn" href={'#' + demoRoutes[step - 1]}>
                Back
              </a>
            )}
            {step === 5 ? (
              <button onClick={() => demo(false)}>Finish</button>
            ) : (
              <a className="btn primary" href={'#' + demoRoutes[step + 1]}>
                Next · {tools[step + 1].label}
                <ArrowRight size={15} />
              </a>
            )}
          </aside>
        )}
        {page === 'home' && (
          <div className="home-body">
            <Recover>
              <Home campus={link.id === 'explore'} />
            </Recover>
          </div>
        )}
        {pages.slice(1).map((key) => {
          const View = views[key]
          return key in seen && View ? (
            <div key={key} hidden={page !== key}>
              <div className={'view content section-' + key}>
                <Recover>
                  <Suspense fallback={<Busy />}>
                    <View id={seen[key]} active={page === key} />
                  </Suspense>
                </Recover>
              </div>
            </div>
          ) : null
        })}
      </main>
      <footer className="wrap">
        <span>Roshan Manufacturing Sdn. Bhd. · Fictional sample company</span>
        <span>{publicDemo ? 'Public demo · Use fictional information only' : 'Local workspace · Decisions stay with you'}</span>
      </footer>
      {toast && (
        <div role="status" className="toast row">
          <Check size={18} />
          {toast}
        </div>
      )}
      {settings && (
        <Modal title="Settings" close={() => show(false)}>
          <div className="row between">
            <b>Appearance</b>
            <Tabs
              options={['Dark', 'Light']}
              label="Appearance"
              value={dark ? 'Dark' : 'Light'}
              set={(v) => theme(v === 'Dark')}
            />
          </div>
          <div className="row between">
            <b>Map and shelves</b>
            <Tabs
              options={['3D', '2D']}
              value={scene ? '3D' : '2D'}
              label="Graphics"
              set={(v) => toggleScene(v === '3D')}
            />
          </div>
          <label className="row">
            <input
              type="checkbox"
              checked={quiet}
              disabled={system}
              onChange={(e) => mute(e.target.checked)}
            />
            Reduce motion
          </label>
          <p>
            {system
              ? 'Your system has reduced motion turned on.'
              : 'Preferences are saved in this browser.'}
          </p>
          <p>
             {publicDemo
              ? 'Fictional data only. Uploads and external AI are off. Temporary comparisons expire after 30 minutes of inactivity or a server restart.'
              : 'Documents and model comparisons are saved on this PC. Spreadsheet analysis stays in local memory. Close your tab to clear the conversation view.'}
          </p>
          <button onClick={()=>{show(false);if(!tour)location.hash='home';demo(!tour)}}>{tour?'Leave guided demo':'Start guided demo'}</button>
          <button className="primary" onClick={() => show(false)}>
            Done
          </button>
        </Modal>
      )}
    </Conversation></Context.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
