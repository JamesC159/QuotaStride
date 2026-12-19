import { useState } from 'react'
import { ArrowRight, ArrowUpRight, ArrowDownLeft, Repeat2, type LucideIcon } from 'lucide-react'
import { group, reuse, sum, type Counts, type Row } from './metrics.ts'

export const compact = (n: number) =>
  Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(n)
export const pct = (n: number | null) => (n === null ? '—' : Number(n.toFixed(1)) + '%')
export const fmt = (n: number) => n.toLocaleString('en-US')
const toDate = (d: string) => new Date(d + 'T12:00:00')
const short = (d: string) =>
  toDate(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

export function Gauge({ value }: { value: number | null }) {
  return (
    <div className="dial">
      <svg viewBox="0 0 132 132" aria-hidden="true">
        <circle
          cx="66"
          cy="66"
          r="57"
          fill="none"
          stroke={value === null ? 'var(--muted)' : 'var(--chart-red)'}
          strokeOpacity={value === null ? 0.2 : 0.65}
          strokeWidth="10"
        />
        <circle
          cx="66"
          cy="66"
          r="57"
          fill="none"
          stroke="var(--chart-green)"
          strokeWidth="10"
          transform="rotate(-90 66 66)"
          strokeLinecap="round"
          pathLength="100"
          strokeDasharray={String(value || 0) + ' 100'}
          visibility={value ? 'visible' : 'hidden'}
        />
      </svg>
      <div>
        <strong>{pct(value)}</strong>
        <span>{value === null ? 'No reading' : 'remaining'}</span>
      </div>
    </div>
  )
}

function Spark({ values, id }: { values: number[]; id: string }) {
  const min = Math.min(...values),
    span = Math.max(1, Math.max(...values) - min)
  const points = values.map((v, i) => [
    (i * 96) / (values.length - 1),
    32 - ((v - min) * 26) / span,
  ])
  let path = 'M' + points[0].join(',')
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i],
      [before, prev] = points[i - 1],
      mid = (before + x) / 2
    path += ' C' + [mid, prev, mid, y, x, y].join(' ')
  }
  return (
    <svg className="spark" viewBox="-2 0 100 42" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".2" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={path + ' L96 42 H0 Z'} fill={'url(#' + id + ')'} />
      <path d={path} stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" fill="none" />
    </svg>
  )
}

type Metric = {
  title: string
  icon: LucideIcon
  key: string
  color: string
  value: string
  note: string
  series: (c: Counts) => number | null
}

export function Cards({ timeline, total }: { timeline: Counts[]; total: Counts }) {
  const metrics: Metric[] = [
    {
      title: 'Input tokens',
      icon: ArrowDownLeft,
      key: 'input',
      color: 'var(--chart-green)',
      value: compact(total.input),
      note: fmt(total.requests) + ' requests',
      series: (r) => r.input,
    },
    {
      title: 'Output tokens',
      icon: ArrowUpRight,
      key: 'output',
      color: 'var(--chart-red)',
      value: compact(total.output),
      note: 'Includes reasoning',
      series: (r) => r.output,
    },
    {
      title: 'Cache reuse',
      icon: Repeat2,
      key: 'cache',
      color: 'var(--chart-green)',
      value: pct(reuse(total)),
      note: total.measured ? compact(total.cached) + ' cached tokens' : 'No cache counts',
      series: reuse,
    },
  ]
  return (
    <div className="cards">
      {metrics.map((m) => {
        const values = timeline.map(m.series)
        return (
          <article className="metric panel" key={m.key} style={{ color: m.color }}>
            <div>
              <span className="tinyIcon">
                <m.icon size={17} />
              </span>
              <h3>{m.title}</h3>
            </div>
            <strong>{m.value}</strong>
            <small>{m.note}</small>
            {values.every((v) => v !== null) && <Spark values={values} id={m.key} />}
          </article>
        )
      })}
    </div>
  )
}

export function Activity({ timeline, dates }: { timeline: Counts[]; dates: string[] }) {
  const [active, setActive] = useState(-1)
  const [kind, setKind] = useState('Tokens')
  const counts = kind === 'Requests'
  const raw = timeline.map((d) => (counts ? d.requests : d.input + d.output))
  const upper = Math.max(...raw, 4)
  const step = Math.pow(10, Math.floor(Math.log10(upper / 4)))
  const limit = Math.ceil(upper / (step * 4)) * step * 4
  const label = (n: number) => (n >= 1000 ? compact(n) : fmt(n))
  return (
    <article className="panel plot">
      <div className="row">
        <h3>Daily activity</h3>
        <select aria-label="Activity metric" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option>Tokens</option>
          <option>Requests</option>
        </select>
      </div>
      <div className="legend">
        <span className="dot inputDot" />
        {counts ? 'Requests' : 'Input'}
        {!counts && (
          <>
            <span className="dot outputDot" />
            Output
          </>
        )}
      </div>
      <div className={dates.length === 7 ? 'bars week' : 'bars'}>
        {[4, 3, 2, 1, 0].map((k) => (
          <div key={k} className="grid" style={{ bottom: k * 25 + '%' }}>
            <span>{label((limit * k) / 4)}</span>
          </div>
        ))}
        {timeline.map((d, i) => (
          <div
            className="barCell"
            key={dates[i]}
            tabIndex={0}
            role="img"
            aria-label={
              short(dates[i]) +
              ', ' +
              fmt(d.requests) +
              ' requests, ' +
              fmt(d.input) +
              ' input and ' +
              fmt(d.output) +
              ' output tokens'
            }
            onFocus={() => setActive(i)}
            onBlur={() => setActive(-1)}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(-1)}
          >
            <div className="bar" style={{ height: (raw[i] / limit) * 100 + '%' }}>
              {!counts && <div style={{ height: (d.output / Math.max(1, raw[i])) * 100 + '%' }} />}
            </div>
            {(dates.length === 7 || i % Math.ceil(dates.length / 6) === 0) && (
              <small>{short(dates[i])}</small>
            )}
            {i === active && (
              <div
                className="tip"
                style={{
                  left: i < dates.length / 3 ? '0' : undefined,
                  right: i > dates.length * 0.66 ? '0' : undefined,
                }}
              >
                <b>{short(dates[i])}</b>
                <br />
                {fmt(d.requests)} requests
                <br />
                {fmt(d.input)} input
                <br />
                {fmt(d.output)} output
              </div>
            )}
          </div>
        ))}
      </div>
    </article>
  )
}

export function Leaders({ rows, open }: { rows: Row[]; open: () => void }) {
  const groups = group(rows, 'project')
  const input = sum(rows).input
  return (
    <article className="panel leaders">
      <div className="row">
        <h3>Top projects</h3>
        <button className="text" onClick={open}>
          View all <ArrowRight size={15} />
        </button>
      </div>
      <small>Share of input tokens</small>
      {groups.slice(0, 5).map((r) => (
        <div key={r.name} className="leader">
          <div className="row">
            <span title={r.name}>{r.name}</span>
            <b>{compact(r.input)}</b>
          </div>
          <div className="track">
            <div style={{ width: (r.input / Math.max(1, input)) * 100 + '%' }} />
          </div>
        </div>
      ))}
    </article>
  )
}

export function Breakdown({
  rows,
  field,
  choose,
}: {
  rows: Row[]
  field: 'project' | 'model'
  choose?: (name: string) => void
}) {
  return (
    <article className="panel breakdown">
      <h3>{field === 'project' ? 'Projects' : 'Models'}</h3>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>{field === 'project' ? 'Project' : 'Model'}</th>
              <th>Requests</th>
              <th>Input</th>
              <th>Output</th>
              <th>Cached</th>
              <th>Reuse</th>
            </tr>
          </thead>
          <tbody>
            {group(rows, field).map((r) => (
              <tr key={r.name}>
                <td>
                  {choose ? (
                    <button className="text" onClick={() => choose(r.name)}>
                      {r.name}
                      <ArrowRight size={14} />
                    </button>
                  ) : (
                    r.name
                  )}
                </td>
                <td>{fmt(r.requests)}</td>
                <td>{fmt(r.input)}</td>
                <td>{fmt(r.output)}</td>
                <td>{r.measured ? fmt(r.cached) : '—'}</td>
                <td>{pct(reuse(r))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  )
}
