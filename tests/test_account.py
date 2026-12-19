from contextlib import contextmanager
import json
from threading import Event
import unittest
from unittest.mock import Mock, patch

import account


class AccountTest(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self.identity = {"type": "chatgpt", "email": "private-example", "id": "example-id"}
        self.user = self.identity
        self.limits = {"rateLimitsByLimitId": {"codex": {"limitId": "codex",
                       "primary": {"usedPercent": 12, "windowDurationMins": 10080, "resetsAt": 1800000000},
                       "credits": {"private": "private-example"}}}}

        @contextmanager
        def fake(cancel):
            def request(method, params):
                self.calls.append(method)
                if method == "account/read":
                    return {"account": self.user}
                if method == "account/rateLimits/read":
                    return self.limits
                raise AssertionError

            def login():
                self.calls.append("login")
                self.user = self.identity

            yield request, login

        self.enterContext(patch.object(account, "channel", fake))

    def test_numeric_reading_only(self):
        result = account.snapshot(True, Event())
        self.assertEqual(self.calls, ["account/read", "account/rateLimits/read"])
        self.assertEqual(set(result), {"state", "week", "at"})
        self.assertEqual(set(result["week"]), {"at", "used", "reset"})
        self.assertEqual(result["week"]["used"], 12)
        self.assertNotIn("private-example", json.dumps(result))

    def test_explicit_sign_in_required(self):
        self.user = None
        self.assertEqual(account.snapshot(False, Event()), {"state": "signed_out"})
        self.assertEqual(self.calls, ["account/read"])
        self.assertEqual(account.snapshot(True, Event())["state"], "connected")
        self.assertEqual(self.calls.count("login"), 1)

    def test_no_switch_for_other_auth(self):
        self.user = {"type": "apiKey"}
        self.assertEqual(account.snapshot(True, Event())["state"], "unsupported")
        self.assertEqual(self.calls, ["account/read"])

    def test_missing_weekly_window(self):
        self.limits = {"rateLimits": {"secondary": {"windowDurationMins": 300}}}
        self.assertIsNone(account.snapshot(False, Event())["week"])

    def test_no_error_details(self):
        for error, state in [(FileNotFoundError, "missing"), (account.Cancelled, "cancelled"),
                             (TimeoutError, "unavailable")]:
            with patch.object(account, "channel", Mock(side_effect=error("fake-private"))):
                self.assertEqual(account.snapshot(True, Event()), {"state": state})

    def test_browser_destination(self):
        for url in ("https://auth.openai.com/oauth/authorize", "https://chatgpt.com/"):
            self.assertTrue(account.trusted(url))
        for url in ("http://chatgpt.com", "https://chatgpt.com.example.org/",
                    "https://chatgpt.com@example.org/", "file:///fake", "javascript:void(0)"):
            self.assertFalse(account.trusted(url))
