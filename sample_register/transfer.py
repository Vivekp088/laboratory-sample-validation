"""Validate a fictional browser register and optionally append new samples to SQLite."""
import argparse
import json
import sqlite3
from contextlib import closing
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from .register import connect, add, move


def validate(pack, stage):
    if not isinstance(pack, dict) or pack.get("app") != "samples" or pack.get("version") != 1:
        raise ValueError("Choose a Sample Register workspace JSON")
    events = pack.get("events")
    if not isinstance(events, list) or not 1 <= len(events) <= 10000:
        raise ValueError("Expected 1 to 10,000 events")
    stamps = []
    for index, event in enumerate(events, 1):
        try:
            d = event["data"]
            at = event["at"]
            if type(at) is not int or at < 0:
                raise ValueError("Invalid UTC timestamp")
            stamp = datetime(1970, 1, 1, tzinfo=timezone.utc) + timedelta(milliseconds=at)
            if stamp > datetime.now(timezone.utc):
                raise ValueError("Future event")
            stamps.append(stamp.isoformat())
            if not isinstance(d, dict) or any(not isinstance(x, str) or len(x)>400 for x in d.values()):
                raise ValueError("Expected short text fields")
            if event["action"] == "add":
                for field in ("collected", "received"):
                    if date.fromisoformat(d[field]).isoformat() != d[field]:
                        raise ValueError("Expected YYYY-MM-DD")
                if d["received"] > stamp.date().isoformat():
                    raise ValueError("Receipt after intake event")
                add(stage, d["id"], d["material"], d["collected"], d["received"], d["actor"])
            elif event["action"] == "move":
                move(stage, d["id"], d["stage"], d["actor"], d["note"])
            else:
                raise ValueError("Unknown operation")
        except (TypeError, ValueError, KeyError, sqlite3.Error, OverflowError) as error:
            raise ValueError(f"Event {index} — {error}") from error
    return stamps


def transfer(pack, destination=None):
    with closing(connect(":memory:")) as stage:
        stamps = validate(pack, stage)
        records = stage.execute("SELECT id,material,collected,received,state FROM samples ORDER BY id").fetchall()
        history = stage.execute("SELECT sample,action,actor,note FROM events ORDER BY seq").fetchall()
        if destination is not None:
            with closing(connect(destination)) as db, db:
                db.executemany("INSERT INTO samples(id,material,collected,received,state) VALUES(?,?,?,?,?)", records)
                db.executemany("INSERT INTO events(sample,action,actor,note,stamp) VALUES(?,?,?,?,?)",
                               [(*r,s) for r,s in zip(history, stamps, strict=True)])
        return {"committed": destination is not None, "events": len(history),
                "samples": {r["id"]: r["state"] for r in records}}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workspace", type=Path)
    parser.add_argument("--commit", type=Path, help="Append new IDs only. Omit to validate without writing.")
    args = parser.parse_args()
    try:
        if args.workspace.stat().st_size > 32000000:
            raise ValueError("Workspace exceeds 32 MB")
        print(json.dumps(transfer(json.loads(args.workspace.read_text(encoding="utf-8")), args.commit), indent=2))
    except (OSError, ValueError, sqlite3.Error) as exc:
        parser.error(str(exc))
