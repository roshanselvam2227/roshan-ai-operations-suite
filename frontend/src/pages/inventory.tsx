import { useEffect, useState } from 'react'
import { Head, Stats, Table, SearchBox, Tabs, Status, Jump, Export, useQuery } from '../ui'
import { api, match, day, money, num, type Data } from '../lib'
import { Shelves, StockHelp, Timeline } from '../Planning'
import Chart from '../Chart'
import { ProductPreview } from '../Flow'
const filters = ['All', 'Low stock', 'Order now', 'At risk', 'Excess', 'On hold']
function Test({ q }: { q: Data }) {
  const pct = (n: number) => (n == null ? 'Unavailable' : num(n, 1) + '%')
  return (
    <details>
      <summary>How reliable is the forecast?</summary>
      <p>
        We tested the local regression model on three earlier 30-day periods. Each time we trained on older
        days and compared its predictions with recorded demand.
      </p>
      <Table
        cols={[
          '30-day accuracy',
          '30-day error',
          'Repeating last week · error',
          'Daily error',
          'Average daily miss',
        ]}
        rows={[
          [pct(q.accuracy), pct(q.wape), pct(q.baseline_wape), pct(q.daily_wape), num(q.mae, 1) + ' units'],
        ]}
      />
      <p>
        Accuracy is 100% minus the total absolute error in product totals divided by actual demand, as a
        percentage. Daily errors can be larger. Future demand may change.
      </p>
    </details>
  )
}
function Detail({ p, d, active }: { p: Data; d: Data; active: boolean }) {
  const [range, set] = useState('Last 30 days')
  const history =
    p.history?.slice(range === 'Last 30 days' ? -30 : range === 'Last 90 days' ? -90 : 0) ?? []
  const data = history.map(([date, n]: [string, number]) => [date, n, null])
  if (p.predicted) {
    for (let t = Date.parse(d.end) + 86400000; t <= Date.parse(d.date); t += 86400000)
      data.push([new Date(t).toISOString().slice(0, 10), null, null])
    for (const [date, n] of p.predicted) data.push([date, null, n])
  }
  return (
    <>
      <div className="row between">
        <a className="btn" href={p.low ? '#inventory/low' : '#inventory'}>
          ← Back to stock
        </a>
        <span>
          {p.code} · {p.category} · Bin {p.bin_location}
        </span>
      </div>
      <section className="card stack">
        <div className="row">
          <Status tone={p.low ? 'amber' : p.excess ? 'violet' : 'green'}>{p.status}</Status>
          {p.risk && <Status tone="red">Possible shortage on {day(p.risk)}</Status>}
          {p.overdue && <Status tone="red">Delivery overdue</Status>}
        </div>
        <h2>
          {p.quantity
            ? 'Consider requesting ' +
              num(p.quantity) +
              ' units ' +
              (p.due ? 'now' : 'on ' + day(p.request))
            : 'Keep watching this product'}
        </h2>
        <p>
          {p.low
            ? 'Only ' + p.available + ' units are available, below the safety level of ' + p.safety + '. '
            : p.excess
              ? 'Available stock exceeds the target by ' +
                (p.available - p.target) +
                ' units. Review open purchases. '
              : ''}
          Available stock plus incoming orders is {num(p.available + p.incoming)} units. The reorder point
          is {num(p.threshold)}.{' '}
          {p.incoming > 0 &&
            'Check the ' + num(p.incoming) + ' units due ' + day(p.receipt) + ' before buying more.'}{' '}
          {p.risk && 'Confirm supply with the buyer before stock runs short.'}
        </p>
        {p.quantity > 0 && (
          <div className="hint">
            Estimated cost <b>{money((p.quantity * p.cost_sen) / 100)}</b>{' '}
            {p.arrival && ' · If approved, expected ' + day(p.arrival)} · Approval required
          </div>
        )}
        <details>
          <summary>Why this order size?</summary>
          <p>
            Stock on hold is excluded. When available plus open orders falls to {p.threshold} or below,
            refill to {p.target}. {p.request && 'The expected balance then is ' + p.position + '. '}Use at
            least {p.minimum} units and round up to a multiple of {p.multiple}. The buyer confirms on the
            next working morning. Weekend arrivals move to Monday. No purchase is made here.
          </p>
        </details>
        <div className="row">
          <Jump to={'analyst/' + p.code}>Explore sales</Jump>
          <Jump to={'workflow/' + p.code}>Check the buying plan</Jump>
          <Jump to="knowledge/approval">Check approvals</Jump>
        </div>
      </section>
      <Stats
        pairs={[
          [p.on_hand + ' on hand · ' + p.held + ' held', num(p.available) + ' available'],
          ['Stock value', money(p.value)],
          ['Next 30 days', p.forecast == null ? 'Unavailable' : num(p.forecast) + ' units'],
          ['Cover at forecast rate', p.days == null ? 'Unavailable' : p.days + ' days'],
        ]}
      />
      {p.predicted?.length>0&&<Timeline date={d.date} p={p}/>}
      <div className="card stack">
        <h2>{p.supplier}</h2>
        <p>
          {money(p.cost_sen / 100)} each · {p.lead} days to deliver. Cover uses available units divided by
          forecast daily demand, before receipts.
        </p>
      </div>
      <ProductPreview p={p} active={active} />
      {p.predicted && (
        <section className="card stack">
          <div className="toolbar">
            <h2>Daily demand</h2>
            <Tabs
              label="History"
              options={['Last 30 days', 'Last 90 days', 'All history']}
              value={range}
              set={set}
            />
          </div>
          <p>
            Records end on {day(d.end)}. The blank gap has no demand data. Forecast starts{' '}
            {day(p.predicted[0][0])}.
          </p>
          {active && <Chart key={range} cols={['Date', 'Recorded units', 'Forecast units']} rows={data} />}
          <Test q={p.quality} />
        </section>
      )}
    </>
  )
}
export default function Inventory({ id, active }: { id: string; active: boolean }) {
  const { item: d, pending } = useQuery('inventory')
  const [search, find] = useState(''),
    [category, select] = useState(''),
    [filter, set] = useState('All'),
    [map, reveal] = useState(false)
  useEffect(() => {
    const route: Record<string,string>={low:'Low stock',due:'Order now',risk:'At risk',excess:'Excess',held:'On hold',shelves:'All'}
    if (route[id] || !id) {
      set(route[id]||'All')
      if(id==='shelves')reveal(true)
      select('')
      find('')
    }
  }, [id])
  if (!d) return pending
  const all: Data[] = d.items,
    p = all.find((i) => i.code === id),
    due = all.filter((i) => i.due)
  const rows = p
    ? [p]
    : all.filter(
        (i) =>
          (!category || category === i.category) &&
          match([i.name, i.code, i.supplier, i.bin_location], search) &&
          [true, i.low, i.due, i.risk, i.excess,i.held>0][filters.indexOf(filter)],
      )
  return (
    <>
      <Head
        name="inventory"
        title={p ? p.name : 'Stock and demand'}
        sub={'Snapshot · ' + day(d.date) + ' · Roshan sample'}
      >
        <Export
          name="Roshan inventory.csv"
          disabled={!rows.length || !!d.warning}
          task={async () => (await api('inventory/report', { codes: rows.map((i) => i.code) })).file}
          label="Download inventory"
        />
      </Head>
      {d.warning && <p role="alert">{d.warning}</p>}
      {p ? (
        <Detail key={id} p={p} d={d} active={active} />
      ) : (
        <>
          <Stats
            pairs={[
              ['Stock value · includes holds', money(all.reduce((s, i) => s + i.value, 0))],
              ['Below safety level', all.filter((i) => i.low).length + ' products'],
              ['Due to reorder', due.length + ' products'],
              ['Orders due · estimate', money(due.reduce((s, i) => s + i.quantity * i.cost_sen, 0) / 100)],
            ]}
          />
          <section className="card stack">
            <div className="toolbar">
              <div className="row"><h2>Find a product</h2><StockHelp/></div>
              <button onClick={() => reveal(!map)} aria-expanded={map}>
                {map ? 'Hide shelves' : 'Explore shelves'}
              </button>
            </div>
            {map && active && <Shelves items={all} />}
            <div className="row">
              <SearchBox label="Name, product ID, bin or supplier" value={search} set={find} />
              <select aria-label="Category" value={category} onChange={(e) => select(e.target.value)}>
                <option value="">All categories</option>
                {[...new Set(all.map((i) => i.category))].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </div>
            <div className="toolbar">
              <Tabs options={filters} value={filter} set={set} label="Stock filters" />
              <small>
                {rows.length} of {all.length} products
              </small>
            </div>
            <p>
              <b>Low stock</b> checks what can ship today. <b>Order now</b> also counts deliveries on the way. A low product can already have enough on order. <b>At risk</b> means demand may exceed supply before delivery. Select a product for its timeline.
            </p>
            <Table
              key={filter + category + search}
              title="Products"
              cols={[
                'Product',
                'Status',
                'Available',
                'Incoming',
                'Reorder at',
                'Next request',
                'Stock value',
              ]}
              rows={rows.map((i) => [
                <a href={'#inventory/' + i.code}>
                  <b>{i.code}</b> · {i.name}
                </a>,
                <div className="stack tight">
                  <Status tone={i.low ? 'amber' : i.excess ? 'violet' : 'green'}>{i.status}</Status>
                  {i.risk && <Status tone="red">At risk</Status>}
                </div>,
                num(i.available),
                num(i.incoming),
                num(i.threshold),
                i.quantity ? num(i.quantity) + ' units · ' + (i.due ? 'Now' : day(i.request)) : 'Monitor',
                money(i.value),
              ])}
            />
            {d.quality && <Test q={d.quality} />}
          </section>
        </>
      )}
    </>
  )
}
