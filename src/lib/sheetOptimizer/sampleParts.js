// Local demo parts for the Sheet Optimizer. Loading them only fills the form —
// no card, record or file is touched.

let sequence = 0;

export function makeRow(overrides = {}) {
  sequence += 1;
  return {
    id: `part-${Date.now().toString(36)}-${sequence}`,
    name: "",
    qty: "1",
    width: "",
    length: "",
    ref: "",
    note: "",
    ...overrides,
  };
}

export function sampleRows() {
  return [
    makeRow({ name: "Base side", qty: "2", width: "24", length: "34 1/2", ref: "B1", note: "Edge band front edge" }),
    makeRow({ name: "Shelf", qty: "3", width: "23 1/4", length: "30", ref: "S1", note: "" }),
    makeRow({ name: "Door front", qty: "4", width: "15 5/8", length: "24 13/16", ref: "D1", note: "Edge band all four" }),
    makeRow({ name: "Toe kick", qty: "2", width: "48", length: "4 1/2", ref: "TK1", note: "" }),
  ];
}

/** The real-world oversize case: 24 1/2 × 104 cannot fit 48 × 96, rotated or not. */
export function oversizeRows() {
  return [
    makeRow({ name: "Island end panel", qty: "1", width: "24 1/2", length: "104", ref: "IP-1", note: "Long grain" }),
  ];
}