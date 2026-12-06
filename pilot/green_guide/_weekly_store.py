"""SQLite-backed guest sessions, households and private purchase records."""
from contextlib import contextmanager
from hashlib import sha256
import json
from pathlib import Path
import secrets
import sqlite3
import time

from flask import current_app
from werkzeug.exceptions import Conflict, Forbidden, NotFound, Unauthorized

COOKIE = "green_guide_weekly"
SCHEMA = """
CREATE TABLE IF NOT EXISTS actors(id TEXT PRIMARY KEY, recovery TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS accounts(account TEXT PRIMARY KEY, actor TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, actor TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS spaces(id TEXT PRIMARY KEY, revision INTEGER NOT NULL, state TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS members(space TEXT NOT NULL, actor TEXT NOT NULL, role TEXT NOT NULL, PRIMARY KEY(space,actor));
CREATE TABLE IF NOT EXISTS invites(token TEXT PRIMARY KEY, space TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS shares(token TEXT PRIMARY KEY, snapshot TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS history(id TEXT PRIMARY KEY, actor TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, data TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS history_actor ON history(actor, at DESC);
CREATE TABLE IF NOT EXISTS intents(token TEXT PRIMARY KEY, actor TEXT NOT NULL, space TEXT NOT NULL,
    revision INTEGER NOT NULL, action TEXT NOT NULL, expires INTEGER NOT NULL);
"""


def secret():
    return secrets.token_urlsafe(24)


def digest(token):
    if not isinstance(token, str) or not 20 <= len(token) <= 120:
        return ""
    return sha256(token.encode()).hexdigest()


@contextmanager
def db(write=False):
    path = Path(current_app.config["WEEKLY_DB"])
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path, timeout=10)
    try:
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA journal_mode=WAL")
        connection.executescript(SCHEMA)
        if write:
            connection.execute("BEGIN IMMEDIATE")
        yield connection
        connection.commit()
    finally:
        connection.close()


def identify(connection, token):
    row = connection.execute("SELECT actor FROM sessions WHERE token=? AND expires>?",
                             (digest(token), int(time.time()))).fetchone()
    if not row:
        raise Unauthorized("Start a guest session or restore a saved account.")
    return row["actor"]


def session(connection, actor):
    token = secret()
    connection.execute("INSERT INTO sessions VALUES (?,?,?)", (digest(token), actor, int(time.time()) + 30 * 86400))
    return token


def state_of(connection, actor, space):
    row = connection.execute("""SELECT s.id, s.revision, s.state, m.role FROM spaces s
        JOIN members m ON m.space=s.id WHERE s.id=? AND m.actor=?""", (space, actor)).fetchone()
    if not row:
        raise NotFound("Household unavailable.")
    return {"id": row["id"], "revision": row["revision"], "role": row["role"], **json.loads(row["state"])}


def assert_revision(state, expected):
    if type(expected) is not int or expected != state["revision"]:
        raise Conflict("The household list changed. Refresh before applying your edit.")


def write_state(connection, state):
    state["revision"] += 1
    content = {key: value for key, value in state.items() if key not in {"id", "revision", "role"}}
    connection.execute("UPDATE spaces SET revision=?,state=? WHERE id=?",
                       (state["revision"], json.dumps(content), state["id"]))
    return state


def require_owner(state):
    if state["role"] != "owner":
        raise Forbidden("Only the household owner can do that.")


def append(connection, actor, kind, data):
    eid = secret()
    connection.execute("INSERT INTO history VALUES (?,?,?,?,?)", (eid, actor, kind, int(time.time()), json.dumps(data)))
    return eid


def events(connection, actor, limit=100):
    return [{"id": row["id"], "kind": row["kind"], "at": row["at"], **json.loads(row["data"])}
            for row in connection.execute("SELECT * FROM history WHERE actor=? ORDER BY at DESC,rowid DESC LIMIT ?", (actor, limit))]
