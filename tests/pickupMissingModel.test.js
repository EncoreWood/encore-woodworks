// Pickup / Missing shared model tests.
//
//   node --test tests/pickupMissingModel.test.js
//
// Pure functions only — no app, no database, no writes. These are the same
// adapters, status rules and write decisions both views run on.

import test from "node:test";
import assert from "node:assert/strict";
import {
  MISSING_STATUS_OPTIONS,
  PICKUP_STATUS_OPTIONS,
  adaptMissingItem,
  adaptPickupItem,
  buildAllItems,
  buildRoomItems,
  cardStageClasses,
  cardStageText,
  countOpenUnified,
  dedupeByExplicitLink,
  inProjectRoom,
  isActionable,
  partitionUnified,
  pickupPatchForStatus,
  pickupStatusOf,
  statusWriteFor,
} from "../src/lib/pickupMissingModel.js";
// The server rules the write is applied with, so the round trips below read back
// exactly what the function would store.
import { missingStatusPatch, pickupStatusPatch } from "../base44/shared/itemEditAccess.js";

const PROJECT = { id: "proj1", project_name: "Eves Kitchen Job" };

const missingRecord = (over = {}) => ({
  id: "m1",
  project_id: "proj1",
  project_name: "Eves Kitchen Job",
  room_name: "Eves Kitchen",
  cabinet_name: "Base-1",
  item_description: "Door front",
  description: "Chipped corner",
  material: "Maple",
  finish: "Painted · Fudge",
  quantity: 3,
  size_breakdown: [{ qty: 1, width: "20", length: "8" }, { qty: 2, width: "20", length: "5 13/16" }],
  reported_by: "Dana",
  reported_at: "2026-12-01T15:00:00Z",
  status: "Received",
  production_item_id: "card1",
  missing_card_id: "card2",
  archived: false,
  ...over,
});

const pickupRecord = (over = {}) => ({
  id: "k1",
  project_id: "proj1",
  project_name: "Eves Kitchen Job",
  room_name: "Eves Kitchen",
  title: "Door front",
  type: "missing",
  stage: "open",
  status: "open",
  archived: false,
  ...over,
});

// ---- Adapters ------------------------------------------------------------

test("a missing item keeps every detail it recorded", () => {
  const item = adaptMissingItem(missingRecord());

  assert.equal(item._source, "missing");
  assert.equal(item.title, "Door front");
  assert.equal(item.notes, "Chipped corner");
  assert.equal(item.cabinet_name, "Base-1");
  assert.equal(item.material, "Maple");
  assert.equal(item.finish, "Painted · Fudge");
  assert.equal(item.quantity, 3);
  assert.equal(item.size_breakdown.length, 2);
  assert.equal(item.reported_by, "Dana");
  assert.equal(item.statusKey, "Received");
  assert.equal(item.statusLabel, "Received");
  assert.equal(item.resolved, false);
  assert.equal(item.linked_card_id, "card2");
  assert.deepEqual(item.statusOptions, MISSING_STATUS_OPTIONS);
});

test("a pickup item never invents detail it does not have", () => {
  const item = adaptPickupItem(pickupRecord());

  assert.equal(item._source, "pickup");
  assert.equal(item.title, "Door front");
  assert.equal(item.material, "");
  assert.equal(item.finish, "");
  assert.equal(item.quantity, null);
  assert.equal(item.size_breakdown, null);
  assert.equal(item.cabinet_name, "");
  assert.deepEqual(item.statusOptions, PICKUP_STATUS_OPTIONS);
});

test("a missing item's legacy Resolved status reads as Completed", () => {
  const item = adaptMissingItem(missingRecord({ status: "Resolved" }));
  assert.equal(item.statusLabel, "Completed");
  assert.equal(item.resolved, true);
});

// ---- Status vocabularies -------------------------------------------------

test("each source keeps its own status vocabulary", () => {
  const missingLabels = MISSING_STATUS_OPTIONS.map((o) => o.label);
  const pickupLabels = PICKUP_STATUS_OPTIONS.map((o) => o.label);

  assert.ok(missingLabels.includes("Ready for Install"));
  assert.ok(!missingLabels.includes("In Shop"));
  assert.ok(pickupLabels.includes("In Shop"));
  assert.ok(pickupLabels.includes("Installers"));
  assert.ok(!pickupLabels.includes("Ready for Install"));
  // Received and Ready for Install are never folded into one another
  assert.notEqual(missingLabels[2], missingLabels[4]);
});

test("pickup status comes from its stage, and a legacy status when there is no stage", () => {
  assert.deepEqual(pickupStatusOf({ stage: "ready_at_shop", status: "in_progress" }), {
    key: "ready_at_shop",
    mapped: true,
  });
  assert.deepEqual(pickupStatusOf({ status: "resolved" }), { key: "resolved", mapped: true });
});

test("an unreadable pickup status is flagged, not guessed", () => {
  const conflict = pickupStatusOf({ stage: "open", status: "resolved" });
  assert.equal(conflict.mapped, false);

  const unknown = pickupStatusOf({ stage: "weird", status: "weird" });
  assert.equal(unknown.mapped, false);
  assert.equal(unknown.key, "");

  const item = adaptPickupItem(pickupRecord({ stage: "open", status: "resolved" }));
  assert.equal(item.statusMapped, false);
  assert.equal(item.statusLabel, "Status not mapped");
  assert.equal(item.resolved, false);
});

test("a chosen pickup stage writes the stage + status pair the app already used", () => {
  for (const stage of ["open", "in_progress", "ready_at_shop", "installers", "resolved"]) {
    const patch = pickupPatchForStatus(stage);
    assert.equal(patch.stage, stage);
    assert.equal(pickupStatusOf(patch).key, stage);
    assert.equal(pickupStatusOf(patch).mapped, true);
  }
  assert.deepEqual(pickupPatchForStatus("nonsense"), { stage: "open", status: "open" });
});

// ---- Write decisions -----------------------------------------------------

test("a missing status change goes through the existing status function", () => {
  const item = adaptMissingItem(missingRecord({ status: "Ordered" }));
  const write = statusWriteFor(item, "Received");

  // The write is a request to the one server capability, which applies the
  // missing flow's own vocabulary and stamps.
  assert.deepEqual(write, { source: "missing", id: "m1", status: "Received" });
});

test("reopening a missing item only moves its own status back", () => {
  const item = adaptMissingItem(missingRecord({ status: "Completed" }));
  const write = statusWriteFor(item, "Open");

  assert.deepEqual(write, { source: "missing", id: "m1", status: "Open" });
  // Only the item's own status moves; the linked card's stage is never written.
  assert.deepEqual(missingStatusPatch(write.status, "Sean", "2026-12-14"), {
    status: "Open",
    resolved_date: "",
  });
});

test("a pickup status change writes that record's own stage and status", () => {
  const item = adaptPickupItem(pickupRecord());
  const write = statusWriteFor(item, "ready_at_shop");

  assert.deepEqual(write, { source: "pickup", id: "k1", status: "ready_at_shop" });
  // The server writes the stage + status pair the app already used.
  assert.deepEqual(pickupStatusPatch(write.status), {
    stage: "ready_at_shop",
    status: "in_progress",
  });
});

test("nothing is written for the status it already has", () => {
  const item = adaptPickupItem(pickupRecord());
  assert.equal(statusWriteFor(item, "open"), null);
  assert.equal(statusWriteFor(item, ""), null);
});

test("an unmapped legacy record is only written when a status is chosen", () => {
  const unmapped = adaptPickupItem(pickupRecord({ stage: "open", status: "resolved" }));
  assert.equal(unmapped.statusMapped, false);

  const write = statusWriteFor(unmapped, "in_progress");
  assert.deepEqual(write, { source: "pickup", id: "k1", status: "in_progress" });
  assert.deepEqual(pickupStatusPatch(write.status), {
    stage: "in_progress",
    status: "in_progress",
  });
});

// ---- Round trip: write then read back through the model ------------------

test("a pickup write reads back in both views and moves it to the resolved group", () => {
  const record = pickupRecord();
  const before = adaptPickupItem(record);
  assert.equal(partitionUnified([before]).open.length, 1);

  Object.assign(record, pickupStatusPatch(statusWriteFor(before, "ready_at_shop").status));
  const inShop = adaptPickupItem(record);
  assert.equal(inShop.statusLabel, "In Shop");
  assert.equal(inShop.resolved, false);

  Object.assign(record, pickupStatusPatch(statusWriteFor(inShop, "resolved").status));
  const done = adaptPickupItem(record);
  assert.equal(done.resolved, true);
  assert.equal(partitionUnified([done]).open.length, 0);
  assert.equal(partitionUnified([done]).resolved.length, 1);
});

test("a missing write reads back in both views", () => {
  const record = missingRecord({ status: "Open", resolved_date: "" });
  const before = adaptMissingItem(record);

  Object.assign(record, missingStatusPatch(statusWriteFor(before, "Ordered").status, "Sean", "2026-12-14"));
  assert.equal(adaptMissingItem(record).statusLabel, "Ordered");

  Object.assign(
    record,
    missingStatusPatch(statusWriteFor(adaptMissingItem(record), "Completed").status, "Sean", "2026-12-14")
  );
  const done = adaptMissingItem(record);
  assert.equal(done.statusLabel, "Completed");
  assert.equal(partitionUnified([done]).resolved.length, 1);
});

// ---- Room / project scoping ---------------------------------------------

test("records are scoped by project id, with an exact name fallback only", () => {
  assert.equal(inProjectRoom({ project_id: "proj1", room_name: "Eves Kitchen" }, PROJECT, "Eves Kitchen"), true);
  assert.equal(inProjectRoom({ project_id: "proj2", room_name: "Eves Kitchen" }, PROJECT, "Eves Kitchen"), false);
  // Legacy record saved without a project id
  assert.equal(
    inProjectRoom({ project_name: "Eves Kitchen Job", room_name: "Eves Kitchen" }, PROJECT, "Eves Kitchen"),
    true
  );
  assert.equal(
    inProjectRoom({ project_name: "Someone Else's Job", room_name: "Eves Kitchen" }, PROJECT, "Eves Kitchen"),
    false
  );
  // Room names are compared case/space-insensitively, but never cross projects
  assert.equal(inProjectRoom({ project_id: "proj1", room_name: "  eves kitchen " }, PROJECT, "Eves Kitchen"), true);
  assert.equal(inProjectRoom({ project_id: "proj1", room_name: "Bathroom" }, PROJECT, "Eves Kitchen"), false);
});

test("one room's list holds both sources and skips archived records", () => {
  const items = buildRoomItems({
    project: PROJECT,
    roomName: "Eves Kitchen",
    missingItems: [missingRecord(), missingRecord({ id: "m2", archived: true })],
    pickupItems: [pickupRecord(), pickupRecord({ id: "k2", room_name: "Bathroom" })],
  });

  assert.deepEqual(items.map((i) => i.id).sort(), ["k1", "m1"]);
});

// ---- Explicit-link dedupe ------------------------------------------------

test("a pickup item already tied to a missing record renders once", () => {
  const missingItem = adaptMissingItem(missingRecord({ missing_card_id: "card2" }));
  const pickupItem = adaptPickupItem(pickupRecord({ production_item_id: "card2" }));

  const cards = new Map([["card2", { id: "card2", type: "cabinet" }]]);
  const deduped = dedupeByExplicitLink([missingItem, pickupItem], cards);

  assert.equal(deduped.length, 1);
  assert.equal(deduped[0]._source, "missing");
});

test("two different parts of the same cabinet card are never merged", () => {
  const doorMissing = adaptMissingItem(missingRecord({ id: "m1", missing_card_id: "missing1", production_item_id: "cabinetCard" }));
  const frontMissing = adaptMissingItem(missingRecord({ id: "m2", missing_card_id: "missing2", production_item_id: "cabinetCard" }));
  const pickupItem = adaptPickupItem(pickupRecord({ id: "k1", production_item_id: "cabinetCard" }));

  const cards = new Map([["cabinetCard", { id: "cabinetCard", type: "cabinet" }]]);
  const deduped = dedupeByExplicitLink([doorMissing, frontMissing, pickupItem], cards);

  assert.equal(deduped.length, 3);
});

test("a card that belongs to one pickup item dedupes against a missing record on it", () => {
  const missingItem = adaptMissingItem(missingRecord({ missing_card_id: "", production_item_id: "pickupCard" }));
  const pickupItem = adaptPickupItem(pickupRecord({ production_item_id: "pickupCard" }));

  const cards = new Map([["pickupCard", { id: "pickupCard", type: "pickup" }]]);
  const deduped = dedupeByExplicitLink([missingItem, pickupItem], cards);

  assert.equal(deduped.length, 1);
  assert.equal(deduped[0]._source, "missing");
});

test("the same link in another room or project is not a duplicate", () => {
  const missingItem = adaptMissingItem(missingRecord({ missing_card_id: "card2" }));
  const otherRoom = adaptPickupItem(pickupRecord({ id: "k2", room_name: "Bathroom", production_item_id: "card2" }));
  const otherProject = adaptPickupItem(pickupRecord({ id: "k3", project_id: "proj9", production_item_id: "card2" }));

  const deduped = dedupeByExplicitLink([missingItem, otherRoom, otherProject], new Map());
  assert.equal(deduped.length, 3);
});

// ---- Counts, ordering, card stage ---------------------------------------

test("resolved work is grouped at the bottom and counts as done", () => {
  const open = adaptMissingItem(missingRecord({ id: "m1", status: "Open" }));
  const done = adaptMissingItem(missingRecord({ id: "m2", status: "Completed" }));

  const { open: openGroup, resolved } = partitionUnified([done, open]);
  assert.deepEqual(openGroup.map((i) => i.id), ["m1"]);
  assert.deepEqual(resolved.map((i) => i.id), ["m2"]);
  assert.equal(countOpenUnified([done, open]), 1);
});

test("the Action Queue keeps only work that hasn't reached the shop", () => {
  const open = adaptMissingItem(missingRecord({ status: "Open" }));
  const ordered = adaptMissingItem(missingRecord({ status: "Ordered" }));
  const inProd = adaptMissingItem(missingRecord({ status: "In Production" }));
  const done = adaptMissingItem(missingRecord({ status: "Completed" }));

  assert.equal(isActionable(open), true);
  assert.equal(isActionable(ordered), true);
  assert.equal(isActionable(inProd), false);
  assert.equal(isActionable(done), false);

  const pickupOpen = adaptPickupItem(pickupRecord());
  const pickupInShop = adaptPickupItem(pickupRecord({ stage: "ready_at_shop", status: "in_progress" }));
  const pickupInstallers = adaptPickupItem(pickupRecord({ stage: "installers", status: "in_progress" }));

  assert.equal(isActionable(pickupOpen), true);
  assert.equal(isActionable(pickupInShop), true);
  assert.equal(isActionable(pickupInstallers), false);
});

test("the card stage is described separately from the item's own status", () => {
  const item = adaptMissingItem(missingRecord());
  assert.equal(cardStageText(item, null), "In job packet");
  assert.equal(cardStageText(item, { stage: "missing" }), "Held — missing");
  assert.equal(cardStageText(item, { stage: "on_hold" }), "On Hold");
  assert.equal(cardStageText({ linked_card_id: "" }, null), "No card linked");
  assert.match(cardStageClasses({ stage: "complete" }), /green/);
  assert.match(cardStageClasses({ stage: "build" }), /blue/);
});

test("the shop-wide list excludes archived records from both sources", () => {
  const items = buildAllItems({
    missingItems: [missingRecord(), missingRecord({ id: "m2", archived: true })],
    pickupItems: [pickupRecord(), pickupRecord({ id: "k2", archived: true })],
  });
  assert.deepEqual(items.map((i) => i.id).sort(), ["k1", "m1"]);
});