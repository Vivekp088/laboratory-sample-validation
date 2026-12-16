import {
  ModuleRegistry,
  createGrid,
  ClientSideRowModelModule,
  TextEditorModule,
  TextFilterModule,
  CellStyleModule,
  RenderApiModule,
  GridStateModule,
  RowApiModule,
  themeQuartz,
} from "ag-grid-community";
ModuleRegistry.registerModules([
  ClientSideRowModelModule,
  TextEditorModule,
  TextFilterModule,
  CellStyleModule,
  RenderApiModule,
  GridStateModule,
  RowApiModule,
]);
const cols = ["id", "material", "collected", "received", "actor"],
  log = [],
  errors = new Map(),
  pickRow = $("#recordNumber");
let data = [];
function edit() {
  const r = data[+pickRow.value];
  if (!r) return;
  $("#rowError").textContent = errors.get(r) || "Ready";
  $("#recordFields").replaceChildren(
    ...cols.map((k) => {
      let l = element("label", k),
        f = element("input");
      f.value = r[k] || "";
      f.onchange = () =>
        api.getRowNode(String(data.indexOf(r))).setDataValue(k, f.value);
      l.append(f);
      return l;
    }),
  );
}
pickRow.onchange = edit;
if (innerWidth < 650) $("#rowForm").open = true;
function record(x) {
  log.push({ time: new Date().toISOString(), ...x });
  $("#revisions").prepend(element("li", x.description));
}
function validate() {
  errors.clear();
  const seen = new Set(current.state.rows.map((x) => x.id));
  for (const r of data) {
    try {
      const item = batch(model, [], [stamp("add", r)]).state.rows[0];
      check(!seen.has(item.id), "Duplicate ID");
      seen.add(item.id);
    } catch (e) {
      errors.set(r, e.message.replace(/^Operation 1 · /, ""));
    }
  }
  $("#countErrors").textContent = errors.size
    ? errors.size + " to review"
    : "All rows valid";
  $("#transferBatch").disabled = !!errors.size || !data.length;
  api.refreshCells({ force: true });
  for (const [i, r] of data.entries())
    pickRow.options[i].textContent =
      i + 1 + " · " + r.id + (errors.has(r) ? " · needs review" : "");
  edit();
}
function load(text) {
  try {
    const rows = parse(text);
    check(
      rows.length <= 1000 &&
        rows.every(
          (r) =>
            Object.keys(r).length === 5 &&
            cols.every((k) => Object.hasOwn(r, k)),
        ),
      "Use five intake columns and up to 1000 rows.",
    );
    data = rows;
    pickRow.replaceChildren(...rows.map((_, i) => new Option(i + 1, i)));
    api.setGridOption("rowData", data);
    validate();
    record({ description: "Loaded " + rows.length + " rows" });
  } catch (e) {
    $("#gridMsg").textContent = e.message;
  }
}
const api = createGrid($("#sheet"), {
  getRowId: (p) => String(data.indexOf(p.data)),
  theme: themeQuartz.withParams({
    accentColor: "#076254",
    headerBackgroundColor: "#e0f0e9",
    fontSize: 15,
  }),
  columnDefs: [
    ...cols.map((field) => ({
      field,
      editable: true,
      flex: 1,
      minWidth: field === "id" ? 105 : 140,
      filter: "agTextColumnFilter",
      cellEditor: "agTextCellEditor",
    })),
    {
      headerName: "Review",
      minWidth: 210,
      flex: 1.7,
      valueGetter: (e) => errors.get(e.data) || "Ready",
      cellStyle: (e) => ({
        backgroundColor: errors.has(e.data) ? "#ffeed6" : "#e5f6ef",
        color: "#273e39",
      }),
    },
  ],
  singleClickEdit: true,
  stopEditingWhenCellsLoseFocus: true,
  onCellValueChanged(e) {
    record({
      row: data.indexOf(e.data) + 1,
      field: e.colDef.field,
      old: e.oldValue,
      value: e.newValue,
      reason: $("#why").value.trim() || "Intake correction",
      description:
        "Row " +
        (data.indexOf(e.data) + 1) +
        " · " +
        e.colDef.field +
        " · " +
        (e.oldValue || "blank") +
        " → " +
        (e.newValue || "blank"),
    });
    validate();
  },
});
$("#loadGrid").onclick = () => load(editor.value);
$("#transferBatch").onclick = () => {
  api.stopEditing();
  validate();
  if (errors.size) return;
  editor.value = csv(data);
  inspect();
  if (!checked) return;
  $("#append").click();
  $("#gridMsg").textContent = $("#quality").textContent;
  validate();
};
$("#gridSave").onclick = () =>
  saveFile(
    "revisions.json",
    JSON.stringify({ records: data, edits: log }, null, 2),
  );
$("#gridUpload").onchange = async (e) => {
  const f = e.target.files[0];
  if (f && f.size <= 2000000) load(await f.text());
  else $("#gridMsg").textContent = "Choose a CSV under 2 MB.";
};
new MutationObserver(validate).observe($("#stats"), { childList: true });
load(initial);
