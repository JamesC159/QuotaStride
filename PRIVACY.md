# Privacy in QuotaStride

**I do not collect your data through QuotaStride.** There is no developer-operated backend, analytics service, crash reporter, tracking pixel or advertising SDK. The UI, fonts and icons ship with the app. You choose whether to connect an account or read local sessions. Neither is required.

## Your computer

- **Demo** generates synthetic data in your browser. The Python server listens on `127.0.0.1` only. As with other local tools, software running on the same computer could access it. Do not expose the port to a network or use a shared machine you do not trust.
- **Read sessions** scans JSONL files under the Codex `sessions` and `archived_sessions` directories in `CODEX_HOME` or the default `.codex` folder. These files may contain highly sensitive text. The reader processes them locally, reads usage metadata and leaves the originals unchanged. It uses temporary in-memory SQLite tables to collapse duplicates. It does not send prompts, answers, code or session files to the developer or to OpenAI.
- **Dashboard data** includes local dates, usage totals, model labels, optional weekly readings and project aliases. Showing folder names is opt-in. Even aliases and usage patterns can be sensitive. Keep real screenshots private.
- **Clear data** replaces the current snapshot with sample data. Reload or close the tab to discard its state and target. Stop the Python process with Ctrl+C. QuotaStride creates no persistent usage database. It does not erase original Codex files, browser history or operating system records.

## Optional CLI setup

Opening **Connect Codex** checks local executable paths. It does not run Codex or contact a service. If the CLI is missing, **Install Codex CLI** starts Windows Package Manager (WinGet) only when you select it. WinGet contacts its package source and downloads the OpenAI CLI from GitHub. QuotaStride sends no session data with the installation. Installing the CLI does not sign you in.

If WinGet is unavailable, the manual installation link opens OpenAI's website. The CLI remains installed if you close QuotaStride or clear dashboard data. You can remove it separately through Windows.

## When you choose to connect

**Use signed-in Codex**, **Sign in with ChatGPT** and **Refresh limits** invoke the installed [Codex app server](https://developers.openai.com/codex/app-server/) on this device. Codex can contact OpenAI directly and uses its own settings and credential storage. QuotaStride never asks you to enter account credentials. If sign-in is needed, Codex handles the browser callback and may keep you signed in across apps.

The local adapter processes account status and limit responses in memory. It returns only a status, timestamp and weekly usage numbers to the dashboard. It does not forward identities, balances or authentication links to the developer. Account checks do not upload local sessions. Closing the dashboard does not sign you out of Codex. Use Codex itself to sign out. See [Codex authentication](https://developers.openai.com/codex/auth/) and [OpenAI's privacy policy](https://openai.com/policies/privacy-policy/).

GitHub handles downloads and anything you voluntarily submit to the repository. External links open third-party sites under their own policies. Never post real logs, exports, sign-in URLs, personal information or access keys in a public issue.
