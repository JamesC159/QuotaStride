# QuotaStride

Track your weekly Codex allowance, compare projects and see how much input came from cache. QuotaStride runs locally on Windows. **It's free and open source. The developer collects no data.**

**[Download for Windows](https://github.com/JamesC159/QuotaStride/releases/latest/download/QuotaStride-Windows.zip)** · [Full-size overview](docs/overview-44fd70cb2f.png) · [Cache reuse](docs/cache-80aa8444e8.png) · [Mobile layout](docs/mobile-ab2071d73c.png) · [Privacy](PRIVACY.md)

![QuotaStride overview showing 62% of the weekly Codex allowance remaining, green input and red output bars, 86.7% cache reuse and the top five projects](docs/overview-44fd70cb2f.png)

*The demo uses invented projects and synthetic usage. You can explore it without signing in or reading any session files.*

## Read the charts

| Chart | Green | Red |
| --- | --- | --- |
| Weekly allowance | Allowance remaining | Allowance used |
| Weekly target | On track | Above pace or target reached |
| Daily activity in Tokens mode | Input tokens | Output tokens |
| Cache reuse | Cached input | Uncached input |

In the example above, 38% of the allowance is used and the target is 90%. That leaves 52 percentage points to spread over 3 days and 8 hours, or **15.6 percentage points per day** until reset. The daily chart and project rankings respond to the filters. The weekly allowance stays account-wide.

The cache view shows input with missing cache counts in gray. Hover over a daily bar or focus it with the keyboard to see the exact counts.

## Run it on Windows

1. Install [Python 3.11 or newer](https://www.python.org/downloads/windows/) with the Python launcher if you need it.
2. Download the Windows bundle above and extract the ZIP. Use the named bundle for the prebuilt interface.
3. Double-click **Launch.cmd** and leave the terminal open. The dashboard opens in your browser with demo data. Press **Ctrl+C** in the terminal to stop it.

The demo runs on this computer. It needs no Codex account or internet access after installation. The dashboard listens only on a free loopback port.

## Choose what to connect

| Action | What happens |
| --- | --- |
| Explore the demo | Try the filters, weekly target and cache analysis with made-up data. |
| **Connect Codex** → **Install Codex CLI** | If the CLI is missing, install it with WinGet on Windows. You choose whether to sign in afterward. |
| **Connect Codex** → **Use signed-in Codex** | Ask the installed Codex CLI for a weekly reading. This does not scan session files. |
| **Connect Codex** → **Sign in with ChatGPT** | If signed out, finish sign-in in the official browser flow. Codex manages the login. Never paste a password or API key into QuotaStride. |
| **Use local data** → **Read sessions** | Read supported local Codex session files once. Project aliases are on by default. This does not require a connected account. |
| **Clear data** | Drop the dashboard snapshot and return to the demo. The Codex sign-in and original session files stay intact. |

### Set up Codex CLI

Open **Connect Codex**. QuotaStride checks this computer for the CLI. If it finds it, choose an account option. Otherwise select **Install Codex CLI** and follow the prompts in the [WinGet window](https://learn.microsoft.com/en-us/windows/package-manager/winget/install). WinGet installs the `OpenAI.Codex` package for your Windows user. QuotaStride checks again when the installer closes.

If WinGet is unavailable, the button opens [OpenAI’s setup guide](https://developers.openai.com/codex/cli/). After installing, select **Check again**. If the CLI still isn’t detected, confirm `codex --version` works in a new terminal and reopen QuotaStride.

Choose **Refresh limits** to request a new account reading. Codex can connect to OpenAI for authentication and limits. QuotaStride never runs a model turn, buys credits or changes your plan. OpenAI's own terms and usage limits apply.

## Read the numbers

- **Weekly allowance** comes from the connected account or, without a connection, the most recent supported weekly reading in your local sessions. It reflects the account across devices. Project and date filters affect local activity only. Unavailable or expired readings have no budget. Readings older than six hours are flagged as stale.
- **Daily budget** divides the remaining gap to your target by the time left in days, capped at the gap itself. The target is personal guidance. It expires when the tab reloads.
- **Input and output** include cached and reasoning tokens respectively. A request is a recorded usage event. A single user message may generate several. Cache reuse divides cached input by input with valid cache counts. Missing measurements are shown separately.
- **Coverage** depends on the Codex version and available files. Charts cover the last 7, 14 or 30 local calendar days. They can include multiple accounts used on this computer. Tokens cannot reliably predict a bill or a quota percentage.

## Build from source

Use Python 3.11+, Node.js 24 and a current Chrome installation for the browser checks. From a Windows checkout run the following commands.

```powershell
npm ci
npm test
npm run build
npm run test:browser
.\Launch.cmd
```

The server uses Python's standard library. The UI uses React, TypeScript and Vite. The tests use temporary synthetic files and simulated account responses. Read the [architecture notes](docs/architecture.md) and [contribution guide](CONTRIBUTING.md) for details.

## Support

Stars, bug reports using made-up data and pull requests are welcome. No donation or subscription is needed for any feature. [Report security concerns privately](SECURITY.md).

[MIT license](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.txt)

QuotaStride is an independent project. It is not affiliated with or endorsed by OpenAI.
