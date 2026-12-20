import sqlite3
import unittest
from sample_register.register import add, connect, move, history


class Register(unittest.TestCase):
    def setUp(self):
        self.db = connect(':memory:')
        self.addCleanup(self.db.close)
        self.intake()

    def intake(self, name='QC-1', material='Reference', c='2025-01-02', r='2025-01-03', actor='A'):
        add(self.db, name, material, c, r, actor)

    def change(self, state, note='Record checked'):
        move(self.db, 'QC-1', state, 'B', note)

    def actions(self):
        return [row['action'] for row in history(self.db, 'qc-1')]

    def test_intake(self):
        self.assertEqual(self.actions(), ['received'])

    def test_duplicate(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.intake(' qc-1 ')
        self.assertEqual(len(self.actions()), 1)

    def test_id(self):
        self.assertRaises(ValueError, self.intake, 'bad/id')

    def test_material(self):
        self.assertRaises(ValueError, self.intake, material=' ')

    def test_actor(self):
        self.assertRaises(ValueError, self.intake, actor='')

    def test_calendar(self):
        self.assertRaises(ValueError, self.intake, c='2025-02-29')

    def test_order(self):
        self.assertRaises(ValueError, self.intake, c='2025-03-11')

    def test_future(self):
        self.assertRaises(ValueError, self.intake, r='9999-01-01')

    def test_unknown(self):
        self.assertRaises(ValueError, move, self.db, 'QC-2', 'hold', 'C', 'check')

    def test_skip(self):
        self.assertRaises(ValueError, self.change, 'verified')

    def test_hold_reason(self):
        self.assertRaises(ValueError, self.change, 'hold', ' ')

    def test_hold_blocks(self):
        self.change('hold')
        self.assertRaises(ValueError, self.change, 'verified')

    def test_recovery(self):
        for state in ('hold','review','verified','archived'):
            self.change(state)
        self.assertEqual(self.actions(), ['received','hold','review','verified','archived'])

    def test_closed(self):
        for state in ('review','verified','archived'):
            self.change(state)
        self.assertRaises(ValueError, self.change, 'review')

    def test_history_guard(self):
        for sql in ('DELETE FROM events', "UPDATE events SET actor='Z'"):
            with self.assertRaises(sqlite3.IntegrityError), self.db:
                self.db.execute(sql)

    def test_atomic(self):
        self.db.execute("CREATE TRIGGER fail BEFORE INSERT ON events BEGIN SELECT RAISE(ABORT,'failed'); END")
        self.assertRaises(sqlite3.IntegrityError, self.change, 'review')
        self.assertEqual(self.db.execute('SELECT state FROM samples').fetchone()[0], 'received')
