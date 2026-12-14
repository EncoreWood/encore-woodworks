// "At job" status tests — Pickup / Missing.
//
//   node --test tests/atJobStatus.test.js
//
// Mocks only: no app, no database, no writes. The roundtrip applies the patch the
// app would write to an in-memory copy of the record and reads it back through the
// same adapters both views use.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STATUS_CONFIG, DONE_STATUSES } from "../src/components/production/missingItemStatusConfig.js";
import { STAGE_LABELS } from "../src/components/pickup/pickupStages.js";
import {
  MISSING_STATUS_OPTIONS,
  PICKUP_STATUS_OPTIONS,
  adaptMissingItem,
  adaptPickupItem,
  buildAllItems,
  countOpenUnified,
  isActionable,
  partitionUnified,
  statusWriteFor,
} from "../src/lib/pickupMissingModel.js";
import { missingStatusPatch, pickupStatusPatch } from "../base44/shared/itemEditAccess.js";

const missingRecord = (over = {}) => ({
  id: "m1",
  project_id: "p1",
  project_name: "Job",
  room_name: "Kitchen",
  item_description: "Door front",
  reported_by: "Shop",
  reported_at: "2026-12-01T12:00:00Z",
  status: "Open",
  ...over,
});

const pickupRecord = (over = {}) => ({
  id: "k1",
  project_id: "p1",
  project_name: "Job",
  room_name: "Kitchen",
  title: "Panel",
  type: "missing",
  stage: "open",
  status: "open",
  ...over,
});

const readSchema = (name) =>
  JSON.parse(readFileSync(new URL(`../base44/entities/${name}.jsonc`, import.meta.url), "utf8"));

// ---- Dropdown label and position ----------------------------------------

test("the dropdown reads exactly 'At job', after Ready for Install and before Completed", () => {
  const labels = MISSING_STATUS_OPTIONS.map((o) => o.label);
  const atJob = MISSING_STATUS_OPTIONS.find((o) => o.label === "At job");

  assert.ok(atJob, "At job is offered");
  assert.equal(labels.indexOf("At job"), labels.indexOf("Ready for Install") + 1);
  assert.equal(labels.indexOf("Completed"), labels.indexOf("At job") + 1);
});

test("the persisted key is a real status value, not the display label", () => {
  const atJob = MISSING_STATUS_OPTIONS.find((o) => o.label === "At job");
  assert.equal(atJob.value, "At Job");
  assert.notEqual(atJob.value, atJob.label);
});

// ---- Accepted, persisted value ------------------------------------------

test("the schema accepts At Job, in that same position, with every existing value kept", () => {
  const enumValues = readSchema("MissingItem").properties.status.enum;

  assert.ok(enumValues.includes("At Job"));
  assert.equal(enumValues.indexOf("At Job"), enumValues.indexOf("Ready") + 1);
  assert.equal(enumValues.indexOf("Completed"), enumValues.indexOf("At Job") + 1);
  for (const kept of ["Open", "Ordered", "Received", "In Production", "Ready", "Completed", "Resolved"]) {
    assert.ok(enumValues.includes(kept), `${kept} is preserved`);
  }
});

test("the status function accepts At Job in its allowlist", () => {
  const source = readFileSync(
    new URL("../base44/functions/updateMissingItemStatus/entry.ts", import.meta.url),
    "utf8"
  );
  const allowlist = source.match(/ALLOWED_STATUSES\s*=\s*\[([^\]]*)\]/);
  assert.ok(allowlist, "the allowlist is found");
  assert.match(allowlist[1], /'At Job'/);
  // the values it already accepted are still accepted
  for (const kept of ["Ordered", "Received", "In Production", "Ready", "Completed", "Resolved"]) {
    assert.match(allowlist[1], new RegExp(`'${kept}'`));
  }
});

// ---- Defined presentation ----------------------------------------------

test("At job has its own defined styling, distinct from its neighbours", () => {
  const cfg = STATUS_CONFIG["At Job"];
  assert.equal(cfg.label, "At job");
  assert.ok(cfg.color && cfg.dot, "colour and dot are defined");

  assert.notEqual(cfg.color, STATUS_CONFIG.Ready.color);
  assert.notEqual(cfg.color, STATUS_CONFIG.Completed.color);
  assert.notEqual(cfg.dot, STATUS_CONFIG.Ready.dot);
  assert.notEqual(cfg.dot, STATUS_CONFIG.Completed.dot);
  // its neighbours keep their own styling
  assert.equal(STATUS_CONFIG.Ready.label, "Ready for Install");
  assert.equal(STATUS_CONFIG.Completed.label, "Completed");
});

test("an At job record renders as At job in both views", () => {
  const item = adaptMissingItem(missingRecord({ status: "At Job" }));
  assert.equal(item.statusKey, "At Job");
  assert.equal(item.statusLabel, "At job");
  assert.equal(item.statusColor, STATUS_CONFIG["At Job"].color);
  assert.equal(item.statusDot, STATUS_CONFIG["At Job"].dot);
  assert.equal(item.statusMapped, true);
  assert.ok(item.statusOptions.some((o) => o.value === "At Job"));

  // the shop-wide list reads the same record the same way
  const [shopWide] = buildAllItems({ missingItems: [missingRecord({ status: "At Job" })] });
  assert.equal(shopWide.statusLabel, "At job");
});

// ---- Still open work, completion separate -------------------------------

test("At job counts as open work, and completion stays separate", () => {
  assert.ok(!DONE_STATUSES.includes("At Job"));

  const atJob = adaptMissingItem(missingRecord({ status: "At Job" }));
  assert.equal(atJob.resolved, false);
  assert.equal(countOpenUnified([atJob]), 1);

  const { open, resolved } = partitionUnified([
    atJob,
    adaptMissingItem(missingRecord({ id: "m2", status: "Completed" })),
  ]);
  assert.equal(open.length, 1);
  assert.equal(resolved.length, 1);
  assert.equal(resolved[0].statusLabel, "Completed");

  // it has reached the shop/jobsite, so it is not queued as work still to chase
  assert.equal(isActionable(atJob), false);
});

// ---- Roundtrip, and nothing else moves ----------------------------------

test("choosing At job writes only the status, and it reads back as At job", () => {
  const before = missingRecord({
    status: "Ready",
    production_item_id: "card-1",
    missing_card_id: "missing-card-1",
    production_stage: "build",
  });
  const write = statusWriteFor(adaptMissingItem(before), "At Job");

  assert.deepEqual(write, { source: "missing", id: before.id, status: "At Job" });

  // The server writes this record's own vocabulary: At Job adds no stamp and
  // touches nothing on the linked card.
  const patch = missingStatusPatch(write.status, "Sean", "2026-12-14");
  assert.deepEqual(patch, { status: "At Job" });
  assert.deepEqual(Object.keys(patch), ["status"]);

  // mock write: apply the patch to the stored record, then read it back
  const stored = { ...before, ...patch };
  const after = adaptMissingItem(stored);

  assert.equal(after.statusLabel, "At job");
  assert.equal(after.resolved, false);
  // the linked card and the job are untouched — no stage, no card move, no dates
  assert.equal(stored.production_item_id, "card-1");
  assert.equal(stored.missing_card_id, "missing-card-1");
  assert.equal(stored.production_stage, "build");
  assert.equal(stored.resolved_date, undefined);
  assert.equal(stored.ordered_date, undefined);
});

test("re-choosing the status it already has writes nothing", () => {
  const item = adaptMissingItem(missingRecord({ status: "At Job" }));
  assert.equal(statusWriteFor(item, "At Job"), null);
});

// ---- Legacy Pickup path -------------------------------------------------

test("legacy Pickup keeps its own vocabulary: Installers is never relabelled", () => {
  const labels = PICKUP_STATUS_OPTIONS.map((o) => o.label);

  assert.ok(labels.includes("Installers"));
  assert.ok(!labels.includes("At job"));
  assert.equal(STAGE_LABELS.installers, "Installers");

  const item = adaptPickupItem(pickupRecord({ stage: "installers" }));
  assert.equal(item.statusLabel, "Installers");
  assert.equal(item.statusKey, "installers");
});

test("a PickupItem gains no new stage, and pickup writes stay inside its own values", () => {
  assert.deepEqual(readSchema("PickupItem").properties.stage.enum, [
    "open",
    "in_progress",
    "ready_at_shop",
    "installers",
    "resolved",
  ]);

  const item = adaptPickupItem(pickupRecord({ stage: "installers" }));
  const write = statusWriteFor(item, "resolved");
  assert.deepEqual(write, { source: "pickup", id: "k1", status: "resolved" });
  assert.deepEqual(pickupStatusPatch(write.status), { stage: "resolved", status: "resolved" });
  // At Job is a Missing-flow value; a pickup record is never offered it
  assert.ok(!item.statusOptions.some((o) => o.value === "At Job"));
});