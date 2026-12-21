"use strict";
function check(condition, reason) {
  if (!condition) throw Error(reason);
}
function day(ms = Date.now()) {
  return new Date(ms).toISOString().slice(0, 10);
}
function lookup(rows, id) {
  let row = rows.find((r) => r.id === id);
  check(row, "Unknown ID: " + id);
  return row;
}
function unique(rows, id) {
  check(!rows.some((r) => r.id === id), "Duplicate ID: " + id);
}
function total(rows, key) {
  return rows.reduce((n, x) => n + Number(x[key]), 0);
}
function group(rows, key) {
  let m = new Map();
  for (let x of rows) {
    if (!m.has(x[key])) m.set(x[key], []);
    m.get(x[key]).push(x);
  }
  return [...m];
}
function pct(n, d) {
  return d ? ((100 * n) / d).toFixed(1) + "%" : "—";
}
function field(desc) {
  const [label, kind = "text", extra = ""] = desc.split(":");
  return { label, kind: kind.replace("?", ""), optional: kind.endsWith("?"), extra };
}
function batch(model, previous, entries) {
  check(
    Array.isArray(entries) && entries.length + previous.length <= 10000,
    "Maximum 10,000 operations per workspace.",
  );
  const state = model.start(),
    events = [];
  for (const [i, e] of [...previous, ...entries].entries()) {
    try {
      check(
        e &&
          Object.hasOwn(model.actions, e.action) &&
          e.data &&
          Number.isSafeInteger(e.at) &&
          e.at >= 0 &&
          e.at < 8640000000000000,
        "Invalid operation or timestamp",
      );
      const spec = model.actions[e.action],
        data = {};
      for (const [key, desc] of Object.entries(spec.fields)) {
        const { kind, optional, label, extra } = field(desc);
        let x = e.data[key] ?? "";
        check(["string", "number"].includes(typeof x), "Invalid " + label);
        x = String(x).trim();
        check(
          (optional || x) && x.length <= 400 && !/[\x00-\x08]/.test(x),
          "Check " + label + " (up to 400 characters)",
        );
        if (x) {
          if (kind === "id")
            check(/^[a-z0-9][a-z0-9_.:-]{0,63}$/i.test(x), "Use a short ID without spaces for " + label);
          if (kind === "num" || kind === "int") {
            check(
              /^\d+(\.\d+)?$/.test(x) && Number(x) <= 1e12 && (kind !== "int" || Number.isInteger(+x)),
              "Check number for " + label,
            );
            x = +x;
          }
          if (kind === "date")
            check(Number.isFinite(Date.parse(x)) && /^\d{4}-\d\d-\d\d$/.test(x) && day(Date.parse(x)) === x, "Invalid date");
          if (kind === "pick") check(extra.split("|").includes(x), "Choose " + label + " from " + extra);
        }
        data[key] = x;
      }
      const note = spec.apply(state, data, e.at) || spec.title;
      events.push({ action: e.action, at: e.at, data, note });
    } catch (err) {
      throw Error("Operation " + (i + 1) + " · " + err.message);
    }
  }
  return { state, events };
}
function csv(rows) {
  const cell = (x) => {
    let s = String(x ?? "");
    if (typeof x === "string" && /^[\s]*[=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  if (!rows.length) return "";
  const keys = Object.keys(rows[0]);
  return [keys, ...rows.map((r) => keys.map((k) => r[k]))]
    .map((r) => r.map(cell).join(","))
    .join("\r\n");
}
function parse(text) {
  check(text.length <= 4000000, "Maximum CSV input is 4 million characters.");
  const rows = [];
  let row = [],
    v = "",
    quoted = false,
    closed = false;
  text = text.replace(/^\uFEFF/, "").replaceAll("\r\n", "\n");
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? "\n";
    if (closed && c !== "," && c !== "\n") {
      check(c === " " || c === "\t", "Unexpected text after a closing quote.");
      continue;
    }
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        v += '"';
        i++;
      } else if (quoted) {
        quoted = false;
        closed = true;
      } else {
        check(!v.trim(), "A quoted field must begin with a quote.");
        quoted = true;
      }
    } else if (!quoted && (c === "," || c === "\n")) {
      closed = false;
      check(row.length < 5, "Use only the five sample intake columns.");
      row.push(v.trim());
      v = "";
      if (c === "\n") {
        if (row.length > 1 || row.some(Boolean)) {
          check(rows.length <= 10000, "At most 10,000 data rows.");
          rows.push(row);
        }
        row = [];
      }
    } else v += c;
  }
  check(!quoted && rows.length > 1, "Include CSV headers and at least one complete record.");
  const heads = rows.shift();
  check(
    heads.every(Boolean) && new Set(heads).size === heads.length,
    "Invalid or duplicate column names.",
  );
  check(
    [...heads].sort().join(",") === "actor,collected,id,material,received" && heads.length === 5,
    "Expected id, material, collected, received and actor.",
  );
  return rows.map((r, i) => {
    check(r.length === heads.length, "Check CSV row " + (i + 2));
    return Object.fromEntries(heads.map((k, j) => [k, r[j]]));
  });
}
if (typeof module !== "undefined")
  module.exports = { check, day, lookup, unique, total, group, pct, batch, csv, parse };
