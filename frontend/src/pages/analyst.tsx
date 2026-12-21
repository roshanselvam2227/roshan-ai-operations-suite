import { publicDemo } from '../lib'
import { useContext,useEffect, useRef, useState } from 'react'
import { Busy, Choices, ErrorBox, Export, Head, Stats, Status, Table, Tabs, Upload, useShell } from '../ui'
import { api, message, num, type Data } from '../lib'
import {Chat} from '../Concierge'
import Chart from '../Chart'
import { ChartPlayback } from '../Flow'
const names = ['Demand & sales', 'Inventory', 'Products', 'Suppliers']
function DataTable({ d }: { d: Data }) {
  return (
    d && (
      <>
        <Table rows={d.rows} cols={d.cols} />
        {d.count > d.rows.length && (
          <small>
            First {d.rows.length} of {num(d.count)} rows
          </small>
        )}
      </>
    )
  )
}
function Results({ d, active }: { d: Data; active: boolean }) {
  const [metric, choose] = useState<string>(d.metric || ''),
    [group, by] = useState<string>(d.group),
    [agg, op] = useState<string>(d.aggregate),
    [style, mode] = useState(group === '__month__' ? 'Line' : 'Bar')
  const [chart, draw] = useState<Data>(),
    [err, fail] = useState(''),
    [question, type] = useState(''),
    [response, say] = useState<Data>(),
    [busy, wait] = useState(false)
  const distribution = style === 'Distribution'
  useEffect(() => {
    const ctrl = new AbortController()
    draw(undefined)
    fail('')
    api(
      'analyst/chart',
      { token: d.token, metric, group: distribution ? '__hist__' : group, agg: metric ? agg : 'sum' },
      ctrl.signal,
    )
      .then(draw)
      .catch((e) => {
        if (!ctrl.signal.aborted) fail(message(e))
      })
    return () => ctrl.abort()
  }, [d.token, metric, group, agg, distribution])
  async function ask(q: string) {
    if (busy) return
    type(q)
    wait(true)
    say(undefined)
    try {
      say(await api('analyst/ask', { token: d.token, question: q, context: response?.context }))
    } catch (e) {
      say({ error: message(e) })
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <div className="toolbar">
        <div>
          <h2>What we found</h2>
          <p>
            {num(d.count)} rows · {d.source}
          </p>
        </div>
        <Export
          name="Roshan analysis.html"
          task={async () => (await api('analyst/report', { token: d.token })).file}
        />
      </div>
      <Stats pairs={d.kpis} />
      <div className="split">
        <section className="card stack">
          <div className="toolbar">
            <h2>Explore the numbers</h2>
            <Tabs
              label="Chart style"
              options={metric ? ['Line', 'Bar', 'Distribution'] : ['Line', 'Bar']}
              value={style}
              set={mode}
            />
          </div>
          <div className="row">
            <label className="grow">
              Measure
              <select
                value={metric}
                onChange={(e) => {
                  choose(e.target.value)
                  if (!e.target.value) mode('Bar')
                }}
              >
                <option value="">Row count</option>
                {Object.keys(d.metrics).map((k) => (
                  <option key={k} value={k}>
                    {d.metrics[k]}
                  </option>
                ))}
              </select>
            </label>
            {!distribution && (
              <>
                <label className="grow">
                  Group by
                  <select value={group} onChange={(e) => by(e.target.value)}>
                    {Object.keys(d.dimensions).map((k) => (
                      <option value={k} key={k}>
                        {d.dimensions[k]}
                      </option>
                    ))}
                  </select>
                </label>
                {metric && (
                  <label className="grow">
                    Calculation
                    <select value={agg} onChange={(e) => op(e.target.value)}>
                      <option value="sum">Sum</option>
                      <option value="mean">Average</option>
                      <option value="max">Highest</option>
                      <option value="min">Lowest</option>
                    </select>
                  </label>
                )}
              </>
            )}
          </div>
          <ErrorBox error={err} />
          {active &&
            (chart ? (
              <>
                <Chart
                  key={style + group + agg + metric}
                  rows={chart.points}
                  bar={style !== 'Line'}
                  cols={
                    distribution
                      ? [d.metrics[metric], 'Rows per range']
                      : [d.dimensions[group], metric ? d.metrics[metric] + ' ' + chart.unit : 'Rows']
                  }
                />
                {!distribution &&
                  metric === 'sales_revenue_myr' &&
                  group === '__month__' &&
                  agg === 'sum' && <ChartPlayback active={active} points={chart.points} />}
                {chart.count > 500 && (
                  <p>Showing the first 500 groups. Narrow the selection to see more detail.</p>
                )}
              </>
            ) : (
              !err && <Busy />
            ))}
        </section>
        <section className="card stack">
          <h2>Key findings</h2>
          {d.insights.map(([t, p]: string[]) => (
            <div key={t}>
              <h3>{t}</h3>
              <p>{p}</p>
            </div>
          ))}
          <div className="inset">
            <strong>Next step</strong>
            <p>{d.advice}</p>
          </div>
        </section>
      </div>
      <section className="card stack">
        <div className="toolbar">
          <h2>Data checks</h2>
          <Status tone={d.tested ? 'violet' : 'blue'}>
            {d.tested ? 'Isolation Forest · machine learning' : 'No eligible numeric columns'}
          </Status>
        </div>
        <div className="row">
          <Status tone={d.missing ? 'amber' : 'green'}>{d.missing} missing cells</Status>
          <Status tone={d.duplicates ? 'amber' : 'green'}>
            {d.duplicates} duplicate {d.duplicates === 1 ? 'row' : 'rows'}
          </Status>
          <Status tone={d.flags.count ? 'amber' : 'green'}>{d.flags.count} unusual values</Status>
        </div>
        <p>Repeated rows remain in the totals. Unusual values are clues to review. {d.method}</p>
        <details>
          <summary>Check columns and statistics</summary>
          <Table cols={['Column', 'Missing', 'Unreadable']} rows={d.checks} />
          <DataTable d={d.stats} />
        </details>
        {!!d.duplicates && (
          <details>
            <summary>Duplicate rows</summary>
            <DataTable d={d.dup_rows} />
          </details>
        )}
        {!!d.flags.count && (
          <details>
            <summary>Unusual values</summary>
            <DataTable d={d.flags} />
          </details>
        )}
      </section>
      <section className="card stack">
        <div className="toolbar">
          <h2>Ask about this selection</h2>
          <Status>Basic question rules</Status>
        </div>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault()
            ask(question)
          }}
        >
          <input
            className="grow"
            value={question}
            aria-label="Ask about data"
            onChange={(e) => type(e.target.value)}
            placeholder="Pick an example or type a question"
          />
          <button disabled={busy || !question.trim()} className="primary">
            Ask
          </button>
        </form>
        {busy && <Busy>Checking the table…</Busy>}
        {response &&
          (response.error ? (
            <ErrorBox error={response.error} />
          ) : (
            <div role="status" className="inset stack">
              {response.message}
              <DataTable d={response.table} />
            </div>
          ))}
        <Choices items={d.examples} pick={ask} />
      </section>
    </>
  )
}
export default function Analyst({ id, active }: { id: string; active: boolean }) {
  const { record } = useShell()
  const {setSheet}=useContext(Chat)
  const [s, set] = useState<Data>(),
    [d, show] = useState<Data>(),
    [err, fail] = useState(''),
    [busy, wait] = useState('')
  const [field, key] = useState(''),
    [value, filter] = useState(''),
    [date, choose] = useState(''),
    [start, from] = useState(''),
    [end, to] = useState('')
  const ctrl = useRef<AbortController | null>(null)
  function open(info: Data, product = '') {
    set(info)
    setSheet(undefined)
    show(undefined)
    fail('')
    key(product ? 'product_id' : '')
    filter(product)
    choose(info.dates[0] || '')
    from('')
    to('')
  }
  async function perform(path: string, body: Data, done: (v: Data) => void) {
    ctrl.current?.abort()
    const c = (ctrl.current = new AbortController())
    wait(path)
    fail('')
    try {
      const info = await api('analyst/' + path, body, c.signal)
      if (!c.signal.aborted) done(info)
    } catch (e) {
      if (!c.signal.aborted) fail(message(e))
    } finally {
      if (c === ctrl.current) wait('')
    }
  }
  function sample(name: string, product = '') {
    perform('preview', { sample: name }, (info) => open(info, product))
  }
  useEffect(() => {
    if (id || !s) sample(names[Number(id.slice(6))] || names[0], /^RM-\d{3}$/.test(id) ? id : '')
  }, [id])
  const run = () =>
    perform('analyse', { token: s?.token, field, value, date, start, end }, (v) => {
      show(v)
      setSheet({token:v.token,source:v.source,examples:v.examples})
      record('analyst', 'Analysed ' + num(v.count) + ' rows')
      setTimeout(() => {
        if (location.hash.startsWith('#analyst'))
          document.getElementById('results')?.scrollIntoView({ block: 'start' })
      }, 30)
    })
  return (
    <>
      <Head
        name="analyst"
        title="Understand my data"
        sub={publicDemo ? "Choose a fictional sample table to explore." : "Pick an example or open a spreadsheet. Your files stay on this PC."}
      />
      <div className="split">
        <section className="card stack">
          <h2>Sample tables</h2>
          <div className="choices">
            {names.map((name) => (
              <button
                disabled={!!busy}
                key={name}
                aria-pressed={s?.sample === name}
                onClick={() => sample(name)}
              >
                {name}
              </button>
            ))}
          </div>
        </section>
        {publicDemo ? (
          <section className="card stack">
            <h2>Start with Demand &amp; sales</h2>
            <p>Choose a table, then select Analyse data to see trends and unusual numbers. Uploads are off in this public demo.</p>
          </section>
        ) : <Upload
          types=".csv,.xls,.xlsx,.xlsb"
          path="analyst/upload"
          done={(info) => {
            ctrl.current?.abort()
            wait('')
            open(info)
          }}
          label={s && !s.sample ? 'Replace file' : 'Select file'}
        />}
      </div>
      {s && (
        <section className="card stack">
          <div className="toolbar">
            <div>
              <h2>{s.name}</h2>
              <p>
                {num(s.preview.count)} rows · Preview of the original table
                {s.sample === names[0] ? ' with product categories' : ''}
              </p>
            </div>
            {s.sheets.length > 0 && (
              <select
                aria-label="Worksheet"
                disabled={!!busy}
                value={s.sheet}
                onChange={(e) =>
                  perform('preview', { token: s.token, sheet: e.target.value }, (v) => open(v))
                }
              >
                {s.sheets.map((n: string) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            )}
            <button className="primary" disabled={!!busy} onClick={run}>
              {d ? 'Update analysis' : 'Analyse data'}
            </button>
          </div>
          <details open={!!value || undefined}>
            <summary>Filter before analysis {value && ' · ' + value}</summary>
            <div className="row">
              <label>
                Filter column
                <select
                  value={field}
                  onChange={(e) => {
                    key(e.target.value)
                    filter('')
                  }}
                >
                  <option value="">All rows</option>
                  {Object.keys(s.filters).map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              {field && (
                <label>
                  Keep only
                  <select value={value} onChange={(e) => filter(e.target.value)}>
                    <option value="">All values</option>
                    {s.filters[field]?.map((v: string) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              )}
              {s.dates.length > 0 && (
                <>
                  <label>
                    Date column
                    <select value={date} onChange={(e) => choose(e.target.value)}>
                      {s.dates.map((v: string) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    From
                    <input type="date" value={start} onChange={(e) => from(e.target.value)} />
                  </label>
                  <label>
                    Through
                    <input type="date" value={end} onChange={(e) => to(e.target.value)} />
                  </label>
                </>
              )}
            </div>
            <p>Use the analysis button to apply changes. Earlier results keep their original filters.</p>
          </details>
          {busy && (
            <div className="row">
              <Busy>
                {busy === 'analyse' ? 'Checking rows and looking for unusual values…' : 'Reading table…'}
              </Busy>
              <button
                onClick={() => {
                  ctrl.current?.abort()
                  wait('')
                }}
              >
                Stop
              </button>
            </div>
          )}
          <ErrorBox error={err} />
          <DataTable d={s.preview} />
        </section>
      )}
      {!s && (busy ? <Busy /> : <ErrorBox error={err} />)}
      {d && (
        <div id="results" className="content">
          <Results d={d} active={active} key={d.token} />
        </div>
      )}
    </>
  )
}
