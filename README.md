# Laboratory sample tracking & validation

[Launch Sample Register](https://vivekp088.github.io/apps/samples/) · [All applications](https://vivekp088.github.io/apps/)

Track fictional records from receipt through holds, review and archival.

### Browser workflow

Open the link above or download this repository and open `web/index.html` in a modern browser. No installation or account is required. Start with a blank workspace, import the CSV template with your own non-sensitive records, or open practice data to explore the workflow.

Use fictional records only. Check Pending for valid next steps. Resolve a hold through review before verification. Archived records are final. Operator labels are self-reported. This is a documentation exercise only.

Use the table headers to sort, filter the results and export the current selection as CSV. Save a JSON workspace to preserve the full event history. Restoring a workspace replaces the current records after validation. A rejected import leaves the existing records unchanged.

The browser workspace operates independently of the native tools below. Data stays in the local browser profile, without encryption or multi-user controls. File URL persistence varies by browser. Use a single tab and keep backups. The workspace accepts up to 10,000 operations.

Run `node --test web/test.cjs` with Node 22 to verify the browser model and import rules.

---


[Portfolio case study](https://vivekp088.github.io/#samples) · [Register](samples.py) · [16 automated tests](test_samples.py)

A Python and SQLite prototype for tracking records from intake to archival. This public implementation uses synthetic IDs. It tracks documentation status only. It does not process patient information, determine sample suitability or qualify as a validated laboratory system.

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
