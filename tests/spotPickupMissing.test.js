// Marked Spot → Pickup / Missing rows for one production card.
//
//   node --test tests/spotPickupMissing.test.js
//
// Pure fixtures over the real model functions the section calls: what counts as
// "associated with this card", the active/resolved split, and dedupe of a legacy
// pickup mirror by its established card link only. Source checks cover the parts a
// browser would otherwise be needed for: the shared queries and editors are reused,
// nothing is matched by title, and rendering writes nothing.
// No app, no database, no writes.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  adaptMissingItem,
  adaptPickupItem,
  buildCardItems,
  dedupeByExplicitLink,
  partitionUnified,
} from "../src/lib/pickupMissingModel.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const section = read("src/components/production/spot/SpotPickupMissingSection.jsx");
const spotCard = read("src/components/production/spot/SpotProductionCard.jsx");
const spotDialog = read("src/components/production/room-workspace/OnsiteSpotDialog.jsx");

const PROJECT = { id: "proj-1", project_name: "Eves" };
const ROOM = "Kitchen";

const CARD = { id: "card-7", type: "cabinet", project_id: "proj-1", room_name: ROOM };
const MISSING_CHILD = { id: "card-missing-7", type: "cabinet", project_id: "proj-1", room_name: ROOM };
const PICKUP_CARD = { id: "card-pickup-1", type: "pickup", project_id: "proj-1", room_name: ROOM };
const OTHER_CARD = { id: "card-9", type: "cabinet", project_id: "proj-1", room_name: ROOM };

const missing = (overrides) => ({
  id: "m",
  project_id: "proj-1",
  project_name: "Eves",
  room_name: ROOM,
  production_item_name: "7. R1C12 Sink TPO",
  reported_by: "Shop",
  reported_at: "2026-12-01T10:00:00Z",
  status: "Open",
  item_description: "Door Front",
  quantity: 1,
  ...overrides,
});

const pickup = (overrides) => ({
  id: "p",
  project_id: "proj-1",
  project_name: "Eves",
  room_name: ROOM,
  title: "Pickup part",
  stage: "open",
  status: "open",
  source: "production",
  ...overrides,
});

const missingItems = [
  // reported against the selected card, still open
  missing({ id: "m-open", production_item_id: CARD.id, missing_card_id: MISSING_CHILD.id, item_description: "Door Front" }),
  // reported against the same card, already completed (Room Info's older report)
  missing({ id: "m-done", production_item_id: CARD.id, status: "Completed", item_description: "Toe Kick", quantity: 2 }),
  // same room, a DIFFERENT production card — must never appear
  missing({ id: "m-other-card", production_item_id: OTHER_CARD.id, item_description: "Drawer Front" }),
  // a different job that happens to share the room name — must never appear
  missing({ id: "m-other-job", project_id: "proj-2", project_name: "Other", production_item_id: "card-x", item_description: "Panel" }),
  // archived — excluded
  missing({ id: "m-archived", production_item_id: CARD.id, archived: true }),
];

const pickupItems = [
  // legacy pickup item created from the selected card (its own record, no mirror)
  pickup({ id: "p-card", production_item_id: CARD.id, title: "Sink base panel" }),
  // mirror of the missing report's generated card — dropped only when reading that card
  pickup({ id: "p-mirror", production_item_id: MISSING_CHILD.id, title: "Door Front", stage: "resolved", status: "resolved" }),
  // pickup row for another card in the same room — excluded
  pickup({ id: "p-other", production_item_id: OTHER_CARD.id, title: "Other card part" }),
  // pickup row for another job — excluded
  pickup({ id: "p-other-job", project_id: "proj-2", project_name: "Other", production_item_id: CARD.id }),
];

// ---- What belongs to the card -------------------------------------------

test("only records linked by the card's own id fields are included", () => {
  const rows = buildCardItems({ pickupItems, missingItems, card: CARD });
  const ids = rows.map((r) => r.id).sort();
  assert.deepEqual(ids, ["m-done", "m-open", "p-card"]);
  // Another card in the same room, another job, and archived rows never leak in.
  for (const id of ["m-other-card", "m-other-job", "m-archived", "p-other", "p-other-job", "p-mirror"]) {
    assert.ok(!ids.includes(id), `${id} must not appear`);
  }
});

test("a card with no links returns an empty list, never a fabricated row", () => {
  assert.deepEqual(buildCardItems({ pickupItems, missingItems, card: { id: "card-none", project_id: "proj-1" } }), []);
  assert.deepEqual(buildCardItems({ pickupItems, missingItems, card: null }), []);
});

test("active and resolved are counted separately", () => {
  const rows = buildCardItems({ pickupItems, missingItems, card: CARD });
  const { open, resolved } = partitionUnified(rows);
  assert.deepEqual(open.map((r) => r.id).sort(), ["m-open", "p-card"]);
  assert.deepEqual(resolved.map((r) => r.id), ["m-done"]);
  assert.equal(open.length, 2);
  assert.equal(resolved.length, 1);
});

test("two different records on the same parent card are both kept", () => {
  // No explicit link ties the legacy pickup row to the missing report, so nothing
  // is merged by title or cabinet coincidence.
  const rows = buildCardItems({ pickupItems, missingItems, card: CARD });
  assert.ok(rows.some((r) => r.id === "m-open"));
  assert.ok(rows.some((r) => r.id === "p-card"));
});

// ---- Duplicate representations ------------------------------------------

test("the generated missing card shows the missing record once, not its pickup mirror", () => {
  const rows = buildCardItems({ pickupItems, missingItems, card: MISSING_CHILD });
  const deduped = dedupeByExplicitLink(rows, new Map([[MISSING_CHILD.id, MISSING_CHILD]]));
  assert.deepEqual(deduped.map((r) => r.id), ["m-open"]);
});

test("a pickup-type card keeps one entry when its mirror exists", () => {
  const rows = buildCardItems({
    pickupItems: [pickup({ id: "p-own", production_item_id: PICKUP_CARD.id })],
    missingItems: [missing({ id: "m-on-pickup", production_item_id: PICKUP_CARD.id })],
    card: PICKUP_CARD,
  });
  const deduped = dedupeByExplicitLink(rows, new Map([[PICKUP_CARD.id, PICKUP_CARD]]));
  assert.deepEqual(deduped.map((r) => r.id), ["m-on-pickup"]);
});

test("dedupe never merges rows across jobs", () => {
  // Same explicit mirror link, but the pickup row belongs to another job: the
  // existing rule keeps it rather than merging two jobs' records.
  const rows = [
    adaptMissingItem(missing({ id: "m-a", production_item_id: "card-a", missing_card_id: "card-mirror" })),
    adaptPickupItem(pickup({ id: "p-a", project_id: "proj-2", project_name: "Other", production_item_id: "card-mirror" })),
  ];
  assert.deepEqual(dedupeByExplicitLink(rows, new Map()).map((r) => r.id), ["m-a", "p-a"]);

  // Same job and room: the pickup mirror is dropped, as the room lists already do.
  const sameJob = [
    adaptMissingItem(missing({ id: "m-a", production_item_id: "card-a", missing_card_id: "card-mirror" })),
    adaptPickupItem(pickup({ id: "p-a", production_item_id: "card-mirror" })),
  ];
  assert.deepEqual(dedupeByExplicitLink(sameJob, new Map()).map((r) => r.id), ["m-a"]);
});

test("the section reads the card's fields, not its project", () => {
  assert.equal(PROJECT.id, CARD.project_id);
  const rows = buildCardItems({ pickupItems: [], missingItems, card: CARD });
  assert.ok(rows.every((r) => r.production_item_id === CARD.id || r.missing_card_id === CARD.id));
});

// ---- The component -------------------------------------------------------

test("the block sits under the real card and above spot notes", () => {
  assert.match(spotCard, /<SpotPickupMissingSection key=\{card\.id\} card=\{card\} \/>/);
  const cardIndex = spotCard.indexOf("<SafeProductionCard");
  const sectionIndex = spotCard.indexOf("<SpotPickupMissingSection");
  assert.ok(cardIndex > -1 && sectionIndex > cardIndex, "section follows the card");
  // Notes/tasks live in the panel, rendered after the card block.
  assert.match(spotDialog, /<SpotProductionCard key=\{link\.id\}/);
  assert.ok(spotDialog.indexOf("<SpotProductionCard") < spotDialog.indexOf("<OnsitePhotoNotesTasksPanel"));
});

test("it reuses the shared queries, model and existing editors", () => {
  assert.match(section, /queryKey: \["pickupItems"\]/);
  assert.match(section, /queryKey: \["missingItems"\]/);
  assert.match(section, /buildCardItems/);
  assert.match(section, /dedupeByExplicitLink/);
  assert.match(section, /partitionUnified/);
  assert.match(section, /import MissingItemEditDialog/);
  assert.match(section, /import PickupItemEditDialog/);
  // The editors' own Save is the only write path.
  assert.match(section, /base44\.entities\.MissingItem\.update/);
  assert.match(section, /base44\.entities\.PickupItem\.update/);
  assert.doesNotMatch(section, /\.delete\(|\.create\(|\.bulkCreate|reportMissingItem/);
  // Never matched by text.
  assert.doesNotMatch(section, /\.includes\(|\.title ===|item_description ===|room_name ===/);
});

test("own loading, error and empty states, and resolved collapsed by default", () => {
  assert.match(section, /Loading items…/);
  assert.match(section, /Could not load this card&apos;s pickup and missing items\./);
  assert.match(section, /No pickup or missing items are linked to this card\./);
  assert.match(section, /useState\(false\)/);
  assert.match(section, /aria-expanded=\{showResolved\}/);
  assert.match(section, /Resolved \(\{resolved\.length\}\)/);
});

test("rows show name, status, qty/size and notes, and open the item editor", () => {
  // The status badge is the app's one status control, sitting beside the row body.
  assert.match(section, /<MissingItemStatusSelect/);
  assert.match(section, /canEdit=\{actions\.showStatusMenu\}/);
  assert.match(section, /busy=\{busyKey === item\.key\}/);
  assert.match(section, /totalQty\(item\)/);
  assert.match(section, /sizeSummary\(item\)/);
  assert.match(section, /item\.notes/);
  assert.match(section, /setDetail\(item\)/);
  // Dialogs open above the photo.
  assert.match(section, /const DIALOG_LAYER = "z-\[170\]"/);
  assert.match(section, /contentClassName=\{DIALOG_LAYER\}/);
});

test("rendering the block writes nothing", () => {
  assert.doesNotMatch(section, /useEffect/);
});