export type Counts = {
  requests: number
  input: number
  output: number
  cached: number
  eligible: number
  measured: number
}
export type Row = Counts & { day: string; project: string; model: string }
export type Week = { used: number; at: number; reset: number }
export type Snapshot = {
  rows: Row[]
  week: Week | null
  skipped: number
  scanned: number
  files: number
}

export const daySeconds = 86400
export const now = () => Math.floor(Date.now() / 1000)
export function dateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}
export function days(end: number, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(end * 1000)
    d.setDate(d.getDate() - count + i + 1)
    return dateKey(d)
  })
}

export function sum(rows: Counts[]): Counts {
  const result = { requests: 0, input: 0, output: 0, cached: 0, eligible: 0, measured: 0 }
  for (const row of rows) {
    for (const key of Object.keys(result) as (keyof Counts)[]) result[key] += row[key]
  }
  return result
}

export const reuse = (c: Counts) => (c.eligible ? (100 * c.cached) / c.eligible : null)
export function group(rows: Row[], field: 'project' | 'day' | 'model') {
  const buckets = new Map<string, Row[]>()
  for (const row of rows) {
    const key = row[field]
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key)!.push(row)
  }
  return [...buckets]
    .map(([name, items]) => ({ name, ...sum(items) }))
    .sort((a, b) => b.input - a.input)
}

export function pacing(week: Week | null, target: number, at: number) {
  if (!week || week.reset <= at || week.at > at + 60 || week.reset > at + 7 * daySeconds)
    return null
  const left = week.reset - at
  const elapsed = 1 - left / (7 * daySeconds)
  const stale = at - week.at > 6 * 3600
  const daily = Math.max(target - week.used, 0) / (left / daySeconds)
  return {
    left,
    elapsed,
    stale,
    daily,
    remaining: 100 - week.used,
    ahead: week.used > target * elapsed,
  }
}

// Generated examples, independent of the host's session files.
export function demo(at: number): Snapshot {
  const rows: Row[] = []
  let seed = 12345
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const projects = ['Atlas Studio', 'Harbor API', 'Orbit Notes', 'Garden Kit', 'Pixel Lab']
  const models = ['gpt-5.4', 'gpt-5.3-codex', 'gpt-5.4-mini']
  const trend = [0.46, 0.77, 0.56, 0.96, 0.66, 0.84, 0.57]
  days(at, 30).forEach((day, i) => {
    const scale = trend[i - 23] ?? 0.24 + random() * 0.72
    projects.forEach((project, p) => {
      const input = Math.round(
        880000 * scale * [1, 0.66, 0.42, 0.27, 0.13][p] * (0.82 + 0.36 * random()),
      )
      const requests = Math.round(input / (4200 + random() * 2500)) + 1
      const output = Math.round(input * (0.044 + 0.054 * random()))
      const cached = Math.round(
        input * (0.88 - p * 0.06 + 0.1 * random() + 0.026 * Math.sin(i * 2)),
      )
      rows.push({
        day,
        project,
        model: models[(p + i) % 3],
        input,
        output,
        requests,
        cached,
        eligible: input,
        measured: requests,
      })
    })
  })
  return {
    rows,
    week: { at, used: 38, reset: at + 3 * daySeconds + 8 * 3600 },
    scanned: at,
    files: 0,
    skipped: 0,
  }
}
