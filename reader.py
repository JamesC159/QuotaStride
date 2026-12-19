"""Reduce Codex session records to daily counts. Imported only on request."""

from contextlib import closing
from datetime import datetime
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import sqlite3
import stat
import time


def _time(value):
    if not isinstance(value, str):
        raise ValueError
    return int(datetime.fromisoformat(value).timestamp())


def _count(value):
    return value if type(value) is int and 0 <= value <= 10**12 else None


def _weekly(payload, at):
    limits = payload.get("rate_limits")
    if not isinstance(limits, dict):
        return
    if limits.get("limit_id", limits.get("limitId")) not in (None, "codex"):
        return
    for key in ("primary", "secondary"):
        item = limits.get(key)
        if not isinstance(item, dict):
            continue
        if item.get("window_minutes", item.get("windowDurationMins")) != 10080:
            continue
        used = item.get("used_percent", item.get("usedPercent"))
        reset = item.get("resets_at", item.get("resetsAt"))
        if (type(used) in (int, float) and 0 <= used <= 100
                and type(reset) in (int, float) and 0 < reset < 10**10):
            return {"at": at, "used": used, "reset": reset}


def _files(folder):
    """Skip links and Windows reparse points at and below each session root."""
    try:
        info = folder.lstat()
        if stat.S_ISLNK(info.st_mode) or getattr(info, "st_file_attributes", 0) & 1024:
            return
        if stat.S_ISDIR(info.st_mode):
            for child in folder.iterdir():
                yield from _files(child)
        elif stat.S_ISREG(info.st_mode) and folder.suffix == ".jsonl":
            yield folder
    except FileNotFoundError:
        return


def _records(path):
    # Bound memory for large embedded images and ignore unrelated event bodies.
    with path.open("rb") as stream:
        while chunk := stream.readline(1024 * 1024):
            if not chunk.endswith(b"\n") and len(chunk) == 1024 * 1024:
                while chunk and not chunk.endswith(b"\n"):
                    chunk = stream.readline(1024 * 1024)
                yield None
                continue
            if not any(tag in chunk[:4096] for tag in
                       (b'"session_meta"', b'"turn_context"', b'"token_usage_record"', b'"token_count"')):
                continue
            try:
                row = json.loads(chunk)
                if isinstance(row, dict) and isinstance(row.get("payload"), dict):
                    yield row
            except (ValueError, RecursionError):
                yield None


def _reduce(path, db, summary, projects, show_names):
    session = None
    model = "Unknown"
    project = "Unassigned"
    last_total = None
    for row in _records(path):
        if not row:
            summary["skipped"] += 1
            continue
        kind, data = row.get("type"), row["payload"]
        if kind == "session_meta":
            session = data.get("id")
            if not isinstance(session, str) or not session:
                session = None
                continue
            folder = data.get("cwd")
            if isinstance(folder, str) and folder:
                folder = folder.replace("\\", "/").rstrip("/")
                if folder not in projects:
                    label = f"Project {len(projects)+1:02}"
                    if show_names:
                        name = " ".join(folder.split("/")[-1].split())[:64]
                        if name:
                            label = f"{name} · {len(projects)+1:02}"
                    projects[folder] = label
                project = projects[folder]
            continue
        if kind == "turn_context":
            model = data.get("model")
            continue
        direct = kind == "token_usage_record"
        if not direct and not (kind == "event_msg" and data.get("type") == "token_count"):
            continue
        try:
            at = _time(row.get("timestamp"))
            day = datetime.fromtimestamp(at).date().isoformat()
        except (ValueError, TypeError, OSError, OverflowError):
            summary["skipped"] += 1
            continue
        if not session or (direct and data.get("thread_id", session) != session):
            continue
        window = _weekly(data, at)
        if window and (not summary["week"] or at >= summary["week"]["at"]):
            summary["week"] = window
        if direct:
            usage = data.get("usage")
            model = data.get("model") or model
            identity = data.get("response_id") or row.get("ordinal")
        else:
            info = data.get("info")
            if not isinstance(info, dict):
                continue
            usage = info.get("last_token_usage")
            total = info.get("total_token_usage")
            identity = _count(total.get("total_tokens")) if isinstance(total, dict) else None
            if identity is not None and last_total == identity:
                continue
            last_total = identity
        if not isinstance(usage, dict):
            summary["skipped"] += 1
            continue
        inp, out, cached = (_count(usage.get(k)) for k in
                            ("input_tokens", "output_tokens", "cached_input_tokens"))
        if inp is None or out is None:
            summary["skipped"] += 1
            continue
        if cached is not None and cached > inp:
            cached = None
        if type(identity) not in (str, int):
            identity = row["timestamp"]
        if not isinstance(model, str) or not re.fullmatch(r"[a-zA-Z0-9_.:-]{1,64}", model):
            model = "Unknown"
        # Prefer dedicated records per session. A parallel token_count stream can
        # mirror those same calls and must never be added a second time.
        key = sha256(session.encode("utf-8", "replace")).digest()
        ref = sha256(str(identity).encode("utf-8", "replace")).digest()
        db.execute("INSERT OR IGNORE INTO events VALUES (?,?,?,?,?,?,?,?,?)",
                   (key, direct, ref, day, project, model, inp, out, cached))


def scan(home=None, show_names=False):
    if home is None:
        home = Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex")
    summary = {"week": None, "skipped": 0, "files": 0, "rows": [], "scanned": int(time.time())}
    projects = {}
    with closing(sqlite3.connect(":memory:")) as db:
        db.executescript("""
            PRAGMA temp_store=MEMORY;
            CREATE TABLE events(session BLOB, direct INT, ref BLOB, day TEXT, project TEXT,
              model TEXT, inp INT, output INT, cached INT, PRIMARY KEY(session,direct,ref));
        """)
        for area in ("sessions", "archived_sessions"):
            try:
                for file in sorted(_files(Path(home) / area)):
                    try:
                        _reduce(file, db, summary, projects, show_names)
                        summary["files"] += 1
                    except OSError:
                        summary["skipped"] += 1
            except OSError:
                summary["skipped"] += 1
        db.row_factory = sqlite3.Row
        summary["rows"] = [dict(r) for r in db.execute("""
            WITH preferred AS (SELECT session, MAX(direct) AS direct FROM events GROUP BY session)
            SELECT day, project, model, COUNT(*) AS requests, SUM(inp) AS input,
                   SUM(output) AS output, COALESCE(SUM(cached),0) AS cached,
                   SUM(CASE WHEN cached IS NULL THEN 0 ELSE inp END) AS eligible,
                   COUNT(cached) AS measured
            FROM events JOIN preferred USING(session,direct)
            GROUP BY day,project,model ORDER BY day,project,model
        """)]
    return summary
