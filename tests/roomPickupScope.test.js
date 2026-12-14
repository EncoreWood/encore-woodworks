// Room narrowing + pickup/missing merge tests for the Room Workspace.
//
//   node --test tests/roomPickupScope.test.js
//
// Pure functions only — no app, no database, no writes.

import test from "node:test";
import assert from "node:assert/strict";
import { mergeRoomPickupItems, countOpenItems } from "../src/components/pickup/pickupStages.js";
import { scopeToRoom, matchesRoom } from "../src/lib/roomScope.js";

const pickup = (over = {}) => ({
  id: "p1", project_id: "proj1", project_name: "Eves Kitchen Job", room_name: "Eves Kitchen",
  title: "Door front", type: "missing", stage: "open", archived: false, ...over,
});

const missing = (over = {}) => ({
  id: "m1", project_id: "proj1", project_name: "Eves Kitchen Job", room_name: "Eves Kitchen",
  production_item_name: "Island panel", status: "Open", archived: false, ...over,
});

test("keeps only the current room of the current project", () => {
  const merged = mergeRoomPickupItems(
    [pickup(), pickup({ id: "p2", room_name: "Bathroom" }), pickup({ id: "p3", project_id: "proj2" })],
    [missing(), missing({ id: "m2", room_name: "Laundry" })],
    "proj1",
    "Eves Kitchen"
  );
  assert.deepEqual(merged.map(i => i.id).sort(), ["m1", "p1"]);
});

test("archived items are hidden", () => {
  const merged = mergeRoomPickupItems(
    [pickup({ archived: true })],
    [missing({ archived: true })],
    "proj1",
    "Eves Kitchen"
  );
  assert.equal(merged.length, 0);
});

test("open count treats Completed missing items as done", () => {
  const merged = mergeRoomPickupItems(
    [pickup()],
    [missing({ id: "m1", status: "Completed" }), missing({ id: "m2", status: "Ready" })],
    "proj1",
    "Eves Kitchen"
  );
  assert.equal(merged.length, 3);
  assert.equal(countOpenItems(merged), 2);
});

test("room matching ignores case and surrounding spaces", () => {
  assert.equal(matchesRoom({ room_name: " eves kitchen " }, "Eves Kitchen"), true);
  assert.equal(matchesRoom({ room_name: "Bathroom" }, "Eves Kitchen"), false);
});

test("onsite photos narrow to the current room and project", () => {
  const photos = [
    { id: "o1", project_id: "proj1", room_name: "Eves Kitchen" },
    { id: "o2", project_id: "proj1", room_name: "Bathroom" },
    { id: "o3", project_id: "proj2", room_name: "Eves Kitchen" },
    { id: "o4", project_id: "proj1", room_name: " eves kitchen" },
  ];
  assert.deepEqual(scopeToRoom(photos, "proj1", "Eves Kitchen").map(p => p.id), ["o1", "o4"]);
});