"""On-demand Codex CLI discovery, opt-in Windows setup and account snapshots."""

from contextlib import contextmanager
import json
import os
from pathlib import Path
from queue import Empty, Queue
import subprocess
from threading import Thread
import time
from urllib.parse import urlsplit
import webbrowser

from reader import _weekly


def windows_appdata():
    local = os.environ.get("LOCALAPPDATA")
    if os.name == "nt" and local and Path(local).is_absolute():
        return Path(local)
    return None


def command():
    """Find an installed CLI. Never search the working directory or run a shell."""
    windows = os.name == "nt"
    folders = []
    for folder in os.get_exec_path():
        path = Path(folder)
        if path.is_absolute() and path.resolve() != Path.cwd().resolve():
            folders.append(path)
    # An already running server does not inherit the installer's PATH changes.
    local = windows_appdata()
    if local:
        links = local / "Microsoft" / "WinGet" / "Links"
        if links.resolve() != Path.cwd().resolve() and links not in folders:
            folders.append(links)
    for base in folders:
        native = base / ("codex.exe" if windows else "codex")
        if native.is_file() and os.access(native, os.X_OK):
            return [str(native)]
    if windows:
        # npm on Windows normally exposes a .cmd shim. Start its Node entry directly.
        node = next((base / "node.exe" for base in folders if (base / "node.exe").is_file()), None)
        for base in folders:
            script = base / "node_modules" / "@openai" / "codex" / "bin" / "codex.js"
            if node and script.is_file():
                return [str(node), str(script)]
    raise FileNotFoundError


def winget_executable():
    local = windows_appdata()
    if local:
        # Use the Windows App Installer alias, never a command from the browser or cwd.
        alias = local / "Microsoft" / "WindowsApps" / "winget.exe"
        if alias.is_file():
            return alias
    return None


def cli_setup(install=False):
    """Check first, even on an explicit install request. Never upgrade a working CLI."""
    try:
        command()
        return {"state": "ready"}
    except FileNotFoundError:
        pass
    winget = winget_executable()
    if not winget:
        return {"state": "manual"}
    if not install:
        return {"state": "missing"}
    try:
        # Let the user see WinGet's progress and respond to any agreements.
        result = subprocess.run(
            [str(winget), "install", "--id", "OpenAI.Codex", "--exact",
             "--source", "winget", "--scope", "user", "--no-upgrade"],
            cwd=Path.home(), creationflags=getattr(subprocess, "CREATE_NEW_CONSOLE", 0),
            check=False,
        )
    except OSError:
        return {"state": "failed"}
    try:
        command()
        return {"state": "ready"}
    except FileNotFoundError:
        return {"state": "restart" if result.returncode == 0 else "failed"}


def trusted(url):
    if not isinstance(url, str) or not url.isascii() or any(ord(c) < 33 for c in url):
        return False
    parts = urlsplit(url)
    return (parts.scheme == "https" and parts.netloc in {"auth.openai.com", "chatgpt.com"}
            and "\\" not in url and '"' not in url)


class Cancelled(Exception):
    pass


@contextmanager
def channel(cancel):
    args = [*command(), "app-server", "--listen", "stdio://", "-c", "analytics.enabled=false"]
    proc = subprocess.Popen(args, cwd=Path.home(), stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    messages = Queue()

    def listen():
        try:
            for line in proc.stdout:
                try:
                    msg = json.loads(line)
                    if isinstance(msg, dict):
                        messages.put(msg)
                except ValueError:
                    continue
        finally:
            messages.put(None)

    worker = Thread(target=listen, daemon=True)
    worker.start()
    sequence = 0

    def send(method, params, number=None):
        request = {"method": method, "params": params}
        if number is not None:
            request["id"] = number
        proc.stdin.write(json.dumps(request).encode() + b"\n")
        proc.stdin.flush()

    def wait(match, seconds):
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            if cancel.is_set():
                raise Cancelled
            try:
                item = messages.get(timeout=0.25)
            except Empty:
                continue
            if item is None:
                raise ConnectionError
            if match(item):
                return item
        raise TimeoutError

    def request(method, params):
        nonlocal sequence
        sequence += 1
        send(method, params, sequence)
        result = wait(lambda msg: msg.get("id") == sequence and "method" not in msg, 25)
        if "error" in result:
            raise ConnectionError
        return result["result"]

    def login():
        reply = request("account/login/start", {"type": "chatgpt"})
        key = reply["loginId"]
        try:
            if not trusted(reply["authUrl"]) or not webbrowser.open_new_tab(reply["authUrl"]):
                raise ConnectionError
            done = wait(lambda m: m.get("method") == "account/login/completed"
                        and m.get("params", {}).get("loginId") == key, 180)
            if done["params"].get("success") is not True:
                raise ConnectionError
        except Exception:
            send("account/login/cancel", {"loginId": key}, sequence + 1)
            raise

    try:
        request("initialize", {"clientInfo": {"name": "quotastride", "title": "QuotaStride",
                                               "version": "0.1.4"}, "capabilities": {}})
        send("initialized", {})
        yield request, login
    finally:
        try:
            proc.stdin.close()
        except OSError:
            pass
        try:
            proc.wait(timeout=2)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()
        worker.join(timeout=1)
        proc.stdout.close()


def snapshot(allow_login, cancel):
    try:
        with channel(cancel) as (request, login):
            account = request("account/read", {"refreshToken": False}).get("account")
            if not account and allow_login:
                login()
                account = request("account/read", {"refreshToken": False}).get("account")
            if not account:
                return {"state": "signed_out"}
            if str(account.get("type", "")).lower() != "chatgpt":
                return {"state": "unsupported"}
            value = request("account/rateLimits/read", {})
            limits = (value.get("rateLimitsByLimitId") or {}).get("codex") or value.get("rateLimits")
            at = int(time.time())
            # Whitelist the numeric fields. Never forward an account object, URL or CLI error.
            return {"state": "connected", "week": _weekly({"rate_limits": limits}, at), "at": at}
    except FileNotFoundError:
        return {"state": "missing"}
    except Cancelled:
        return {"state": "cancelled"}
    except Exception:
        return {"state": "unavailable"}
