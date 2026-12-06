"""Append actual reviewer labels locally and export them for an offline training cycle."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3


def connect(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path)
    connection.execute("""CREATE TABLE IF NOT EXISTS reviews (
        review_id TEXT PRIMARY KEY, task_id TEXT NOT NULL,
        label TEXT NOT NULL, recorded_at TEXT NOT NULL
    )""")
    return connection


def record(connection, review_id, task_id, label):
    with connection:
        connection.execute(
            "INSERT INTO reviews VALUES (?, ?, ?, ?) ON CONFLICT(review_id) DO NOTHING",
            (review_id, task_id, label, datetime.now(timezone.utc).isoformat()),
        )
        original = connection.execute(
            "SELECT task_id, label FROM reviews WHERE review_id=?", (review_id,)).fetchone()
        if original != (task_id, label):
            raise ValueError("Review ID already belongs to a different decision.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path, default=Path("benchmark-cache/reviews.sqlite"))
    commands = parser.add_subparsers(dest="command", required=True)
    add = commands.add_parser("record")
    add.add_argument("review_id")
    add.add_argument("task_id")
    add.add_argument("label", choices=["resolved", "insufficient_evidence", "incorrect_match", "duplicate"])
    commands.add_parser("export")
    args = parser.parse_args()
    connection = connect(args.db)
    try:
        if args.command == "record":
            record(connection, args.review_id, args.task_id, args.label)
        else:
            connection.row_factory = sqlite3.Row
            for row in connection.execute("SELECT * FROM reviews ORDER BY recorded_at, review_id"):
                print(json.dumps(dict(row)))
    finally:
        connection.close()


if __name__ == "__main__":
    main()
