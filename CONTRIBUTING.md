# Contributing to Sample intake

[Setup](README.md) · [Browser checks](web/test.cjs) · [Security](.github/SECURITY.md) · [Illustrated case study](docs/case-study/README.md)

## Prevent partial imports

Import a valid practice row followed by a malformed final row. Compare the event history with a copy taken before the import.

**Expected result** — The rejected batch adds no records. A held sample follows the review path. An archived record cannot be reopened by a later edit.

**Regression to try** — Repeat with a quoted delimiter, a broken quote and two IDs differing only by case. Distinguish file errors from sample-level exceptions.

## Reproduce the checks

Run from the repository root after following the setup in the README.

```sh
node --test web/test.cjs
```

On December 28, 2026, at [3f9d1a8](https://github.com/Vivekp088/laboratory-sample-validation/tree/3f9d1a890730510bc650f4328b328f7f13107124), Node 24.24.0 passed 7 checks with no skips in the browser model suite.

Use fictional samples only. The exercise provides no clinical or regulatory validation.

## Submit a change

Include the smallest synthetic input that demonstrates the problem, the expected and actual outcomes, and a regression test. Record the runtime version and any skipped checks. For UI changes, include a keyboard walkthrough and check the narrow layout. Identify the tested commit separately from the public demo, which may be pinned to an earlier revision.
