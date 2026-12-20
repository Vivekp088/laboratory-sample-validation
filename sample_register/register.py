"""Local sample register. Use synthetic identifiers only."""
import argparse
import json
import re
import sqlite3
from datetime import date

FLOW = {'received': ('review', 'hold'), 'review': ('hold', 'verified'),
        'hold': ('review',), 'verified': ('archived',), 'archived': ()}


def connect(path):
    db = sqlite3.connect(path, isolation_level='IMMEDIATE')
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys=ON')
    db.executescript("""
    CREATE TABLE IF NOT EXISTS samples(
      id TEXT PRIMARY KEY, material TEXT NOT NULL, collected TEXT NOT NULL,
      received TEXT NOT NULL CHECK(received>=collected),
      state TEXT NOT NULL CHECK(state IN ('received','review','hold','verified','archived')));
    CREATE TABLE IF NOT EXISTS events(
      seq INTEGER PRIMARY KEY, sample TEXT REFERENCES samples(id), action TEXT NOT NULL,
      actor TEXT NOT NULL, note TEXT NOT NULL, stamp TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TRIGGER IF NOT EXISTS keep_history BEFORE DELETE ON events
      BEGIN SELECT RAISE(ABORT,'history is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS fixed_history BEFORE UPDATE ON events
      BEGIN SELECT RAISE(ABORT,'history is append-only'); END;
    """)
    return db


def required(value):
    if not isinstance(value, str) or not value.strip():
        raise ValueError('A required field is empty')
    return value.strip()


def key(value):
    value = required(value).upper()
    if not re.fullmatch('[A-Z0-9][A-Z0-9-]{0,39}', value):
        raise ValueError('Invalid sample identifier')
    return value


def add(db, sample, material, collected, received, actor):
    sample, actor = key(sample), required(actor)
    collected, received = [date.fromisoformat(x) for x in (collected, received)]
    if received < collected or received > date.today():
        raise ValueError('Require collection <= receipt <= today')
    with db:
        db.execute("INSERT INTO samples VALUES (?,?,?,?,'received')",
                   (sample, required(material), collected.isoformat(), received.isoformat()))
        db.execute("INSERT INTO events(sample,action,actor,note) VALUES (?,'received',?,'Intake')",
                   (sample, actor))


def move(db, sample, target, actor, note):
    sample, actor, note = key(sample), required(actor), required(note)
    with db:
        db.execute('BEGIN IMMEDIATE')
        row = db.execute('SELECT state FROM samples WHERE id=?', (sample,)).fetchone()
        if not row or target not in FLOW[row['state']]:
            raise ValueError('Unknown sample or invalid transition')
        db.execute('UPDATE samples SET state=? WHERE id=?', (target, sample))
        db.execute('INSERT INTO events(sample,action,actor,note) VALUES (?,?,?,?)',
                   (sample, target, actor, note))


def history(db, sample):
    return [dict(r) for r in db.execute('SELECT * FROM events WHERE sample=? ORDER BY seq', (key(sample),))]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--db', default='samples.sqlite')
    commands = parser.add_subparsers(dest='cmd', required=True)
    for cmd, args in [('add','sample material collected received actor'),
                      ('move','sample state actor note'), ('history','sample'), ('list','')]:
        entry = commands.add_parser(cmd)
        for field in args.split():
            entry.add_argument(field)
    a = parser.parse_args()
    db = connect(a.db)
    try:
        if a.cmd == 'add':
            add(db, a.sample, a.material, a.collected, a.received, a.actor)
        elif a.cmd == 'move':
            move(db, a.sample, a.state, a.actor, a.note)
        rows = [dict(r) for r in db.execute('SELECT * FROM samples ORDER BY id')] if a.cmd == 'list' else history(db, a.sample)
        print(json.dumps(rows, indent=2))
    except (ValueError, sqlite3.Error) as error:
        parser.error(str(error))
    finally:
        db.close()


if __name__ == '__main__':
    main()
