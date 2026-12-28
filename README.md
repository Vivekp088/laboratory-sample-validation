# Laboratory Sample Tracking & Validation

[Prevent partial imports · regression guide](CONTRIBUTING.md) · [All 10 demos](https://github.com/Vivekp088/Vivekp088/blob/main/docs/case-studies.md)

[**Illustrated case study**](docs/case-study/README.md) · [Open demo](https://vivekp088.github.io/apps/samples/)

## Repository layout

- `sample_register/` — Python implementation.
- `tests/` — Python regression tests.
- `web/` — existing browser experience.
- Root Python launchers preserve the documented CLI commands.


**Python · SQLite · 2026** · [Launch register](https://vivekp088.github.io/apps/samples/) · [Practice CSV](web/practice.csv)

Check sample intake and follow each decision through a local SQLite register. I wanted to catch two different failures. The first is a bad row entering the register. The second is a valid update losing its history.

## Browser intake rules

Grid, pasted CSV and file import share a parser. Use exactly the five headers in the [practice file](web/practice.csv). Quote fields containing commas and double any embedded quote. The grid and pasted batch accept up to 1,000 records. A file import can use the remaining workspace capacity of 10,000 total operations.

IDs contain 1–40 letters, digits or hyphens, start with a letter or digit and are checked for duplicates in uppercase. Material and operator are required. Dates use YYYY-MM-DD and must satisfy collection ≤ receipt ≤ operation date in UTC. A bad row rejects the entire batch. Correct the draft and validate again. Browser changes stay local until exported.

## Run a quality review

1. Select **Paste CSV**, then **Check rows**. Row 3 lacks a material label, row 4 reverses dates and row 5 repeats QC-101 with different capitalization. The intake stays empty until all four rows pass.
2. Edit the CSV or select **Use corrected example**. Add the validated batch. Select a record and record a hold with a reason. Return through review before verifying it.
3. Download history for SQLite. In the project root, validate the file, import into a new local database and inspect one record.

```sh
python3 import_register.py samples-workspace.json
python3 import_register.py samples-workspace.json --commit practice.sqlite
python3 samples.py --db practice.sqlite history QC-101
python3 -m unittest -v tests.test_samples tests.test_transfer
```

The browser exercise runs separately in local storage. Python replays all events in memory against the state rules and then inserts the records and history together. Existing IDs reject the whole import. Use a separate database for each full snapshot. UTC timestamps come from the browser and operator names are self-reported. Keep a backup and use [Restore Check](https://vivekp088.github.io/apps/assurance/) to compare the recovered file.

**Validation evidence** · [16 core tests](tests/test_samples.py) cover missing fields, duplicate IDs, impossible dates, state transitions, history protection and forced rollback. [Four transfer tests](tests/test_transfer.py) exercise the import boundary. The browser workflow also runs a downloaded workspace through the Python validator in CI.

Use only synthetic paperwork. This is a learning project and makes no clinical or laboratory decisions.

Open `web/index.html` to try the standalone browser tool. Run `node --test web/test.cjs` to exercise its data model.

### Walk through a discrepancy

Run these commands from a fresh checkout using Python 3.11 or later. The local database persists between invocations.

```sh
python samples.py add QC-1 Reference 2025-01-02 2025-01-03 intake
python samples.py move QC-1 hold reviewer "Reference sheet missing"
python samples.py move QC-1 review intake "Reference sheet attached"
python samples.py move QC-1 verified reviewer "Dates and material confirmed"
python samples.py move QC-1 archived records "Review complete"
python samples.py history QC-1
python samples.py list
python -m unittest -v
```

The history returns five ordered events with IDs, UTC timestamps, actors and reasons. Use a fresh database with `--db another.sqlite` before the command to repeat the exercise.

| Current state | Allowed next states |
| --- | --- |
| Received | Review or hold |
| Review | Hold or verified |
| Hold | Review |
| Verified | Archived |
| Archived | None |

A missing document puts the record on hold. Moving straight from hold to verified would skip review, so the register rejects that transition. If writing the history fails, the state update rolls back. The tests deliberately trigger that failure. Operator labels are self-reported. Database owners can alter the file, so the append-only triggers are guardrails for this local prototype.
