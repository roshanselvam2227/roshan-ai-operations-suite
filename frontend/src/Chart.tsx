import { useState } from 'react'
import {
  ResponsiveContainer,
  ComposedChart,
  XAxis,
  YAxis,
  Tooltip,
  Bar,
  Line,
  CartesianGrid,
  Legend,
} from 'recharts'
import { Table, useShell, Empty } from './ui'
import { num } from './lib'
export default function Chart({
  cols,
  rows,
  bar = false,
}: {
  cols: string[]
  rows: [string, ...(number | null)[]][]
  bar?: boolean
}) {
  const { quiet } = useShell(),
    [selected, pick] = useState(-1)
  if (!rows.length) return <Empty>No values in this selection.</Empty>
  const series = cols.slice(1),
    point = rows[selected]
  const format = (s: string) => (s.length > 16 ? s.slice(0, 14) + '…' : s)
  return (
    <div className="stack tight">
      <div className="chart" role="group" aria-label={cols.join(' · ')}>
        <ResponsiveContainer width="100%" height="100%" minWidth={1}>
          <ComposedChart
            data={rows.map((r, index) => ({ index, label: r[0], v: r.slice(1) }))}
            margin={{ top: 8, right: 18, bottom: 4, left: 0 }}
            onClick={(e) => {
              if (e.activeTooltipIndex != null) pick(Number(e.activeTooltipIndex))
            }}
          >
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis
              dataKey="label"
              minTickGap={28}
              tickFormatter={format}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              width={58}
              tickFormatter={(v) => new Intl.NumberFormat('en', { notation: 'compact' }).format(v)}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: 'var(--hover)' }}
              contentStyle={{
                background: 'var(--panel)',
                border: '1px solid var(--line)',
                borderRadius: 12,
              }}
              formatter={(v) => num(Number(v), 4)}
            />
            <Legend />
            {series.map((name, i) => {
              const props = {
                name,
                dataKey: 'v[' + i + ']',
                isAnimationActive: !quiet,
                animationDuration: 280,
                animationBegin: 0,
              }
              return bar ? (
                <Bar key={name} {...props} fill="var(--blue)" maxBarSize={65} radius={[6, 6, 0, 0]} />
              ) : (
                <Line
                  key={name}
                  {...props}
                  stroke={i ? 'var(--violet)' : 'var(--blue)'}
                  strokeDasharray={i ? '6 3' : undefined}
                  strokeWidth={2.4}
                  dot={rows.length < 32}
                  connectNulls={false}
                />
              )
            })}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {point ? (
        <div className="hint" role="status">
          <b>{point[0]}</b>{' '}
          {series.map(
            (c, i) =>
              point[i + 1] != null && (
                <span key={c}>
                  {' '}
                  · {c} {num(Number(point[i + 1]), 4)}
                </span>
              ),
          )}
        </div>
      ) : (
        <small>Select a point to see its value or open the table.</small>
      )}
      <details>
        <summary>View chart data</summary>
        <Table
          title={cols[0]}
          cols={cols}
          rows={rows.map((r) => r.map((v) => (typeof v === 'number' ? num(v, 4) : v)))}
        />
      </details>
    </div>
  )
}
