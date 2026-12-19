import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from reader import scan

STAMP = "2026-01-14T16:00:00Z"
META = {"type": "session_meta", "payload": {"id": "fake-private-session", "cwd": "/fake/hidden-folder"}}
COST = {"input_tokens": 100, "cached_input_tokens": 70, "output_tokens": 20,
        "reasoning_output_tokens": 8, "total_tokens": 120}
COUNT = {"type": "event_msg", "timestamp": STAMP, "payload": {
    "type": "token_count", "info": {"last_token_usage": COST, "total_token_usage": COST},
    "rate_limits": {"secondary": {"window_minutes": 10080, "used_percent": 31, "resets_at": 1768608000}}}}


def record(ref="fake-private-response", **usage):
    return {"type": "token_usage_record", "timestamp": STAMP, "payload": {
        "model": "example-model", "response_id": ref, "thread_id": META["payload"]["id"],
        "usage": {**COST, **usage}}}


class ReaderTest(unittest.TestCase):
    def setUp(self):
        self.home = Path(self.enterContext(TemporaryDirectory()))

    def write(self, *events, folder="sessions"):
        path = self.home / folder / "sample.jsonl"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("\n".join(json.dumps(row) for row in (META, *events)), encoding="utf8")
        return path

    def test_empty(self):
        self.assertEqual(scan(self.home)["rows"], [])

    def test_no_private_fields_or_edits(self):
        secret = {"type": "response_item", "payload": {"content": "fake-private-prompt"}}
        path = self.write(secret, record(), COUNT)
        before = path.read_bytes()
        snapshot = scan(self.home)
        for item in ("fake-private", "hidden-folder", "sample.jsonl", str(self.home)):
            self.assertNotIn(item, json.dumps(snapshot))
        self.assertEqual(before, path.read_bytes())
        self.assertEqual(snapshot["rows"][0]["project"], "Project 01")
        self.assertEqual(snapshot["week"]["used"], 31)

    def test_names_are_optional_and_limited_to_the_last_part(self):
        self.write(record())
        row = scan(self.home, True)["rows"][0]
        self.assertEqual(row["project"], "hidden-folder · 01")

    def test_deduplication_across_archives_and_count_streams(self):
        self.write(record(), COUNT, record("new"))
        self.write(record(), folder="archived_sessions")
        row = scan(self.home)["rows"][0]
        self.assertEqual((row["requests"], row["input"], row["output"]), (2, 200, 40))

    def test_counts_without_dedicated_records(self):
        self.write(COUNT, COUNT, folder="archived_sessions")
        row = scan(self.home)["rows"][0]
        self.assertEqual((row["requests"], row["output"], row["cached"]), (1, 20, 70))

    def test_partial_cache_is_not_zero(self):
        self.write(record(), record("b", cached_input_tokens=None), record("c", cached_input_tokens=101))
        row = scan(self.home)["rows"][0]
        self.assertEqual((row["input"], row["eligible"], row["measured"]), (300, 100, 1))

    def test_malformed_and_large_records(self):
        path = self.write(record(input_tokens=-1))
        with path.open("ab") as f:
            f.write(b'\n{"type":"token_usage_record"\n' + b'x'*1200000 + b'\n')
        snapshot = scan(self.home)
        self.assertEqual(snapshot["skipped"], 3)
        self.assertFalse(snapshot["rows"])

    def test_short_window_ignored(self):
        self.write({**COUNT, "payload": {**COUNT["payload"],
                    "rate_limits": {"primary": {"window_minutes": 300, "used_percent": 88, "resets_at": 1768608000}}}})
        self.assertIsNone(scan(self.home)["week"])

    def test_mismatched_thread(self):
        event = record()
        event["payload"]["thread_id"] = "other"
        self.write(event)
        self.assertFalse(scan(self.home)["rows"])

    def test_no_unrelated_file_reads(self):
        self.write(record(), folder="other")
        with patch.object(Path, "open", side_effect=AssertionError("unexpected read")):
            self.assertFalse(scan(self.home)["rows"])
