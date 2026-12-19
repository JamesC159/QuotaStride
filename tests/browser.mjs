import { chromium } from 'playwright-core'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { python } from './run.mjs'

const root = await mkdtemp(join(tmpdir(), 'quotastride-test-'))
const sessions = join(root, 'sessions')
const sample = join(sessions, 'sample.jsonl')
const canary = join(root, 'protected.txt')
await writeFile(canary, 'untouched')
const [launcher, ...flags] = python
const exe = execFileSync(launcher, [...flags, '-c', 'import sys; print(sys.executable)'], {
  encoding: 'utf8',
}).trim()
function launch(...extra) {
  return spawn(exe, ['-B', 'app.py', '--headless', ...extra], {
    env: { ...process.env, CODEX_HOME: root, LOCALAPPDATA: root, HOME: root, USERPROFILE: root },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
}
const app = launch()
let browser
let hits = 0
const stub = createServer((req, res) => {
  hits++
  res.end('unrelated service')
})
const failures = [],
  calls = []
try {
  const url = await Promise.race([
    once(app.stdout, 'data').then(([line]) => line.toString().trim().split(/\s/)[0]),
    once(app, 'exit').then(() => {
      throw Error('server stopped')
    }),
  ])
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/)
  stub.listen(0, '127.0.0.1')
  await once(stub, 'listening')
  const occupied = launch('--port', String(stub.address().port))
  assert.notEqual((await once(occupied, 'exit'))[0], 0)
  assert.equal(hits, 0)
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    headless: true,
  })
  const ctx = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    locale: 'en-US',
    timezoneId: 'UTC',
    reducedMotion: 'reduce',
  })
  ctx.setDefaultTimeout(5500)
  const page = await ctx.newPage()
  page.on('pageerror', (err) => failures.push(err.message))
  page.on('request', (req) => calls.push(req.url()))
  await ctx.route('**/*', (route) => {
    // Account and installation requests must be handled by page-level mocks.
    if (/^\/api\/(install|signin|account)$/.test(new URL(route.request().url()).pathname)) {
      failures.push('unmocked system action')
      return route.abort()
    }
    if (new URL(route.request().url()).origin === url) return route.continue()
    failures.push('unexpected request')
    return route.abort()
  })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const click = (name) => button(name).click()
  const check = async () => {
    assert.equal(await page.evaluate(() => document.body.scrollWidth > innerWidth), false)
    assert.equal(
      await page
        .locator('body')
        .innerText()
        .then((text) => text.includes('fake-private')),
      false,
    )
  }
  const instant = new Date('2026-05-14T10:00:00Z')
  await page.clock.setFixedTime(instant)
  await page.goto(url)
  await page.getByText('Demo data').waitFor()
  await page.evaluate(() => document.fonts.ready)
  const chartMoves = () =>
    page
      .locator('.bar')
      .first()
      .evaluate((bar) =>
        getComputedStyle(bar)
          .transitionDuration.split(',')
          .some((t) => parseFloat(t) > 0),
      )
  assert.equal(await chartMoves(), false)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  assert.equal(await chartMoves(), true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await chartMoves(), false)
  await check()
  const capture = process.argv.includes('--capture')
  const readme = await readFile('README.md', 'utf8')
  function previewPath(name, bytes) {
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 10)
    return 'docs/' + name + '-' + hash + '.png'
  }
  async function screenshot(name) {
    assert.equal(
      calls.some((c) => c.includes('/api/')),
      false,
    )
    await page.getByText('Demo data').waitFor()
    await page.mouse.move(0, 0)
    if (capture) {
      await mkdir('docs', { recursive: true })
      const bytes = await page.screenshot({ fullPage: true, animations: 'disabled' })
      const path = previewPath(name, bytes)
      await writeFile(path, bytes)
      console.log('Captured ' + path)
    } else {
      const links = [...readme.matchAll(/\]\((docs\/[a-z]+-[a-f0-9]{10}\.png)\)/g)]
      const paths = new Set(
        links.map((match) => match[1]).filter((path) => path.startsWith('docs/' + name + '-')),
      )
      assert.equal(paths.size, 1, 'Expected a single README preview for ' + name)
      const [path] = paths
      assert.equal(path, previewPath(name, await readFile(path)))
      if (name === 'overview') {
        const image = readme.match(/!\[[^\]]+\]\(([^)]+)\)/)
        assert.equal(image?.[1], path, 'The first README image should be the overview')
      }
    }
  }
  await screenshot('overview')
  const paint = (selector, property = 'backgroundColor') =>
    page
      .locator(selector)
      .first()
      .evaluate((el, key) => getComputedStyle(el)[key], property)
  const green = await paint('.inputDot')
  const red = await paint('.outputDot')
  const dominant = (color) => {
    const channels = color.match(/\d+/g).map(Number)
    return channels.indexOf(Math.max(...channels))
  }
  assert.equal(dominant(green), 1)
  assert.equal(dominant(red), 0)
  assert.ok((await paint('.bar', 'backgroundImage')).includes(green))
  assert.equal(await paint('.bar > div'), red)
  assert.equal(await paint('.meter > div'), green)
  assert.equal(await paint('.dial circle:last-child', 'stroke'), green)
  assert.equal(await paint('.dial circle:first-child', 'stroke'), red)
  await click('Cache reuse')
  await page.getByText('Where the input went').waitFor()
  await screenshot('cache')
  assert.equal(await paint('.segments > div:first-child'), green)
  assert.equal(await paint('.segments > div:nth-child(2)'), red)
  await page.getByLabel('Period', { exact: true }).selectOption('30')
  await page.getByLabel('Project', { exact: true }).selectOption('Orbit Notes')
  await click('Projects')
  assert.equal(await page.locator('table').first().locator('tbody tr').count(), 1)
  await click('Overview')
  assert.equal(await page.locator('.bar').count(), 30)
  await page.getByLabel('Activity metric').selectOption('Requests')
  await click('Change weekly target')
  await page.getByRole('slider').press('Home')
  await click('Save target')
  await page.getByText('Target reached').waitFor()
  assert.equal(await paint('.meter > div'), red)
  await page.reload()
  for (const width of [1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 860 })
    for (const view of ['Projects', 'Cache reuse', 'Overview']) {
      await click(view)
      await check()
    }
    if (width === 390) await screenshot('mobile')
  }
  assert.equal(
    calls.some((c) => c.includes('/api/')),
    false,
  )
  let cliState = 'missing'
  let installs = 0
  await page.route('**/api/cli', (route) => route.fulfill({ json: { state: cliState } }))
  await page.route('**/api/install', (route) => {
    assert.equal(route.request().method(), 'POST')
    assert.equal(route.request().postData(), null)
    installs++
    if (installs === 2) cliState = 'ready'
    return route.fulfill({ json: { state: installs === 1 ? 'failed' : cliState } })
  })
  await click('Connect Codex')
  await button('Install Codex CLI').waitFor()
  assert.equal(installs, 0)
  assert.equal(await button('Sign in with ChatGPT').count(), 0)
  await check()
  await click('Install Codex CLI')
  await page.getByText(/WinGet failed or was cancelled/).waitFor()
  await click('Install Codex CLI')
  await button('Sign in with ChatGPT').waitFor()
  assert.equal(await button('Install Codex CLI').count(), 0)
  assert.equal(
    calls.some((c) => /\/api\/(account|signin|scan)$/.test(c)),
    false,
  )
  await click('Close')
  await page.setViewportSize({ width: 1366, height: 768 })
  cliState = 'manual'
  await click('Connect Codex')
  const guide = page.getByRole('link', { name: /Install Codex CLI via OpenAI/ })
  await guide.waitFor()
  assert.equal(await guide.getAttribute('href'), 'https://developers.openai.com/codex/cli/')
  await check()
  cliState = 'ready'
  await click('Check again')
  await button('Sign in with ChatGPT').waitFor()
  assert.equal(installs, 2)
  await click('Close')
  await click('Use local data')
  assert.equal(
    calls.some((c) => /\/api\/(account|signin|scan)$/.test(c)),
    false,
  )
  await click('Read sessions')
  await page.getByText('No activity found').waitFor()
  await check()
  await mkdir(sessions)
  const records = [
    {
      type: 'session_meta',
      payload: { id: 'fake-private-session', cwd: '/fake/fake-private-project' },
    },
    { type: 'response_item', payload: { text: 'fake-private-prompt' } },
    {
      type: 'token_usage_record',
      timestamp: instant.toISOString(),
      payload: {
        response_id: 'fake-private-response',
        model: 'sample-model',
        usage: { input_tokens: 125, output_tokens: 18 },
      },
    },
  ]
    .map((r) => JSON.stringify(r))
    .join('\n')
  await writeFile(sample, records)
  await click('Rescan')
  const reply = page.waitForResponse((r) => r.url().endsWith('/api/scan'))
  await click('Read sessions')
  assert.equal((await (await reply).text()).includes('fake-private'), false)
  await page.getByText('Project 01', { exact: true }).last().waitFor()
  await page.getByText(/Cache counts available/).waitFor()
  await check()
  await click('Clear data')
  await page.getByText('Demo data').waitFor()
  assert.equal(await readFile(sample, 'utf8'), records)
  assert.equal(await readFile(canary, 'utf8'), 'untouched')
  assert.equal(hits, 0)
  // Simulate the provider entirely inside this test. Never invoke a real login.
  await page.route('**/api/account', (route) => route.fulfill({ json: { state: 'signed_out' } }))
  await page.route('**/api/signin', (route) =>
    route.fulfill({
      json: {
        state: 'connected',
        at: instant.getTime() / 1000,
        week: { used: 27, at: instant.getTime() / 1000, reset: instant.getTime() / 1000 + 86400 },
      },
    }),
  )
  await click('Connect Codex')
  await click('Use signed-in Codex')
  await page.getByText(/No connected account/).waitFor()
  await click('Sign in with ChatGPT')
  await page.getByText('73%', { exact: true }).waitFor()
  await page.getByText('Local sessions are optional').waitFor()
  assert.equal(await page.locator('.metric').count(), 0)
  await check()
  await click('Clear data')
  await page.getByText('Demo data').waitFor()
  const info = await (await fetch(url + '/api/info')).json()
  for (const headers of [
    {},
    { Origin: url },
    { Origin: 'https://example.org', 'X-QuotaStride': info.key },
  ]) {
    for (const endpoint of ['/api/scan', '/api/cli', '/api/install']) {
      const r = await fetch(url + endpoint, { method: 'POST', headers })
      assert.equal(r.status, 403)
    }
  }
  for (const path of ['/app.py', '/.git/config', '/reader.py', '/api/scan', '/api/install']) {
    assert.equal((await fetch(url + path)).status, 404)
  }
  assert.deepEqual(failures, [])
  console.log(
    'Passed desktop, mobile, demo isolation, session consent, empty state, rescan, clear and origin checks.',
  )
} finally {
  if (browser) await browser.close()
  stub.close()
  app.kill()
  await rm(root, { recursive: true, force: true })
}
