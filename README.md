# QuotaStride

**How much Codex usage do I have left this week, and where are my tokens going?** QuotaStride puts those answers in a local Windows dashboard. Set a weekly target, compare projects and see how much input came from the prompt cache.

[Download the Windows bundle](https://github.com/JamesC159/QuotaStride/releases/latest/download/QuotaStride-Windows.zip) · [Privacy](PRIVACY.md) · [Cache view](docs/cache.png) · [Mobile layout](docs/mobile.png)

**Free and open source. The developer collects no data through QuotaStride.** There is no registration, tracking, advertising or paid tier. Supporting the project is entirely optional.

![QuotaStride demo with an account allowance gauge, daily usage and project breakdown](docs/overview.png)

*All screenshots show invented projects and synthetic usage.*

## Run it on Windows

1. Install [Python 3.11 or newer](https://www.python.org/downloads/windows/) with the Python launcher if you need it.
2. Download the Windows bundle above and extract the ZIP. Use the named bundle for the prebuilt interface.
3. Double-click **Launch.cmd** and leave the terminal open. The dashboard opens in your browser with demo data. Press **Ctrl+C** in the terminal to stop it.

The demo runs on this computer. It needs no Codex account or internet access after installation. The dashboard listens only on a free loopback port.

## Choose what to connect

| Action | What happens |
| --- | --- |
| Explore the demo | Try the filters, weekly target and cache analysis with made-up data. |
| **Connect Codex** → **Use signed-in Codex** | Ask the installed Codex CLI for a weekly reading. This does not scan session files. |
| **Connect Codex** → **Sign in with ChatGPT** | If signed out, finish sign-in in the official browser flow. Codex manages the login. Never paste a password or API key into QuotaStride. |
| **Use local data** → **Read sessions** | Read supported local Codex session files once. Project aliases are on by default. This does not require a connected account. |
| **Clear data** | Drop the dashboard snapshot and return to the demo. The Codex sign-in and original session files stay intact. |

For account features, install the [official Codex CLI](https://developers.openai.com/codex/cli/) and check that `codex --version` works in a new terminal. Restart QuotaStride after installing the CLI. Choose **Refresh limits** to request a new reading. Codex can connect to OpenAI for authentication and limits. QuotaStride never runs a model turn, buys credits or changes your plan. OpenAI's own terms and usage limits apply.

## Read the numbers

- **Weekly allowance** comes from the connected account or, without a connection, the most recent supported weekly reading in your local sessions. It reflects the account across devices. Project and date filters affect local activity only. Unavailable or expired readings have no budget. Readings older than six hours are flagged as stale.
- **Daily budget** estimates how much of the weekly allowance you could use per day until reset. With 38% used, a 90% target and four days left, the estimate is 13 percentage points per day. The target is personal guidance. It expires when the tab reloads.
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
