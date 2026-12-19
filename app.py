"""QuotaStride local server. No session access until POST /api/scan."""

import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import secrets
import threading
import webbrowser

STATIC = Path(__file__).resolve().parent / "dist"
TYPES = {".js": "text/javascript", ".css": "text/css", ".html": "text/html",
         ".svg": "image/svg+xml", ".woff2": "font/woff2"}


class Dashboard(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, body, mime="application/json", status=200):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; "
                         "frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'")
        self.end_headers()
        self.wfile.write(body)

    def allowed(self):
        host = f"127.0.0.1:{self.server.server_port}"
        return (self.headers.get("Host") == host
                and self.headers.get("Origin", "http://" + host) == "http://" + host
                and self.headers.get("Sec-Fetch-Site", "none") in ("same-origin", "none"))

    def do_GET(self):
        if not self.allowed():
            return self.reply(b"{}", status=403)
        if self.path == "/api/info":
            return self.reply(json.dumps({"app": "quotastride", "key": self.server.key}).encode())
        name = self.path.partition("?")[0]
        if name not in self.server.assets:
            return self.reply(b"{}", status=404)
        file = self.server.assets[name]
        self.reply(file.read_bytes(), TYPES[file.suffix])

    def do_POST(self):
        if (not self.allowed() or "Origin" not in self.headers
                or self.headers.get("X-QuotaStride") != self.server.key):
            return self.reply(b"{}", status=403)
        if self.path == "/api/cancel":
            self.server.cancel.set()
            return self.reply(b"{}")
        if self.path not in ("/api/scan", "/api/account", "/api/signin", "/api/cli", "/api/install"):
            return self.reply(b"{}", status=404)
        if self.path == "/api/install" and (self.headers.get("Transfer-Encoding")
                                           or self.headers.get("Content-Length", "0") != "0"):
            return self.reply(b"{}", status=400)
        if not self.server.gate.acquire(blocking=False):
            return self.reply(b"{}", status=409)
        try:
            if self.path == "/api/scan":
                from reader import scan
                result = scan(show_names=self.headers.get("X-Folder-Names") == "yes")
            elif self.path in ("/api/cli", "/api/install"):
                from account import cli_setup
                result = cli_setup(install=self.path == "/api/install")
            else:
                from account import snapshot
                self.server.cancel.clear()
                result = snapshot(self.path == "/api/signin", self.server.cancel)
            body = json.dumps(result, allow_nan=False).encode()
        except Exception:
            return self.reply(b'{"error":"Local request failed"}', status=500)
        finally:
            self.server.gate.release()
        self.reply(body)


def serve(port=0):
    if not (STATIC / "index.html").is_file():
        raise SystemExit("Run npm ci and npm run build first, or use the ready-to-run release.")
    server = ThreadingHTTPServer(("127.0.0.1", port), Dashboard)
    server.key = secrets.token_hex(24)
    server.gate = threading.Lock()
    server.cancel = threading.Event()
    server.assets = {"/": STATIC / "index.html", "/mark.svg": STATIC / "mark.svg"}
    for file in (STATIC / "assets").iterdir():
        if file.is_file() and not file.is_symlink() and file.suffix in TYPES:
            server.assets["/assets/" + file.name] = file
    return server


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Explore Codex usage on this computer")
    parser.add_argument("--port", type=int, default=0, help="Use a specific free loopback port")
    parser.add_argument("--headless", action="store_true", help="Skip opening the browser")
    args = parser.parse_args()
    try:
        instance = serve(args.port)
    except OSError:
        raise SystemExit("Cannot bind that local port. Try a different port.")
    with instance:
        url = f"http://127.0.0.1:{instance.server_port}"
        print(url, flush=True)
        if not args.headless:
            webbrowser.open(url)
        print("QuotaStride is running. Press Ctrl+C to stop.", flush=True)
        try:
            instance.serve_forever()
        except KeyboardInterrupt:
            pass
