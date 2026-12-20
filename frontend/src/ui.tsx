import { useEffect, useRef, useState, createContext, useContext, type ReactNode } from 'react'
import {
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  UploadCloud,
  Search,
  X,
  Box,
  BarChart3,
  BookOpen,
  Workflow,
  FlaskConical,
  Home,
  Download,
  LoaderCircle,
  Info,
} from 'lucide-react'
import { api, sendFile, validateFile, message, saveFile, type Data, type Page } from './lib'
export const tools = [
  { key: 'home', label: 'Home', name: 'Home', icon: Home, tone: 'blue', sub: '' },
  {
    key: 'inventory',
    label: 'Stock',
    name: 'Check my stock',
    icon: Box,
    tone: 'amber',
    sub: 'Find low stock and see what to order.',
  },
  {
    key: 'analyst',
    label: 'Data',
    name: 'Understand my data',
    icon: BarChart3,
    tone: 'green',
    sub: 'Explore sales or open a spreadsheet.',
  },
  {
    key: 'knowledge',
    label: 'Documents',
    name: 'Ask a company question',
    icon: BookOpen,
    tone: 'blue',
    sub: 'Find a rule and see the original words.',
  },
  {
    key: 'workflow',
    label: 'Assistant',
    name: 'Solve a business problem',
    icon: Workflow,
    tone: 'violet',
    sub: 'Turn a question into an action plan.',
  },
  {
    key: 'benchmark',
    label: 'Compare',
    name: 'Compare AI models',
    icon: FlaskConical,
    tone: 'pink',
    sub: 'Rate real answers side by side.',
  },
] as const
type Shell = {
  quiet: boolean
  dark: boolean
  scene: boolean
  setScene: (v: boolean) => void
  notify: (t: string) => void
  recent: { page: Page; label: string }[]
  record: (p: Page, t: string) => void
}
export const Context = createContext<Shell>(null!)
export const useShell = () => useContext(Context)
export function Tile({ name }: { name: Page }) {
  const t = tools.find((i) => i.key === name)!
  return (
    <span className={'tile ' + t.tone}>
      <t.icon size={24} />
    </span>
  )
}
export function Head({
  name,
  title,
  sub,
  children,
}: {
  name: Page
  title: string
  sub: string
  children?: ReactNode
}) {
  const { dark } = useShell()
  const index = tools.findIndex((t) => t.key === name) - 1
  return (
    <div className="section head">
      <span
        className="scenery"
        aria-hidden="true"
        style={{ backgroundImage: 'url(/scenes/' + (dark ? 'night' : 'day') + index + '.jpg)' }}
      />
      <Tile name={name} />
      <div className="grow">
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      <div className="row">{children}</div>
    </div>
  )
}
export function Status({ children, tone = 'blue' }: { children: ReactNode; tone?: string }) {
  const Icon = tone === 'green' ? CheckCircle2 : tone === 'amber' || tone === 'red' ? AlertCircle : Info
  return (
    <span className={'status ' + tone}>
      <Icon size={15} />
      {children}
    </span>
  )
}
export function Busy({ children = 'Loading…' }: { children?: ReactNode }) {
  return (
    <div className="loading row" role="status">
      <LoaderCircle className="spin" size={19} />
      {children}
    </div>
  )
}
export function ErrorBox({ error, retry }: { error: string; retry?: () => void }) {
  return error ? (
    <div className="alert row red" role="alert">
      <AlertCircle />
      <span className="grow">{error}</span>
      {retry && <button onClick={retry}>Try again</button>}
    </div>
  ) : null
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}
export function Tabs({
  options,
  value,
  set,
  label,
}: {
  options: string[]
  value: string
  set: (s: string) => void
  label: string
}) {
  return (
    <div className="tabs" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o} aria-pressed={o === value} onClick={() => set(o)}>
          {o}
        </button>
      ))}
    </div>
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    d.querySelector<HTMLInputElement>('.talkInput input, .askLight input')?.focus({preventScroll:true})
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="stack">
        <div className="row">
          <h2 className="grow">{title}</h2>
          <button aria-label="Close" onClick={close} className="round">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function SearchBox({
  label,
  value,
  set,
}: {
  label: string
  value: string
  set: (s: string) => void
}) {
  return (
    <label className="search grow">
      <Search size={18} />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  )
}
export function Table({
  cols,
  rows,
  title = 'Details',
  limit = 30,
}: {
  cols: string[]
  rows: ReactNode[][]
  title?: string
  limit?: number
}) {
  const [page, set] = useState(0),
    line = Math.min(page, Math.max(0, Math.ceil(rows.length / limit) - 1))
  if (!rows.length) return <Empty>No matching records.</Empty>
  return (
    <>
      <div className="scroll" tabIndex={0} role="region" aria-label={title}>
        <table>
          <thead>
            <tr>
              {cols.map((c, i) => (
                <th key={i} scope="col">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(line * limit, line * limit + limit).map((r, n) => (
              <tr key={n}>
                {r.map((c, i) => (
                  <td key={i}>{c ?? '—'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > limit && (
        <div className="row">
          <button disabled={!line} onClick={() => set(line - 1)}>
            Previous
          </button>
          <small>
            {line + 1} of {Math.ceil(rows.length / limit)}
          </small>
          <button disabled={(line + 1) * limit >= rows.length} onClick={() => set(line + 1)}>
            Next
          </button>
        </div>
      )}
    </>
  )
}
export function Stats({ pairs }: { pairs: [string, ReactNode][] }) {
  return (
    <div className="stats">
      {pairs.map(([label, value]) => (
        <div className="card stat" key={label}>
          <small>{label}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  )
}
export function Choices({ items, pick }: { items: readonly string[]; pick: (v: string) => void }) {
  return (
    <div className="choices">
      {items.map((q) => (
        <button key={q} onClick={() => pick(q)}>
          {q}
          <ChevronRight size={16} />
        </button>
      ))}
    </div>
  )
}
export function Upload({
  types,
  path,
  done,
  label = 'Select file',
}: {
  types: string
  path: string
  done: (d: Data) => void
  label?: string
}) {
  const input = useRef<HTMLInputElement>(null),
    pending = useRef<XMLHttpRequest | null>(null)
  const [progress, set] = useState(-1),
    [error, fail] = useState(''),
    [over, drag] = useState(false)
  async function upload(file?: File) {
    if (!file || pending.current) return
    fail('')
    set(0)
    try {
      validateFile(file, types)
      done(await sendFile(path, file, set, (x) => (pending.current = x)))
    } catch (e) {
      fail(message(e))
    } finally {
      set(-1)
      pending.current = null
    }
  }
  return (
    <div className="stack">
      <div
        className={'drop ' + (over ? 'over' : '')}
        onDragOver={(e) => {
          e.preventDefault()
          drag(true)
        }}
        onDragLeave={() => drag(false)}
        onDrop={(e) => {
          e.preventDefault()
          drag(false)
          upload(e.dataTransfer.files[0])
        }}
      >
        <UploadCloud size={32} />
        <strong>
          {progress < 0
            ? 'Drop a file here'
            : progress < 100
              ? 'Uploading ' + progress + '%'
              : 'Reading the file…'}
        </strong>
        <small>{types.replaceAll(',', ' · ')} · Up to 10 MB · One file at a time</small>
        <input
          ref={input}
          type="file"
          accept={types}
          hidden
          onChange={(e) => {
            upload(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        {progress < 0 ? (
          <button onClick={() => input.current?.click()}>{label}</button>
        ) : (
          <>
            <progress max="100" value={progress} />
            {progress < 100 && <button onClick={() => pending.current?.abort()}>Cancel</button>}
          </>
        )}
      </div>
      <ErrorBox error={error} />
    </div>
  )
}
export function Export({
  name,
  task,
  label = 'Download report',
  disabled = false,
}: {
  name: string
  task: () => Promise<string>
  label?: string
  disabled?: boolean
}) {
  const [busy, set] = useState(false),
    [err, fail] = useState('')
  const shell = useShell()
  return (
    <>
      <button
        disabled={busy || disabled}
        title={label}
        onClick={async () => {
          set(true)
          fail('')
          try {
            const csv = name.endsWith('.csv')
            saveFile(name, await task(), csv ? 'text/csv' : 'text/html')
            shell.notify('Download started')
            shell.record(location.hash.slice(1).split('/')[0] as Page, label)
          } catch (e) {
            fail(message(e))
          } finally {
            set(false)
          }
        }}
      >
        <Download size={17} />
        {busy ? 'Preparing…' : label}
      </button>
      <ErrorBox error={err} />
    </>
  )
}
export function useQuery<T = Data>(path: string) {
  const [item, set] = useState<T>(),
    [error, fail] = useState(''),
    [version, reload] = useState(0)
  useEffect(() => {
    const ctrl = new AbortController()
    fail('')
    set(undefined)
    api<T>(path, undefined, ctrl.signal)
      .then((d) => {
        if (!ctrl.signal.aborted) set(d)
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) fail(message(e))
      })
    return () => ctrl.abort()
  }, [path, version])
  const retry = () => reload((v) => v + 1)
  return {
    item,
    retry,
    pending: error ? <ErrorBox error={error} retry={retry} /> : !item ? <Busy /> : null,
  }
}
export function Jump({ to, children }: { to: string; children: ReactNode }) {
  return (
    <a className="btn" href={'#' + to}>
      {children}
      <ArrowRight size={16} />
    </a>
  )
}
