import test from "node:test";
import assert from "node:assert/strict";
import { cabinetIdentity, groupByCabinet } from "../cabinetGrouping.js";
import { buildEditPayload, EDITABLE_FIELDS } from "../missingItemEditPayload.js";

// Synthetic records only — no platform calls, no entity writes.
const item = (over = {}) => ({
  id: "i1",
  project_id: "p1",
  project_name: "Smith Kitchen",
  room_name: "Kitchen",
  cabinet_name: "R8C10",
  item_description: "Drawer boxes",
  status: "In Production",
  quantity: 4,
  size_breakdown: [{ qty: 4, width: "20 7/8", length: "8" }],
  material: "Maple",
  finish: "Painted",
  description: "",
  production_item_id: "card-1",
  missing_card_id: "mcard-1",
  reported_at: "2026-12-01T10:00:00Z",
  reported_by: "Sam",
  confirmed_by: "[]",
  highlight_image_url: "https://files.example/y.png",
  archived: false,
  ...over,
});

// ---------------------------------------------------------------- grouping

test("cabinet: label is trimmed and whitespace-collapsed", () => {
  const id = cabinetIdentity(item({ cabinet_name: "  R8   C10 " }));
  assert.equal(id.label, "R8 C10");
});

test("cabinet: blank and ambiguous labels are not an identity", () => {
  for (const v of ["", "   ", null, undefined, "N/A", "n/a", "unknown", "multiple", "?", "—", "-", "misc"]) {
    assert.equal(cabinetIdentity(item({ cabinet_name: v })), null, `expected null for ${JSON.stringify(v)}`);
  }
});

test("cabinet: case/whitespace differences are the same cabinet", () => {
  const a = cabinetIdentity(item({ cabinet_name: "R8C10" }));
  const b = cabinetIdentity(item({ cabinet_name: " r8c10  " }));
  assert.equal(a.key, b.key);
  assert.equal(a.label, "R8C10"); // first-seen label is the one displayed
});

test("cabinet: different labels are never merged", () => {
  const a = cabinetIdentity(item({ cabinet_name: "R8C10" }));
  const b = cabinetIdentity(item({ cabinet_name: "R8C11" }));
  const c = cabinetIdentity(item({ cabinet_name: "R8 C10" }));
  assert.notEqual(a.key, b.key);
  assert.notEqual(a.key, c.key);
});

test("cabinet: never crosses rooms or projects", () => {
  const base = cabinetIdentity(item());
  assert.notEqual(base.key, cabinetIdentity(item({ room_name: "Bath" })).key);
  assert.notEqual(base.key, cabinetIdentity(item({ project_id: "p2" })).key);
});

test("groupByCabinet: buckets, order and the unrecorded bucket last", () => {
  const groups = groupByCabinet([
    item({ id: "a", cabinet_name: "R8C10" }),
    item({ id: "b", cabinet_name: "" }),
    item({ id: "c", cabinet_name: "R8C11" }),
    item({ id: "d", cabinet_name: "N/A" }),
  ]);
  assert.equal(groups.length, 3);
  assert.deepEqual(groups.map(g => g.label), ["R8C10", "R8C11", "Cabinet not recorded"]);
  assert.deepEqual(groups.map(g => g.items.map(i => i.id)), [["a"], ["c"], ["b", "d"]]);
  assert.equal(groups[2].isUnassigned, true);
  assert.equal(groups[0].isUnassigned, undefined);
});

test("groupByCabinet: active excludes Completed and legacy Resolved", () => {
  const groups = groupByCabinet([
    item({ id: "a", status: "Open" }),
    item({ id: "b", status: "Completed" }),
    item({ id: "c", status: "Resolved" }),
    item({ id: "d", status: "Ready" }),
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].total, 4);
  assert.equal(groups[0].active, 2);
});

test("groupByCabinet: records are not mutated or merged", () => {
  const input = [item({ id: "a" }), item({ id: "b", cabinet_name: "" })];
  const snapshot = JSON.parse(JSON.stringify(input));
  const groups = groupByCabinet(input);
  assert.deepEqual(input, snapshot);
  assert.equal(groups[0].items[0], input[0]); // same record, not a copy or merge
  assert.equal(groups[1].items[0], input[1]);
});

// ------------------------------------------------------------ edit payload

const breakdownItem = item();

test("edit: breakdown total always equals the sum of the size rows", () => {
  const { ok, payload } = buildEditPayload({
    name: "Drawer boxes",
    rows: [
      { qty: "2", width: "20 7/8", length: "8" },
      { qty: "2", width: "24", length: "8" },
    ],
  }, breakdownItem);
  assert.equal(ok, true);
  assert.equal(payload.quantity, 4);
  assert.deepEqual(payload.size_breakdown, [
    { qty: 2, width: "20 7/8", length: "8" },
    { qty: 2, width: "24", length: "8" },
  ]);
  assert.equal(payload.width, "20 7/8 & 24");
  assert.equal(payload.length, "8");
});

test("edit: fractional strings are kept exactly as typed", () => {
  const { payload } = buildEditPayload({
    name: "Drawer fronts",
    rows: [{ qty: "8", width: "15 5/8", length: "24 13/16" }],
  }, breakdownItem);
  assert.equal(payload.size_breakdown[0].width, "15 5/8");
  assert.equal(payload.size_breakdown[0].length, "24 13/16");
});

test("edit: counts must be positive whole numbers", () => {
  for (const qty of ["0", "-1", "2.5", "1/2", "abc", ""]) {
    const { ok, errors } = buildEditPayload({ name: "X", rows: [{ qty, width: "20", length: "8" }] }, breakdownItem);
    assert.equal(ok, false, `expected ${JSON.stringify(qty)} to fail`);
    assert.ok(errors.rowErrors?.[0]);
  }
});

test("edit: a size row needs a width or length", () => {
  const { ok, errors } = buildEditPayload({ name: "X", rows: [{ qty: "2", width: " ", length: "" }] }, breakdownItem);
  assert.equal(ok, false);
  assert.ok(errors.rowErrors?.[0]);
});

test("edit: at least one size row and a name are required", () => {
  assert.equal(buildEditPayload({ name: "X", rows: [] }, breakdownItem).ok, false);
  assert.equal(buildEditPayload({ name: "   ", rows: [{ qty: "1", width: "20" }] }, breakdownItem).ok, false);
});

test("edit: legacy record keeps free-text sizes and writes no breakdown", () => {
  const legacy = item({ quantity: 5, size_breakdown: [], width: "20", length: "8" });
  const { ok, payload } = buildEditPayload({
    name: "Panel", quantity: "5", width: "20 1/2", length: "8", material: "Maple", finish: "Painted", description: "note",
  }, legacy);
  assert.equal(ok, true);
  assert.equal(payload.quantity, 5);
  assert.equal(payload.width, "20 1/2");
  assert.equal("size_breakdown" in payload, false);
});

test("edit: legacy quantity may be blank, but not fractional", () => {
  const legacy = item({ quantity: 5, size_breakdown: [] });
  assert.equal(buildEditPayload({ name: "X", quantity: "" }, legacy).payload.quantity, null);
  assert.equal(buildEditPayload({ name: "X", quantity: "2.5" }, legacy).ok, false);
});

test("edit: values are trimmed and blanks become null", () => {
  const { payload } = buildEditPayload({
    name: "  Drawer boxes  ", rows: [{ qty: "4", width: " 20 7/8 ", length: "8" }],
    material: "  ", finish: " Painted ", description: "   ",
  }, breakdownItem);
  assert.equal(payload.item_description, "Drawer boxes");
  assert.equal(payload.size_breakdown[0].width, "20 7/8");
  assert.equal(payload.material, null);
  assert.equal(payload.finish, "Painted");
  assert.equal(payload.description, null);
});

test("edit: payload can only touch editable fields — never the link, ids or status", () => {
  const { payload } = buildEditPayload({
    name: "Drawer boxes", rows: [{ qty: "4", width: "20 7/8", length: "8" }],
    material: "Maple", finish: "Painted", description: "note",
  }, breakdownItem);
  for (const key of Object.keys(payload)) {
    assert.ok(EDITABLE_FIELDS.includes(key), `unexpected field in payload: ${key}`);
  }
  for (const forbidden of [
    "production_item_id", "missing_card_id", "project_id", "project_name", "room_name",
    "cabinet_name", "status", "reported_at", "reported_by", "confirmed_by",
    "highlight_image_url", "archived", "production_stage", "resolved_date", "ordered_by",
  ]) {
    assert.equal(forbidden in payload, false, `payload must not carry ${forbidden}`);
  }
});