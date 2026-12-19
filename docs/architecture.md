# How the dashboard works

```text
Generated sample ──────────────────────────────────────────────┐
                                                              ▼
Local session files → read-only parser → in-memory SQLite → local JSON → React
                                                              ▲
Optional account check → installed Codex CLI → weekly limits ──┘
```

The browser starts with a generated sample. Reading either real source replaces the sample. If both real sources are available, the account reading controls the allowance and local files supply activity. The app makes no attempt to link a session to a person.

| Component | Boundary |
| --- | --- |
| `app.py` | Starts a new loopback service on a free port. Only known static assets are served. Data operations require a same-origin POST and an instance-specific header. |
| `reader.py` | Reads JSONL files locally. Aggregates by local calendar day, project and model in an in-memory database that closes after each scan. |
| `account.py` | Uses the documented [Codex app server](https://developers.openai.com/codex/app-server/) over standard input and output. Opens the official sign-in page only on request. Filters the response before it reaches the browser. |
| `src/metrics.ts` | Generates the demo and calculates coverage, reuse and pacing. |
| `src/main.tsx` and `src/Charts.tsx` | Keep the snapshot and filters in tab memory and render the dashboard. |

## Counting and limitations

For each session, dedicated token usage records take precedence over parallel token-count notifications. The reader uses the response identifier or ordinal to deduplicate dedicated records. For older sessions it uses the latest per-request counts and cumulative total as a deduplication key. A timestamp is the fallback when an identifier is missing. Missing identifiers, changed formats, mixed streams or incomplete logs may undercount activity. The reader skips malformed or oversized records and does not extrapolate missing counts.

Weekly pace uses the share of a seven-day period elapsed and the chosen usage target. It stops estimating once the observation becomes stale. Account windows other than the supported weekly window are omitted. A CLI signed in with an API key cannot supply a ChatGPT weekly reading here.

## Troubleshooting

- **Connect Codex** checks the executable search path and the WinGet user links folder. Only **Install Codex CLI** launches the Windows App Installer alias. The local service accepts no installer arguments. It requests only `OpenAI.Codex` from the `winget` source with exact matching, user scope and upgrades disabled. It checks for the executable both before and after running WinGet. Sign-in requires a separate action.
- If you see **No activity found**, try a wider date range. Confirm the CLI and dashboard are using the same Codex home.
- If the account check fails, confirm that an up-to-date Codex CLI is on your PATH. Try the sign-in button only if you want to authenticate. Managed or custom providers may be unsupported.
- To avoid opening the browser automatically, use `py -3 app.py --headless`. The terminal prints the local address. A requested port that is already occupied fails without interacting with the other service.
