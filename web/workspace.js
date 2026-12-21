"use strict";
const initial = `
id,material,collected,received,actor
QC-101,Label card,2026-01-05,2026-01-06,Tech A
QC-102,,2026-01-07,2026-01-08,Tech A
QC-103,Record B,2026-01-09,2026-01-08,Tech B
qc-101,Record C,2026-01-12,2026-01-13,Tech C
`.trim();
const corrected = initial
  .replace("102,,", "102,Reference sheet,")
  .replace("01-09,2026-01-08", "01-09,2026-01-10")
  .replace("qc-101", "QC-104");
const editor = $("#batchText"),
  pick = $("#pick");
editor.value = initial;
let checked = null;
function invalidate() {
  checked = null;
  $("#append").disabled = true;
  $("#issues").replaceChildren();
  $("#quality").textContent = "Check rows before importing.";
}
function inspect() {
  invalidate();
  try {
    const records = parse(editor.value);
    check(records.length <= 1000, "Check at most 1,000 rows per batch.");
    check(
      Object.keys(records[0]).sort().join(",") === "actor,collected,id,material,received",
      "Use the five headers from the exercise.",
    );
    const seen = new Set(current.state.rows.map((r) => r.id)),
      problems = [],
      entries = [];
    for (const [index, row] of records.entries()) {
      try {
        const entry = stamp("add", row);
        const record = batch(model, [], [entry]).state.rows[0];
        check(!seen.has(record.id), "Duplicate ID " + record.id);
        seen.add(record.id);
        entries.push(entry);
      } catch (e) {
        problems.push("Row " + (index + 2) + " · " + e.message.replace(/^Operation 1 · /, ""));
      }
    }
    $("#quality").textContent =
      entries.length +
      " of " +
      records.length +
      " valid. " +
      (problems.length ? "Fix all flagged rows. Nothing saved." : "Ready to add.");
    $("#issues").replaceChildren(...problems.map((t) => element("li", t)));
    if (!problems.length) {
      checked = entries;
      $("#append").disabled = false;
    }
  } catch (e) {
    $("#quality").textContent = e.message;
  }
}
// The two editors keep independent drafts. Only the active editor offers a commit.
function switchIntake(grid) {
  $("#gridView").hidden = !grid;
  $("#csvView").hidden = grid;
  $("#gridMode").setAttribute("aria-pressed", String(grid));
  $("#csvMode").setAttribute("aria-pressed", String(!grid));
  $("#activeBatch").textContent = grid
    ? "Grid draft active. Open a file or reload the CSV draft to replace these rows."
    : "CSV draft active. Changes apply to this batch only. Your grid draft is retained.";
  if (!grid) inspect();
}
$("#gridMode").onclick = () => switchIntake(true);
$("#csvMode").onclick = () => switchIntake(false);
switchIntake(true);
editor.oninput = invalidate;
$("#checkBatch").onclick = inspect;
$("#clean").onclick = () => {
  editor.value = corrected;
  inspect();
};
$("#append").onclick = () => {
  if (!checked) return;
  const n = checked.length;
  try {
    commit(checked);
    $("#quality").textContent = n + " records added.";
  } catch (e) {
    $("#quality").textContent = e.message;
  }
};
function focusRecord() {
  const r = current.state.rows.find((r) => r.id === pick.value);
  $("#steps").replaceChildren();
  $("#trail").replaceChildren();
  $("#state").textContent = r
    ? r.stage.toUpperCase() + " · " + r.material
    : "Open practice data for a hold, or add the corrected batch.";
  if (!r) return;
  for (const stage of steps[r.stage]) {
    $("#steps").append(
      button("Move to " + stage, () => {
        action = "move";
        form();
        $("#entry [name=id]").value = r.id;
        $("#entry [name=stage]").value = stage;
        $("#entry [name=actor]").focus();
      }),
    );
  }
  for (const e of current.events.filter((e) => e.data.id === r.id)) {
    $("#trail").append(
      element(
        "li",
        [day(e.at), e.data.stage || "received", e.data.actor, e.data.note || "Intake"].join(" · "),
      ),
    );
  }
}
function refreshLab(pack) {
  if (checked) invalidate();
  pick.replaceChildren(...pack.state.rows.map((x) => new Option(x.id, x.id)));
  if (pack.events.length) pick.value = pack.events.at(-1).data.id;
  pick.disabled = $("#handoff").disabled = !pack.events.length;
  focusRecord();
}
$("#handoff").onclick = () => saveFile("workspace.json", encode(current));
pick.onchange = focusRecord;
refreshLab(current);
inspect();
