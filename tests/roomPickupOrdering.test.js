import test from "node:test";
import assert from "node:assert/strict";
import {
  adaptMissing,
  adaptPickup,
  countOpenItems,
  isResolvedItem,
  mergeRoomPickupItems,
  partitionItems,
} from "../src/components/pickup/pickupStages.js";

const missing = (id, status, extra = {}) => ({
  id, project_id: "p1", room_name: "Kitchen", status,
  production_item_name: `Missing ${id}`, item_description: "", ...extra,
});
const pickup = (id, stage, extra = {}) => ({
  id, project_id: "p1", room_name: "Kitchen", title: `Pickup ${id}`, type: "pickup", stage, ...extra,
});

const ids = (items) => items.map((i) => i.id);

test("every legacy resolved status is recognised by one predicate", () => {
  const items = [
    adaptMissing(missing("m1", "Resolved")),
    adaptMissing(missing("m2", "Completed")),
    adaptMissing(missing("m3", "resolved")),
    adaptPickup(pickup("p1", "resolved")),
    adaptMissing(missing("m4", "Open")),
    adaptPickup(pickup("p2", "in_progress")),
  ];
  assert.deepEqual(items.filter(isResolvedItem).map((i) => i.id), ["m1", "m2", "m3", "p1"]);
});

test("open items stay on top, resolved at the bottom, both in their original order", () => {
  const unified = [
    adaptPickup(pickup("p1", "open")),
    adaptMissing(missing("m1", "Completed")),
    adaptPickup(pickup("p2", "in_progress")),
    adaptMissing(missing("m2", "Resolved")),
    adaptPickup(pickup("p3", "resolved")),
  ];
  const { open, resolved } = partitionItems(unified);
  assert.deepEqual(ids(open), ["p1", "p2"]);
  assert.deepEqual(ids(resolved), ["m1", "m2", "p3"]);
});

test("the open count uses the same predicate as the grouping", () => {
  const unified = [
    adaptPickup(pickup("p1", "open")),
    adaptMissing(missing("m1", "Completed")),
    adaptMissing(missing("m2", "Ordered")),
    adaptPickup(pickup("p2", "resolved")),
  ];
  const { open } = partitionItems(unified);
  assert.equal(countOpenItems(unified), open.length);
  assert.equal(countOpenItems(unified), 2);
});

test("a confirmed status change moves the item between groups immediately", () => {
  const before = [adaptMissing(missing("m1", "Open")), adaptMissing(missing("m2", "Open"))];
  assert.deepEqual(ids(partitionItems(before).open), ["m1", "m2"]);

  const resolvedNow = before.map((i) => (i.id === "m1" ? adaptMissing(missing("m1", "Completed")) : i));
  const after = partitionItems(resolvedNow);
  assert.deepEqual(ids(after.open), ["m2"]);
  assert.deepEqual(ids(after.resolved), ["m1"]);

  const reopened = after.open.concat(after.resolved).map((i) =>
    i.id === "m1" ? adaptMissing(missing("m1", "Open")) : i
  );
  assert.deepEqual(ids(partitionItems(reopened).open), ["m2", "m1"]);
});

test("partitioning never mutates the records it sorts", () => {
  const unified = [adaptPickup(pickup("p1", "resolved")), adaptMissing(missing("m1", "Open"))];
  const stages = unified.map((i) => i.stage);
  const order = ids(unified);
  partitionItems(unified);
  // the source array is untouched: same records, same order, same statuses
  assert.deepEqual(ids(unified), order);
  assert.deepEqual(unified.map((i) => i.stage), stages);
  assert.deepEqual(stages, ["resolved", "open"]);
});

test("merging stays inside one project and one room, ignoring archived rows", () => {
  const merged = mergeRoomPickupItems(
    [pickup("p1", "open"), pickup("p2", "open", { room_name: "Bath" }), pickup("p3", "open", { archived: true })],
    [missing("m1", "Open"), missing("m2", "Open", { project_id: "p2" })],
    "p1",
    "kitchen"
  );
  assert.deepEqual(ids(merged), ["p1", "m1"]);
});

test("mixed sources still give one open group and one resolved group", () => {
  const merged = mergeRoomPickupItems(
    [pickup("p1", "open"), pickup("p2", "resolved")],
    [missing("m1", "Open"), missing("m2", "Completed")],
    "p1",
    "Kitchen"
  );
  const { open, resolved } = partitionItems(merged);
  assert.deepEqual(ids(open), ["p1", "m1"]);
  assert.deepEqual(ids(resolved), ["p2", "m2"]);
});