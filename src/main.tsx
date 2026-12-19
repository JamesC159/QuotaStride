import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  LayoutDashboard,
  Folders,
  ChartNoAxesCombined,
  ShieldCheck,
  SlidersHorizontal,
  Check,
  Database,
  TimerReset,
  FlaskConical,
  ArrowRight,
  HardDrive,
  X,
  CalendarDays,
  RefreshCw,
  FolderOpen,
  Target,
  Info,
  LockKeyhole,
  ChevronDown,
  TriangleAlert,
} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import './style.css'
import { days, demo, group, now, pacing, sum, type Snapshot } from './metrics.ts'
import { Activity, Breakdown, Cards, Gauge, Leaders, compact, fmt, pct } from './Charts.tsx'

const pages = [
  { name: 'Overview', icon: LayoutDashboard },
  { name: 'Projects', icon: Folders },
  { name: 'Cache reuse', icon: ChartNoAxesCombined },
]
type Modal = 'target' | 'load' | 'privacy' | 'account' | null
type Account = { state: string; week: Snapshot['week']; at: number }
type CliResult = { state: 'ready' | 'missing' | 'manual' | 'failed' | 'restart' }
type CliState = CliResult['state'] | 'checking' | 'installing' | 'unavailable'
const cliGuide = 'https://developers.openai.com/codex/cli/'
const accountHelp: Record<string, string> = {
  signed_out: 'No connected account. Choose Sign in with ChatGPT below.',
  unsupported:
    'This CLI uses a different authentication method. Use ChatGPT sign-in in Codex to view weekly limits.',
  unavailable: 'The account check did not finish. Check Codex and your network, then retry.',
  cancelled: 'Connection cancelled.',
}
const time = (value: number) =>
  new Date(value * 1000).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
function countdown(left: number) {
  const hours = Math.floor(left / 3600)
  return hours >= 24
    ? Math.floor(hours / 24) + 'd ' + (hours % 24) + 'h'
    : hours + 'h ' + Math.floor((left % 3600) / 60) + 'm'
}

function Allowance({
  data,
  at,
  target,
  edit,
}: {
  data: Snapshot
  at: number
  target: number
  edit: () => void
}) {
  const pace = pacing(data.week, target, at)
  const reading = data.week
  if (!pace || !reading)
    return (
      <section className="hero missing">
        <Gauge value={null} />
        <div>
          <h2>Weekly allowance unavailable</h2>
          <p>
            {reading
              ? 'The recorded window is expired or invalid.'
              : 'No weekly reading was found in these sessions.'}{' '}
            Token totals are still available below.
          </p>
        </div>
      </section>
    )
  const status = pace.stale
    ? 'Stale reading'
    : reading.used >= target
      ? 'Target reached'
      : pace.ahead
        ? 'Above pace'
        : 'On track'
  const good = status === 'On track'
  const paceState = pace.stale ? 'stale' : good ? 'on-track' : 'over'
  return (
    <section className="hero">
      <div className="balance">
        <Gauge value={pace.remaining} />
        <div>
          <h2>Weekly allowance</h2>
          <div className="balanceValue">{pct(reading.used)} used</div>
          <span className={'pill ' + (pace.stale ? 'warn' : good ? 'good' : 'over')}>
            {good ? <Check size={14} /> : <TriangleAlert size={14} />}
            {status}
          </span>
        </div>
      </div>
      <section className="pace">
        <div className="row">
          <span>
            <Target size={16} />
            Weekly target
          </span>
          <button onClick={edit} aria-label="Change weekly target">
            {target}% <SlidersHorizontal size={14} />
          </button>
        </div>
        <div
          className="meter"
          data-pace={paceState}
          title={'Week elapsed ' + pct(100 * pace.elapsed)}
        >
          <div style={{ width: reading.used + '%' }} />
          <i style={{ left: target + '%' }} />
        </div>
        <small>
          {pace.stale
            ? 'Last seen ' + time(reading.at)
            : pct(100 * pace.elapsed) + ' of the week elapsed'}
        </small>
      </section>
      <section className="reset">
        <span>
          <TimerReset size={16} />
          Resets in
        </span>
        <strong>{countdown(pace.left)}</strong>
        <small>{time(reading.reset)}</small>
      </section>
    </section>
  )
}

async function post<T>(path: string, names = false): Promise<T> {
  const { app, key } = await (await fetch('/api/info', { cache: 'no-store' })).json()
  if (app !== 'quotastride' || typeof key !== 'string') throw Error()
  const response = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'X-QuotaStride': key, 'X-Folder-Names': names ? 'yes' : 'no' },
  })
  if (!response.ok) throw Error()
  return response.json()
}

function CliSetup({
  state,
  install,
  retry,
}: {
  state: Exclude<CliState, 'ready'>
  install: () => void
  retry: () => void
}) {
  if (state === 'checking') return <p role="status">Checking for Codex CLI on this computer…</p>
  if (state === 'installing')
    return (
      <p role="status">
        Installing Codex CLI. Follow the prompts in the WinGet window. QuotaStride will check again
        when it closes.
      </p>
    )
  const canInstall = state === 'missing' || state === 'failed'
  return (
    <>
      {state === 'unavailable' ? (
        <p role="alert">Unable to check for Codex CLI. Make sure QuotaStride is still running.</p>
      ) : state === 'restart' ? (
        <p role="status">
          WinGet finished, but Codex CLI is not visible yet. Restart QuotaStride and check again.
        </p>
      ) : (
        <>
          <p>
            Codex CLI wasn’t found. Install it to sign in with ChatGPT and check account limits. The
            demo and local session import work without it.
          </p>
          {state === 'failed' && (
            <p role="alert">WinGet failed or was cancelled. Try again or use the setup guide.</p>
          )}
          {canInstall ? (
            <>
              <p>
                WinGet will download <strong>OpenAI.Codex</strong> from OpenAI’s GitHub releases and
                install it for your Windows user. This does not sign you in.
              </p>
              <button className="primary" onClick={install}>
                Install Codex CLI
              </button>
            </>
          ) : (
            <>
              <p>WinGet is unavailable. Use OpenAI’s setup guide, then check again.</p>
              <a className="primary installGuide" href={cliGuide} target="_blank" rel="noreferrer">
                Install Codex CLI via OpenAI ↗
              </a>
            </>
          )}
        </>
      )}
      <button className="outline" onClick={retry}>
        Check again
      </button>
      {state !== 'manual' && (
        <a className="setupLink" href={cliGuide} target="_blank" rel="noreferrer">
          OpenAI setup guide ↗
        </a>
      )}
    </>
  )
}

function App() {
  const [data, setData] = useState<Snapshot>(() => demo(now()))
  const [at, setAt] = useState(now)
  const [local, setLocal] = useState(false)
  const [account, setAccount] = useState<Account | null>(null)
  const [message, setMessage] = useState('')
  const [cli, setCli] = useState<CliState>('checking')
  const [signing, setSigning] = useState(false)
  const [scanned, setScanned] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [page, setPage] = useState(0)
  const [range, setRange] = useState(7)
  const [project, setProject] = useState('')
  const [target, setTarget] = useState(90)
  const [draft, setDraft] = useState(90)
  const [names, setNames] = useState(false)
  const [modal, setModal] = useState<Modal>(null)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const timer = setInterval(() => setAt(now()), 30000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (modal) dialog.current?.showModal()
    else dialog.current?.close()
  }, [modal])

  useEffect(() => {
    if (modal !== 'account' || cli !== 'checking') return
    let current = true
    post<CliResult>('cli').then(
      (result) => {
        if (current) setCli(result.state)
      },
      () => {
        if (current) setCli('unavailable')
      },
    )
    return () => {
      current = false
    }
  }, [modal, cli])

  async function installCli() {
    setBusy(true)
    setCli('installing')
    try {
      const result = await post<CliResult>('install')
      setCli(result.state)
      if (result.state === 'ready') setMessage('Codex CLI is ready. Choose how to connect.')
    } catch {
      setCli('unavailable')
    } finally {
      setBusy(false)
    }
  }

  function navigate(i: number) {
    setPage(i)
    window.scrollTo(0, 0)
  }
  function open(kind: Modal) {
    if (kind === 'account') setCli('checking')
    setMessage('')
    setError(false)
    setDraft(target)
    setModal(kind)
  }
  function reset(sample: Snapshot, isLocal: boolean) {
    setData(sample)
    setAt(now())
    setLocal(isLocal)
    setProject('')
    setRange(7)
    if (!isLocal) {
      setNames(false)
      setAccount(null)
      setScanned(false)
    }
    setModal(null)
    navigate(0)
  }
  async function load() {
    setBusy(true)
    setError(false)
    try {
      reset(await post<Snapshot>('scan', names), true)
      setScanned(true)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  async function connect(signIn: boolean) {
    setBusy(true)
    setSigning(signIn)
    setMessage('')
    try {
      const value = await post<Account>(signIn ? 'signin' : 'account')
      if (value.state === 'missing') {
        setCli('checking')
        return
      }
      if (value.state !== 'connected') {
        setMessage(accountHelp[value.state] || accountHelp.unavailable)
        return
      }
      setAccount(value)
      reset(
        scanned ? data : { week: null, scanned: value.at, files: 0, skipped: 0, rows: [] },
        true,
      )
    } catch {
      setMessage(accountHelp.unavailable)
    } finally {
      setBusy(false)
      setSigning(false)
    }
  }
  const allowance = account ? { ...data, week: account.week } : data
  const dates = days(at, range)
  const selected = data.rows.filter(
    (r) => dates.includes(r.day) && (!project || r.project === project),
  )
  const timeline = dates.map((key) => sum(selected.filter((s) => s.day === key)))
  const total = sum(timeline)
  const pace = pacing(allowance.week, target, at)
  const sampleMode = !local
  const projects = group(data.rows, 'project')
  const clear = () => reset(demo(now()), false)
  return (
    <>
      <aside>
        <div className="brand">
          <img width="35" height="35" alt="" src="/mark.svg" />
          QuotaStride
        </div>
        <nav aria-label="Workspace">
          {pages.map(({ name, icon: Icon }, i) => (
            <button
              key={name}
              aria-current={i === page ? 'page' : undefined}
              onClick={() => navigate(i)}
            >
              <Icon size={19} />
              {name}
            </button>
          ))}
        </nav>
        <div className="sideBottom">
          <button onClick={() => open('target')}>
            <Target size={18} />
            Weekly target
          </button>
          <button onClick={() => open('privacy')}>
            <ShieldCheck size={18} />
            Data & privacy
          </button>
          <div className="foot">
            <LockKeyhole size={14} /> Free & open source
          </div>
        </div>
      </aside>
      <main>
        <header>
          <h1>{pages[page].name}</h1>
          <div className="actions">
            <button className="info" aria-label="About your data" onClick={() => open('privacy')}>
              <Info size={18} />
            </button>
            <span className={'pill ' + (sampleMode ? 'sample' : 'live')}>
              {sampleMode ? <FlaskConical size={15} /> : <HardDrive size={15} />}
              {sampleMode ? 'Demo data' : account ? 'Connected' : 'Local snapshot'}
            </span>
            {local && (
              <button className="outline" onClick={clear}>
                Clear data
              </button>
            )}
            <button className="outline" onClick={() => open('load')}>
              {!scanned ? <Database size={16} /> : <RefreshCw size={16} />}
              {!scanned ? 'Use local data' : 'Rescan'}
            </button>
            <button className="primary" onClick={() => open('account')}>
              {account ? <RefreshCw size={16} /> : <ArrowRight size={16} />}
              {account ? 'Refresh limits' : 'Connect Codex'}
            </button>
          </div>
        </header>
        <div className="promise">
          <ShieldCheck size={16} />
          <span>
            Free to use. Session data stays on this device. The developer collects no data.
          </span>
        </div>
        {page === 0 && (
          <>
            <Allowance data={allowance} at={at} target={target} edit={() => open('target')} />
            {pace && !pace.stale && (
              <p className="paceNote">
                <Target size={15} />
                Estimated daily budget
                <b>
                  {pct(Math.min(pace.daily, Math.max(0, target - (allowance.week?.used || 0))))} of
                  weekly allowance
                </b>
                <button title="Pacing details" onClick={() => open('target')}>
                  <Info size={14} />
                </button>
              </p>
            )}
          </>
        )}
        {local && (
          <p className="note">
            {scanned && 'Read ' + data.files + ' local files at ' + time(data.scanned) + '. '}
            {account
              ? 'Codex account checked ' + time(account.at) + '. '
              : data.week && 'Allowance observed ' + time(data.week.at) + '. '}
            {account && !account.week && 'No weekly allowance reported. '}
            {account && scanned && 'Local history may include other accounts. '}
            {data.skipped ? fmt(data.skipped) + ' items skipped. Counts may be incomplete.' : ''}
          </p>
        )}
        <div className="toolbar">
          <h2>{['Usage breakdown', 'Project activity', 'Cache analysis'][page]}</h2>
          <div className="filters">
            <label>
              <FolderOpen size={16} />
              <select
                aria-label="Project"
                value={project}
                onChange={(e) => setProject(e.target.value)}
              >
                <option value="">All projects</option>
                {projects.map((r) => (
                  <option key={r.name}>{r.name}</option>
                ))}
              </select>
              <ChevronDown size={14} />
            </label>
            <label>
              <CalendarDays size={16} />
              <select
                aria-label="Period"
                value={range}
                onChange={(e) => setRange(Number(e.target.value))}
              >
                {[7, 14, 30].map((n) => (
                  <option key={n} value={n}>
                    Last {n} days
                  </option>
                ))}
              </select>
              <ChevronDown size={14} />
            </label>
          </div>
        </div>
        {selected.length === 0 ? (
          <article className="empty panel">
            <FolderOpen size={36} />
            <h2>{scanned ? 'No activity found' : 'Local sessions are optional'}</h2>
            <p>
              {!scanned
                ? 'Account limits and local token activity are separate. Use local data to see project details.'
                : data.rows.length
                  ? 'Try the last 30 days or select all projects.'
                  : 'No supported usage records were found in the local session folders.'}
            </p>
            {local && scanned && (
              <button className="outline" onClick={clear}>
                Return to demo
              </button>
            )}
          </article>
        ) : (
          <>
            <Cards total={total} timeline={timeline} />
            {total.measured < total.requests && (
              <p className="note">
                Cache counts available for {fmt(total.measured)} of {fmt(total.requests)} requests.
                Reuse uses measured input only.
              </p>
            )}
            {page === 0 && (
              <div className="charts">
                <Activity timeline={timeline} dates={dates} />
                <Leaders rows={selected} open={() => navigate(1)} />
              </div>
            )}
            {page === 1 && (
              <>
                <Breakdown
                  rows={selected}
                  field="project"
                  choose={(name) => {
                    setProject(name)
                    navigate(0)
                  }}
                />
                <Breakdown rows={selected} field="model" />
              </>
            )}
            {page === 2 && (
              <>
                <article className="panel explanation">
                  <h3>Where the input went</h3>
                  <p>
                    Cached tokens are already included in input. Reuse is cached input divided by
                    input with a recorded cache count.
                  </p>
                  <div className="segments">
                    {[
                      total.cached,
                      total.eligible - total.cached,
                      total.input - total.eligible,
                    ].map((v, i) => (
                      <div key={i} style={{ width: (v / Math.max(1, total.input)) * 100 + '%' }} />
                    ))}
                  </div>
                  <div className="legend">
                    <span className="dot inputDot" />
                    {compact(total.cached)} cached
                    <span className="dot outputDot" />
                    {compact(total.eligible - total.cached)} uncached
                    <span className="dot gray" />
                    {compact(total.input - total.eligible)} unknown
                  </div>
                </article>
                <Breakdown rows={selected} field="model" />
              </>
            )}
          </>
        )}
        <footer>
          <span>
            {sampleMode
              ? 'Synthetic examples'
              : scanned
                ? 'One-time local import'
                : 'Account snapshot'}{' '}
            · {time(data.scanned)}
          </span>
          <button className="text" onClick={() => open('privacy')}>
            How it works <ArrowRight size={14} />
          </button>
        </footer>
      </main>
      <dialog
        ref={dialog}
        aria-labelledby="title"
        onCancel={(e) => {
          e.preventDefault()
          if (!busy) setModal(null)
        }}
      >
        <button className="close" aria-label="Close" disabled={busy} onClick={() => setModal(null)}>
          <X size={19} />
        </button>
        {modal === 'account' && (
          <>
            <h2 id="title">Connect Codex</h2>
            {cli !== 'ready' ? (
              <CliSetup state={cli} install={installCli} retry={() => setCli('checking')} />
            ) : (
              <>
                <p>
                  Use the Codex CLI on this computer to check weekly limits. If you need to sign in,
                  choose ChatGPT and finish in the official browser window.
                </p>
                <p>
                  <b>The developer collects no data.</b> Codex contacts OpenAI directly and manages
                  your sign-in on this device. QuotaStride receives no passwords and starts no model
                  requests. This action never scans session files.
                </p>
                <p>
                  All features are free. Funding is optional. Your OpenAI account terms still apply.
                  Clear data removes the dashboard snapshot and leaves Codex signed in.
                </p>
                <a href={cliGuide} target="_blank" rel="noreferrer">
                  Codex CLI setup guide ↗
                </a>
                {message && <p role="status">{message}</p>}
                {busy ? (
                  <>
                    <p role="status">
                      {signing
                        ? 'Waiting for Codex. Complete sign-in in your browser if prompted.'
                        : 'Checking your Codex account…'}
                    </p>
                    <button
                      className="outline"
                      onClick={() =>
                        post('cancel').catch(() => setMessage('Could not reach local server.'))
                      }
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button className="primary" onClick={() => connect(false)}>
                      Use signed-in Codex
                    </button>
                    <button className="outline" onClick={() => connect(true)}>
                      Sign in with ChatGPT
                    </button>
                  </>
                )}
              </>
            )}
          </>
        )}
        {modal === 'load' && (
          <>
            <h2 id="title">Read local sessions</h2>
            <p>
              Scan the sessions and archived_sessions folders under CODEX_HOME (normally .codex).
              Files can contain prompts and responses. QuotaStride reads files locally and returns
              daily counts and the latest weekly reading.
            </p>
            <p>
              The developer collects no data. This one-time import stays in memory. Reload the tab
              or choose Clear data to discard it. No account calls or background scans.
            </p>
            <label className="check">
              <input
                type="checkbox"
                disabled={busy}
                checked={names}
                onChange={(e) => setNames(e.target.checked)}
              />
              Show folder names instead of project aliases
            </label>
            {error && <p role="alert">Scan unavailable. Start the local server and try again.</p>}
            <button className="primary" disabled={busy} onClick={load}>
              <Database size={16} />
              {busy ? 'Reading…' : 'Read sessions'}
            </button>
          </>
        )}
        {modal === 'target' && (
          <>
            <h2 id="title">Weekly target</h2>
            <p>
              Set a personal ceiling for the share of your weekly allowance you want to use. This
              setting lasts for this tab and does not change your Codex plan.
            </p>
            <label className="row">
              Usage target <strong>{draft}%</strong>
            </label>
            <input
              type="range"
              aria-label="Usage target"
              min="5"
              max="100"
              step="5"
              value={draft}
              onChange={(e) => setDraft(Number(e.target.value))}
            />
            <p>
              Daily budget divides the gap to your target by days left, capped at the remaining gap.
              Pace compares usage with the share of the week elapsed. Readings older than six hours
              are marked stale.
            </p>
            <button
              className="primary"
              onClick={() => {
                setTarget(draft)
                setModal(null)
              }}
            >
              Save target
            </button>
          </>
        )}
        {modal === 'privacy' && (
          <>
            <h2 id="title">Data & privacy</h2>
            <p>
              <strong>The developer collects no data.</strong> No tracking, ads, analytics, crash
              reports or uploads to the developer. QuotaStride is free with no paid features.
              Financial support is optional.
            </p>
            <p>
              Connect Codex first checks for the CLI locally. Install Codex CLI starts WinGet to
              download the official package. Only an account check or sign-in asks Codex to contact
              OpenAI. Codex manages credentials and may remember your sign-in. Clear data resets
              this dashboard. To sign out of Codex, use Codex itself.
            </p>
            <p>
              Demo data is invented. Only Read sessions scans local files. Imported data stays on
              this computer. Other software on your computer may be able to reach the local service.
            </p>
            <p>
              Weekly allowance reflects a provider reading across the account. Project and date
              filters affect local token counts only. Usage percentages cannot be converted into a
              fixed token or dollar budget.
            </p>
            <p>
              Session totals use the local calendar. Reasoning is part of output. Some Codex
              versions may omit usage records. Counts are estimates when records are incomplete.
            </p>
            <button className="primary" onClick={() => setModal(null)}>
              Done
            </button>
          </>
        )}
      </dialog>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
