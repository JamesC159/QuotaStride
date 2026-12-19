import http.client
from http.server import ThreadingHTTPServer
import json
import os
from pathlib import Path
import tempfile
from threading import Lock, Thread
import unittest
from unittest.mock import Mock, patch

import account
from app import Dashboard


class SetupApiTest(unittest.TestCase):
    def test_local_setup_endpoints(self):
        with ThreadingHTTPServer(("127.0.0.1", 0), Dashboard) as server:
            server.key = "test-instance"
            server.gate = Lock()
            worker = Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                host = "127.0.0.1"
                headers = {"Origin": f"http://{host}:{server.server_port}", "X-QuotaStride": server.key}

                def post(path, body=None):
                    conn = http.client.HTTPConnection(host, server.server_port, timeout=3)
                    try:
                        conn.request("POST", path, body, headers)
                        reply = conn.getresponse()
                        return reply.status, json.loads(reply.read())
                    finally:
                        conn.close()

                with patch.object(account, "cli_setup", return_value={"state": "missing"}) as setup:
                    self.assertEqual(post("/api/install", b"custom"), (400, {}))
                    self.assertEqual(post("/api/install?name=custom"), (404, {}))
                    setup.assert_not_called()
                    self.assertEqual(post("/api/cli"), (200, {"state": "missing"}))
                    setup.assert_called_once_with(install=False)
                    setup.return_value = {"state": "ready"}
                    self.assertEqual(post("/api/install"), (200, {"state": "ready"}))
                    setup.assert_called_with(install=True)
                    with server.gate:
                        self.assertEqual(post("/api/install"), (409, {}))
                    self.assertEqual(setup.call_count, 2)
            finally:
                server.shutdown()
                worker.join(timeout=3)


class CliSetupTest(unittest.TestCase):
    def setUp(self):
        self.cli = self.enterContext(patch.object(account, "command", side_effect=FileNotFoundError))
        self.manager = self.enterContext(patch.object(account, "winget_executable", return_value="winget.exe"))
        self.run = self.enterContext(patch.object(account.subprocess, "run", return_value=Mock(returncode=0)))

    def test_discovery_only(self):
        self.assertEqual(account.cli_setup(), {"state": "missing"})
        self.run.assert_not_called()

    def test_installed_cli_is_never_upgraded(self):
        self.cli.side_effect = None
        self.assertEqual(account.cli_setup(True), {"state": "ready"})
        self.manager.assert_not_called()
        self.run.assert_not_called()

    def test_no_winget(self):
        self.manager.return_value = None
        for install in (False, True):
            self.assertEqual(account.cli_setup(install), {"state": "manual"})
        self.run.assert_not_called()

    def test_install_rechecks_and_limits_command(self):
        self.cli.side_effect = [FileNotFoundError, ["codex.exe"]]
        self.assertEqual(account.cli_setup(True), {"state": "ready"})
        self.run.assert_called_once()
        self.assertEqual(self.run.call_args.args[0], [
            "winget.exe", "install", "--id", "OpenAI.Codex", "--exact",
            "--source", "winget", "--scope", "user", "--no-upgrade",
        ])
        self.assertFalse(self.run.call_args.kwargs.get("shell"))
        self.assertEqual(self.cli.call_count, 2)

    def test_installer_success_alone_is_not_detection(self):
        self.assertEqual(account.cli_setup(True), {"state": "restart"})

    def test_cancellation_and_startup_errors(self):
        self.run.return_value.returncode = 1
        self.assertEqual(account.cli_setup(True), {"state": "failed"})
        self.run.side_effect = OSError("example private path")
        self.assertEqual(account.cli_setup(True), {"state": "failed"})


class DiscoveryTest(unittest.TestCase):
    def test_user_links_without_path_refresh(self):
        with tempfile.TemporaryDirectory() as folder:
            local = Path(folder)
            link = local / "Microsoft" / "WinGet" / "Links" / ("codex.exe" if os.name == "nt" else "codex")
            link.parent.mkdir(parents=True)
            link.touch(mode=0o700)
            with (patch.object(account, "windows_appdata", return_value=local),
                  patch.object(account.os, "get_exec_path", return_value=["."])):
                self.assertEqual(account.command(), [str(link)])
                self.assertIsNone(account.winget_executable())
                alias = local / "Microsoft" / "WindowsApps" / "winget.exe"
                alias.parent.mkdir()
                alias.touch()
                self.assertEqual(account.winget_executable(), alias)
