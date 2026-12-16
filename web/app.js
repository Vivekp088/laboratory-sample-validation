"use strict";
const $ = (s) => document.querySelector(s),
  element = (tag, text = "") => {
    const e = document.createElement(tag);
    e.textContent = text;
    return e;
  };
const button = (name, fn, selected) => {
  const b = element("button", name);
  b.type = "button";
  b.onclick = fn;
  if (selected != null) b.setAttribute("aria-pressed", selected);
  return b;
};
const storageKey = "vp.work.1." + model.id;
let current = batch(model, [], []),
  last = null,
  memory = false,
  action = Object.keys(model.actions)[0],
  tab = "",
  views = {},
  pageNo = 0,
  sortKey = "",
  direction = 1,
  filtered = [];
const status = (msg, bad = false) => {
  $("#notice").textContent = msg;
  $("#notice").className = bad ? "bad" : "";
  if (bad) $("#notice").scrollIntoView({ block: "nearest" });
};
const saveFile = (name, data) => {
  const a = element("a");
  a.download = model.id + "-" + name;
  a.href = URL.createObjectURL(new Blob([data], { type: "application/octet-stream" }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
const encode = (pack) =>
  JSON.stringify({
    version: 1,
    app: model.id,
    events: pack.events.map(({ action, data, at }) => ({ action, data, at })),
  });
function decode(raw) {
  const v = JSON.parse(raw);
  check(
    v.version === 1 && v.app === model.id && Array.isArray(v.events),
    "This file belongs to another application or version.",
  );
  return v.events;
}
function stamp(action, data, at = Date.now()) {
  return { action, data, at };
}
function commit(rows, replace = false) {
  const next = batch(model, replace ? [] : current.events, rows);
  model.report(next.state);
  if (!memory) {
    check(
      localStorage.getItem(storageKey) === last,
      "Another tab changed this workspace. Reload first.",
    );
    const raw = encode(next);
    try {
      localStorage.setItem(storageKey, raw);
    } catch {
      throw Error("Storage full. Export a backup and start a smaller workspace.");
    }
    last = raw;
  }
  current = next;
  tab = "";
  resetTable();
  render();
  form();
  status(rows.length === 1 ? next.events.at(-1).note : rows.length + " operations loaded.");
}
function guard(fn) {
  return async () => {
    try {
      await fn();
    } catch (e) {
      status(e.message, true);
    }
  };
}
function form() {
  const spec = model.actions[action],
    f = $("#entry");
  $("#actions").replaceChildren(
    ...Object.entries(model.actions).map(([k, v]) =>
      button(
        v.title,
        () => {
          action = k;
          form();
          status("");
        },
        k === action,
      ),
    ),
  );
  f.replaceChildren();
  if (spec.hint) f.append(element("p", spec.hint));
  for (const [key, desc] of Object.entries(spec.fields)) {
    const { label, kind, extra, optional } = field(desc);
    const l = element("label", label + (optional ? " (optional)" : "")),
      input = element(kind === "pick" || kind === "ref" ? "select" : "input");
    input.name = key;
    input.required = !optional;
    if (input.tagName === "SELECT") {
      const values = kind === "pick" ? extra.split("|") : model.options(current.state, extra);
      if (optional || !values.length) {
        const o = element("option", optional ? "None" : "No eligible records");
        o.value = "";
        input.append(o);
      }
      for (const option of values) {
        const o = element("option", option);
        o.value = option;
        input.append(o);
      }
    } else {
      input.maxLength = 400;
      if (["int", "num"].includes(kind)) {
        input.type = "number";
        input.min = 0;
        input.step = kind === "int" ? 1 : "any";
      }
      if (kind === "date") {
        input.type = "date";
        if (extra === "today") input.value = day();
      }
      if (kind === "month") input.type = "month";
      if (extra && kind !== "date") input.value = extra;
    }
    l.append(input);
    f.append(l);
  }
  if (spec.file) {
    const l = element("label", spec.file),
      file = element("input");
    file.type = "file";
    file.multiple = true;
    if (spec.folder) file.webkitdirectory = true;
    file.required = true;
    l.append(file);
    f.append(l);
  }
  const b = element("button", spec.title + " →");
  b.type = "submit";
  f.append(b);
}
$("#entry").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.currentTarget,
    spec = model.actions[action],
    data = Object.fromEntries(new FormData(f));
  try {
    if (spec.file) {
      $("#entry button").disabled = true;
      $("#actions").inert = true;
      status("Calculating SHA-256 locally…");
      const original = current;
      const rows = await spec.read([...f.querySelector("[type=file]").files], data);
      check(original === current, "Workspace changed. Retry.");
      commit(rows);
    } else commit([stamp(action, data)]);
  } catch (e) {
    status(e.message, true);
  } finally {
    $("#entry button").disabled = false;
    $("#actions").inert = false;
  }
};
function resetTable() {
  pageNo = 0;
  sortKey = "";
  direction = 1;
  $("#search").value = "";
}
function render() {
  const { stats, tables, chart = [] } = model.report(current.state);
  $("#stats").replaceChildren(
    ...Object.entries(stats).map(([k, v]) => {
      const n = element("div");
      n.append(element("span", k), element("b", v));
      return n;
    }),
  );
  views = {
    ...tables,
    History: current.events
      .map((e, i) => ({
        Step: i + 1,
        UTC: new Date(e.at).toISOString().slice(0, 19).replace("T", " "),
        Action: model.actions[e.action].title,
        Details: Object.entries(e.data)
          .map(([k, v]) => k + "=" + v)
          .join(" · "),
        Result: e.note,
      }))
      .reverse(),
  };
  if (!Object.hasOwn(views, tab)) tab = Object.keys(views)[0];
  $("#tabs").replaceChildren(
    ...Object.keys(views).map((k) =>
      button(
        k,
        () => {
          tab = k;
          resetTable();
          render();
        },
        k === tab,
      ),
    ),
  );
  const max = Math.max(1, ...chart.map((x) => x[1]));
  $("#chart").replaceChildren(
    ...chart.slice(0, 8).map(([label, v]) => {
      const d = element("div"),
        i = element("i");
      i.style.width = (v * 100) / max + "%";
      d.append(element("span", label), i, element("b", v));
      return d;
    }),
  );
  $("#location").textContent =
    (memory ? "Temporary session. Save JSON before leaving." : "Saved on this device.") +
    " " +
    current.events.length +
    " / 10,000 operations.";
  table();
  if(typeof refreshLab==="function")refreshLab(current);
}
function table(print = false) {
  const rows = views[tab],
    keys = Object.keys(rows[0] || {}),
    query = $("#search").value.toLowerCase();
  filtered = rows.filter((r) => Object.values(r).join(" ").toLowerCase().includes(query));
  if (sortKey)
    filtered.sort(
      (a, b) =>
        direction * String(a[sortKey]).localeCompare(String(b[sortKey]), undefined, { numeric: true }),
    );
  const head = element("tr");
  for (const k of keys) {
    const th = element("th");
    th.append(
      button(k + (sortKey === k ? (direction === 1 ? " ↑" : " ↓") : ""), () => {
        direction = k === sortKey ? -direction : 1;
        sortKey = k;
        pageNo = 0;
        table();
      }),
    );
    head.append(th);
  }
  $("thead").replaceChildren(head);
  const subset = print ? filtered : filtered.slice(pageNo * 25, pageNo * 25 + 25);
  $("tbody").replaceChildren(
    ...subset.map((row) => {
      const tr = element("tr");
      for (const k of keys) tr.append(element("td", row[k] ?? "—"));
      return tr;
    }),
  );
  if (!subset.length) {
    const tr = element("tr"),
      td = element(
        "td",
        query
          ? "No matches. Try another term."
          : current.events.length
            ? "No entries in this view."
            : "Start with an action or open practice data below.",
      );
    td.colSpan = Math.max(1, keys.length);
    tr.append(td);
    $("tbody").append(tr);
  }
  $("#count").textContent =
    filtered.length +
    " rows · Page " +
    (pageNo + 1) +
    " of " +
    Math.max(1, Math.ceil(filtered.length / 25));
  $("#prev").disabled = !pageNo;
  $("#next").disabled = (pageNo + 1) * 25 >= filtered.length;
  $("#export").disabled = !filtered.length;
}
$("#prev").onclick = () => {
  pageNo--;
  table();
};
$("#next").onclick = () => {
  pageNo++;
  table();
};
$("#search").oninput = () => {
  pageNo = 0;
  table();
};
$("#export").onclick = () => saveFile(tab + ".csv", csv(filtered));
$("#print").onclick = () => {
  table(true);
  window.print();
  table();
};
$("#save").onclick = () => saveFile("workspace.json", encode(current));
const approve = () =>
  !current.events.length ||
  confirm("Replace this workspace? Save a JSON backup first if you need these records.");
$("#reset").onclick = guard(() => {
  if (approve()) commit([], true);
});
$("#example").onclick = guard(() => {
  if (approve())
    commit(
      model.example().map(([k, d]) => stamp(k, d)),
      true,
    );
});
$("#template").onclick = () => saveFile("input.csv", csv([model.template]));
$("#guide").textContent =
  model.guide +
  " Import appends rows from the CSV template. Restore replaces this workspace with a saved JSON history.";
let restore = false;
for (const key of ["load", "restore"])
  $("#" + key).onclick = () => {
    restore = key === "restore";
    const f = $("#file");
    f.accept = restore ? ".json" : ".csv" + (model.jsonl ? ",.jsonl" : "");
    f.value = "";
    f.click();
  };
$("#file").onchange = guard(async () => {
  const f = $("#file").files[0];
  if (!f) return;
  check(f.size <= (restore ? 32000000 : 4000000), "Maximum CSV size 4 MB and JSON size 32 MB.");
  const raw = await f.text();
  if (restore) {
    const entries = decode(raw);
    if (approve()) commit(entries, true);
    return;
  }
  const rows =
    model.jsonl && f.name.toLowerCase().endsWith(".jsonl")
      ? raw
          .trim()
          .split(/\r?\n/)
          .map((l) => JSON.parse(l))
      : parse(raw);
  check(rows.length <= 10000, "Maximum 10,000 operations.");
  const records = rows.map((r) => stamp(model.importAction, model.adapt ? model.adapt(r) : r));
  batch(model, current.events, records);
  if (confirm("Append " + rows.length + " validated records?")) commit(records);
});
try {
  last = localStorage.getItem(storageKey);
} catch {
  memory = true;
}
try {
  if (last) current = batch(model, [], decode(last));
} catch (e) {
  memory = true;
  status("Saved data unreadable. Original preserved. " + e.message, true);
}
form();
render();
if (model.refresh) setInterval(() => render(), 60000);
if (model.extra) model.extra({ $, button, saveFile, current: () => current.state, status });
