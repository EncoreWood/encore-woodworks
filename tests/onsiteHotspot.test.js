// Card marks on onsite photos: the geometry, the card lookup and the storage
// limit that stops a link being saved.
//
//   node --import ./tests/helpers/register.mjs --test tests/onsiteHotspot.test.js
//
// These are pure-module checks plus one read of the real entity schema, which is
// what proves the limit. Nothing here writes a record.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  HOTSPOT_SAVE_BLOCKED_NOTICE,
  HOTSPOT_TOOLS,
  MAX_HOTSPOT_ID,
  OVERLAY_STORAGE,
  hotspotFromPoints,
  hotspotProblem,
  hotspotTargetProblem,
  isMeaningfulHotspot,
  overlayStoresHotspots,
  resolveHotspotTarget,
  roomCards,
  searchRoomCards,
} from "../src/lib/onsiteHotspots.js";
import { MARKUP_TOOLS } from "../src/lib/onsiteAnnotation.js";

// ---- Geometry ------------------------------------------------------------

test("a tap becomes a pin and a drag becomes an area, both normalized", () => {
  const pin = hotspotFromPoints("pin", [{ x: 0.123456, y: 0.5 }]);
  assert.deepEqual(pin, { tool: "pin", points: [{ x: 0.1235, y: 0.5 }] });

  const region = hotspotFromPoints("region", [{ x: 0.1, y: 0.2 }, { x: 0.6, y: 0.8 }]);
  assert.deepEqual(region, { tool: "region", points: [{ x: 0.1, y: 0.2 }, { x: 0.6, y: 0.8 }] });
});

test("geometry is clamped into the photo and unknown tools are refused", () => {
  const outside = hotspotFromPoints("pin", [{ x: -3, y: 12 }]);
  assert.deepEqual(outside.points[0], { x: 0, y: 1 });
  assert.equal(hotspotFromPoints("pen", [{ x: 0.5, y: 0.5 }]), null);
  assert.equal(hotspotFromPoints("region", [{ x: 0.5, y: 0.5 }]), null);
  assert.equal(hotspotFromPoints("pin", []), null);
});

test("a stray tap is not an area, but every tap is a spot", () => {
  assert.equal(isMeaningfulHotspot(hotspotFromPoints("pin", [{ x: 0.4, y: 0.4 }])), true);
  assert.equal(
    isMeaningfulHotspot(hotspotFromPoints("region", [{ x: 0.4, y: 0.4 }, { x: 0.405, y: 0.405 }])),
    false
  );
  assert.equal(
    isMeaningfulHotspot(hotspotFromPoints("region", [{ x: 0.4, y: 0.4 }, { x: 0.6, y: 0.7 }])),
    true
  );
  assert.equal(isMeaningfulHotspot(null), false);
});

// ---- Validation of what a mark and its target may carry -------------------

test("a valid pin and area pass validation", () => {
  assert.equal(hotspotProblem(hotspotFromPoints("pin", [{ x: 0.2, y: 0.3 }])), null);
  assert.equal(hotspotProblem(hotspotFromPoints("region", [{ x: 0.2, y: 0.3 }, { x: 0.7, y: 0.9 }])), null);
});

test("bad geometry is refused", () => {
  assert.match(hotspotProblem(null), /not valid/);
  assert.match(hotspotProblem({ tool: "pen", points: [{ x: 0.1, y: 0.1 }] }), /not supported/);
  assert.match(hotspotProblem({ tool: "pin", points: [] }), /no position/);
  assert.match(hotspotProblem({ tool: "pin", points: [{ x: 1.4, y: 0.1 }] }), /outside the photo/);
  assert.match(hotspotProblem({ tool: "pin", points: [{ x: "0.1", y: 0.1 }] }), /invalid point/);
  assert.match(
    hotspotProblem({ tool: "region", points: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }, { x: 0.3, y: 0.3 }] }),
    /too many points/
  );
});

test("a target must name a known kind and a real id", () => {
  assert.equal(hotspotTargetProblem({ kind: "pickup", id: "pickup_1" }), null);
  assert.equal(hotspotTargetProblem({ kind: "production", id: "card_1" }), null);
  assert.match(hotspotTargetProblem({ kind: "photo", id: "x" }), /can't be linked/);
  assert.match(hotspotTargetProblem({ kind: "pickup", id: "  " }), /Choose the card/);
  assert.match(hotspotTargetProblem({ kind: "pickup", id: "a".repeat(MAX_HOTSPOT_ID + 1) }), /not valid/);
  assert.match(hotspotTargetProblem(null), /not valid/);
});

// ---- The cards the picker may offer --------------------------------------

const cards = [
  { id: "c1", name: "Base Cabinet", type: "cabinet", stage: "build", project_id: "p1", room_name: "Laundry" },
  { id: "c2", name: "End Panel", type: "end_panel", stage: "cut", project_id: "p1", room_name: "Laundry" },
  { id: "c3", name: "Merged Cut", type: "cut", stage: "complete", project_id: "p1", room_name: "Laundry", is_merged: true },
  { id: "c4", name: "Job Info Only", type: "cabinet", stage: "build", project_id: "p1", room_name: "Laundry", is_job_info: true },
  { id: "c5", name: "Other Room", type: "cabinet", stage: "build", project_id: "p1", room_name: "Kitchen" },
  { id: "c6", name: "Other Job", type: "cabinet", stage: "build", project_id: "p2", room_name: "Laundry" },
];

test("only this job and room's real cards are offered", () => {
  const offered = roomCards(cards, { projectId: "p1", roomName: "Laundry" });
  assert.deepEqual(offered.map((c) => c.id).sort(), ["c1", "c2"]);
});

test("search narrows the room's cards and stays alphabetical", () => {
  const offered = roomCards(cards, { projectId: "p1", roomName: "Laundry" });
  assert.deepEqual(searchRoomCards(offered, "").map((c) => c.name), ["Base Cabinet", "End Panel"]);
  assert.deepEqual(searchRoomCards(offered, "panel").map((c) => c.id), ["c2"]);
  assert.deepEqual(searchRoomCards(offered, "cut").map((c) => c.id), ["c2"]);
  assert.deepEqual(searchRoomCards(offered, "nothing"), []);
});

// ---- Live title, type and status -----------------------------------------

const pickupById = new Map([
  ["pk1", { id: "pk1", title: "Door front", type: "missing", stage: "ready_at_shop" }],
]);
const cardById = new Map([
  ["c1", { id: "c1", name: "Base Cabinet", type: "cabinet", stage: "build", project_id: "p1", room_name: "Laundry" }],
  ["c5", { id: "c5", name: "Other Room", type: "cabinet", stage: "build", project_id: "p1", room_name: "Kitchen" }],
  ["c3", { id: "c3", name: "Merged", type: "cut", stage: "complete", project_id: "p1", room_name: "Laundry", is_merged: true }],
]);

test("a live pickup item and card read their own title, type and status", () => {
  const pickup = resolveHotspotTarget({ kind: "pickup", id: "pk1" }, { pickupById });
  assert.equal(pickup.available, true);
  assert.equal(pickup.title, "Door front");
  assert.equal(pickup.status, "ready_at_shop");

  const card = resolveHotspotTarget(
    { kind: "production", id: "c1" },
    { cardById, projectId: "p1", roomName: "Laundry" }
  );
  assert.equal(card.available, true);
  assert.equal(card.title, "Base Cabinet");
  assert.equal(card.status, "build");
});

test("a removed, merged or moved card reads as a neutral unavailable link", () => {
  const gone = resolveHotspotTarget({ kind: "pickup", id: "nope" }, { pickupById });
  assert.equal(gone.available, false);
  assert.match(gone.title, /unavailable/);

  const moved = resolveHotspotTarget(
    { kind: "production", id: "c5" },
    { cardById, projectId: "p1", roomName: "Laundry" }
  );
  assert.equal(moved.available, false);

  const merged = resolveHotspotTarget(
    { kind: "production", id: "c3" },
    { cardById, projectId: "p1", roomName: "Laundry" }
  );
  assert.equal(merged.available, false);

  const unknown = resolveHotspotTarget({ kind: "other", id: "x" }, {});
  assert.equal(unknown.available, false);
});

// ---- The storage limit, checked against the real entity schema -----------

const schema = JSON.parse(
  readFileSync(new URL("../base44/entities/RoomOnsiteImage.jsonc", import.meta.url), "utf8")
);
const markSchema = schema.properties.overlay.items;

test("the photo markup schema can only hold pen/arrow/box marks", () => {
  assert.deepEqual(Object.keys(markSchema.properties).sort(), OVERLAY_STORAGE.markFields.slice().sort());
  assert.deepEqual(markSchema.properties.tool.enum, OVERLAY_STORAGE.markTools);
});

test("so a card link cannot be stored without changing that shared schema", () => {
  assert.equal(overlayStoresHotspots(), false);
  for (const tool of HOTSPOT_TOOLS) {
    assert.equal(markSchema.properties.tool.enum.includes(tool), false, tool);
  }
  assert.equal("target_kind" in markSchema.properties, false);
  assert.equal("target_id" in markSchema.properties, false);
});

test("a card mark is never one of the saved markup tools", () => {
  for (const tool of HOTSPOT_TOOLS) assert.equal(MARKUP_TOOLS.includes(tool), false, tool);
});

test("the limit is stated plainly to the user", () => {
  assert.match(HOTSPOT_SAVE_BLOCKED_NOTICE, /Nothing was saved/);
});