const steps = {
  received: ["review", "hold"],
  hold: ["review"],
  review: ["verified", "hold"],
  verified: ["archived"],
  archived: [],
};
const model = {
  id: "samples",
  start: () => ({ rows: [] }),
  options: (s) => s.rows.filter((r) => r.stage !== "archived").map((r) => r.id),
  actions: {
    add: {
      title: "Intake",
      fields: {
        id: "Record ID:id",
        material: "Material label",
        collected: "Collected:date:today",
        received: "Received:date:today",
        actor: "Operator",
      },
      apply(s, d, at) {
        d.id = d.id.toUpperCase();
        check(
          /^[A-Z0-9][A-Z0-9-]{0,39}$/.test(d.id),
          "Use 1–40 letters, digits or hyphens. Start with a letter or digit.",
        );
        unique(s.rows, d.id);
        check(
          d.collected <= d.received && d.received <= day(at),
          "Check collection and receipt dates. Future receipts are invalid.",
        );
        s.rows.push({ ...d, stage: "received", note: "" });
      },
    },
    move: {
      title: "Change stage",
      fields: {
        id: "Record:ref",
        stage: "Next stage:pick:review|hold|verified|archived",
        actor: "Operator",
        note: "Reason or evidence",
      },
      apply(s, d) {
        d.id = d.id.toUpperCase();
        const r = lookup(s.rows, d.id);
        check(
          steps[r.stage].includes(d.stage),
          "Current stage is " +
            r.stage +
            ". Next options are " +
            (steps[r.stage].join(", ") || "none"),
        );
        Object.assign(r, d);
        return d.id + " → " + d.stage;
      },
    },
  },
  report(s) {
    const count = (k) => s.rows.filter((r) => r.stage === k).length;
    return {
      stats: {
        Records: s.rows.length,
        Held: count("hold"),
        Verified: count("verified"),
        Archived: count("archived"),
      },
      tables: {
        Register: s.rows,
        Pending: s.rows
          .filter((r) => !["verified", "archived"].includes(r.stage))
          .map((r) => ({ ...r, next: steps[r.stage].join(" / ") })),
        Holds: s.rows.filter((r) => r.stage === "hold"),
      },
      chart: Object.keys(steps).map((k) => [k, count(k)]),
    };
  },
  guide:
    "Use fictional records only. Check Pending for valid next steps. Resolve a hold through review before verification. Archived records are final. Operator labels are self-reported. This is a documentation exercise only.",
  template: {
    id: "QC-1",
    material: "Reference A",
    collected: "2024-03-01",
    received: "2024-03-02",
    actor: "Intake",
  },
  importAction: "add",
  example: () => [
    ["add", model.template],
    ["move", { id: "QC-1", stage: "hold", actor: "Reviewer", note: "Missing reference sheet" }],
  ],
};
