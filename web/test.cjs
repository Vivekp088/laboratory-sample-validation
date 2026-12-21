const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  vm = require("node:vm");
const env = { crypto: require("node:crypto").webcrypto };
vm.runInNewContext(
  ["runtime.js", "model.js"].map((f) => fs.readFileSync(__dirname + "/" + f, "utf8")).join("\n") +
    "\nthis.m=model;",
  env,
);
const { m, batch, parse, csv } = env;
const run = (list = m.example(), prev = []) =>
  batch(
    m,
    prev,
    list.map(([action, data]) => ({ action, data, at: Date.now() })),
  );
const sample = run();
test("round trip and report", () => {
  const restored = batch(m, [], JSON.parse(JSON.stringify(sample.events)));
  assert.equal(JSON.stringify(m.report(restored.state)), JSON.stringify(m.report(sample.state)));
  assert.ok(sample.events.length);
});
test("template import", () => {
  const data = parse(csv([m.template]))[0];
  run([[m.importAction, m.adapt ? m.adapt(data) : data]]);
  assert.match(csv([{ formula: "=1" }]), /'=1/);
});
test("invalid batch leaves history untouched", () => {
  const before = JSON.stringify(sample.events);
  assert.throws(() => run([["constructor", {}]], sample.events));
  assert.equal(JSON.stringify(sample.events), before);
});
const next = (...rows) => run(rows, sample.events).state;
const move = (stage) => ["move", { id: "QC-1", stage, actor: "A", note: "Reviewed" }];
test("hold cannot skip review", () => assert.throws(() => next(move("verified")), /review/));
test("archive is final", () => {
  assert.equal(next(...["review", "verified", "archived"].map(move)).rows[0].stage, "archived");
  assert.throws(() => next(...["review", "verified", "archived", "review"].map(move)), /none/);
});

test("rejects broken CSV shape or quoting and retains quoted delimiters", () => {
  const header = "id,material,collected,received,actor\n";
  for (const row of ['QC-2,A"B",a,b,c', 'QC-2,"A"B,a,b,c', 'QC-2,"A,a,b,c', 'QC-2,A,a,b', 'QC-2,A,a,b,c,d'])
    assert.throws(() => parse(header + row));
  assert.throws(() => run(parse(header+"QC-2,A,2024-01-01,2024-01-01,B\n,,,,").map(row => ["add", row])));
  assert.throws(() => parse("id,material,collected,received,actor,extra\n1,2,3,4,5,6"));
  assert.throws(() => parse("id,id,collected,received,actor\n1,2,3,4,5"));
  assert.equal(parse(header+'QC-2,"A, ""B""",a,b,c')[0].material, 'A, "B"');
});

test("invalid final rows cannot partially apply a batch or mutate prior evidence", () => {
  const before = JSON.stringify(sample);
  const valid = {...m.template, id:"QC-2"};
  for (const change of [
    {id:"qc-1"}, {id:"qc-2"}, {id:"-QC"}, {id:"X".repeat(41)}, {material:" "},
    {actor:""}, {received:"2024-02-30"}, {received:"2023-01-01"}, {received:"9999-12-31"}
  ]) {
    const invalid = {...m.template,id:"QC-3", ...change};
    assert.throws(() => run([["add",valid],["add",invalid]],sample.events), /Operation 4/);
    assert.equal(JSON.stringify(sample), before);
  }
  assert.equal(run([["add",valid]],sample.events).state.rows.length,2);
});
