import { test } from 'node:test'
import assert from 'node:assert/strict'
import { days, daySeconds, demo, group, pacing, reuse, sum } from '../src/metrics.ts'

const at = 1800000000
const { week, rows } = demo(at)
test('a sample week contains deterministic projects and request totals', () => {
  assert.deepEqual(demo(at).rows, rows)
  assert.equal(group(rows, 'project').length, 5)
  assert.equal(group(rows, 'day').length, 30)
  assert.deepEqual(sum(group(rows, 'model')), sum(rows))
})
test('the final date is inclusive and handles the new year', () => {
  assert.deepEqual(days(new Date(2026, 0, 1, 12).getTime() / 1000, 2), ['2025-12-31', '2026-01-01'])
})
test('cache coverage excludes missing counts and returns no rate for unknown input', () => {
  const unknown = { input: 70, cached: 0, eligible: 0, output: 3, requests: 1, measured: 0 }
  assert.equal(reuse(unknown), null)
  const result = sum([unknown, { ...unknown, eligible: 100, input: 100, cached: 60, measured: 1 }])
  assert.equal(reuse(result), 60)
  assert.equal(result.input, 170)
  assert.equal(result.measured, 1)
})
test('target is independent of remaining plan allowance', () => {
  assert.equal(pacing(week, 30, at).remaining, 62)
  assert.equal(pacing(week, 30, at).daily, 0)
  assert.equal(pacing(week, 90, at).ahead, false)
  assert.equal(pacing(week, 30, at).ahead, true)
})
test('missing, expired and future readings cannot supply a budget', () => {
  for (const w of [
    null,
    { ...week, reset: at },
    { ...week, at: at + 3600 },
    { ...week, reset: at + 8 * daySeconds },
  ]) {
    assert.equal(pacing(w, 90, at), null)
  }
})
test('old readings are stale', () => assert.equal(pacing(week, 90, at + 7 * 3600).stale, true))
