# Sample intake

[Open the demo](https://vivekp088.github.io/apps/samples/) · [Source revision](https://github.com/Vivekp088/laboratory-sample-validation/tree/1393798a3db37d4b970a025cba3bc0747441449f) · [Verification file](https://github.com/Vivekp088/laboratory-sample-validation/blob/1393798a3db37d4b970a025cba3bc0747441449f/web/test.cjs)

## How should sample intake handle duplicates and records that need review?

Normalizing identifiers before checking duplicates keeps case variants from entering the register as distinct samples.

![Sample intake application, captured on 28 December 2026](screen.jpg)

## How it works

```mermaid
flowchart LR
  N0["Intake rows"] --> N1["Normalize identifiers"] --> N2["Apply validation rules"] --> N3["Record disposition"]
```

## Reproduce the observation

Load practice records. Review each exception and compare two IDs differing only in capitalization in a local test file.

Check for a duplicate after case normalization. A reviewer should be able to distinguish a malformed record from a held sample.

## Scope and limitations

The synthetic exercise has no regulated data or validated laboratory system connection.

The screenshot records the public demo on 28 December 2026. The linked checks cover the source revision. The hosted demo may change independently.

## Build evidence

- [CodeQL](https://github.com/Vivekp088/laboratory-sample-validation/actions/runs/51236493959) · success
- [Policy tests](https://github.com/Vivekp088/laboratory-sample-validation/actions/runs/51236493926) · success
- [Browser model](https://github.com/Vivekp088/laboratory-sample-validation/actions/runs/51236493830) · success
