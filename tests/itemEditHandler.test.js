// Mocked request handler for editPickupMissingItem.
//
//   node --import ./tests/helpers/register.mjs --test tests/itemEditHandler.test.js
//
// The real function runs unchanged; only the Base44 client is an in-memory
// double, so each branch is exercised with no live record and no signed-in user.

import test from "node:test";
import assert from "node:assert/strict";
import handler from "../base44/functions/editPickupMissingItem/entry.ts";
import { runHandler } from "./helpers/mockClient.mjs";

const project = {
  id: "proj_1",
  project_name: "Maple Kitchen",
  rooms: [{ room_name: "Kitchen" }],
};

const otherProject = { id: "proj_2", project_name: "Oak Bath", rooms: [{ room_name: "Bath" }] };

const missingItem = {
  id: "miss_1",
  project_id: "proj_1",
  room_name: "Kitchen",
  status: "Open",
  quantity: 2,
  item_description: "Door front",
  production_item_id: "card_1",
  missing_card_id: "card_1",
};

const pickupItem = {
  id: "pick_1",
  project_id: "proj_1",
  room_name: "Kitchen",
  title: "Toe kick",
  stage: "open",
  status: "open",
  production_item_id: "card_9",
};

const roster = [
  { id: "emp_1", full_name: "Sean", user_email: "sean@encore.test", archived: false, allowed_pages: ["ShopProduction"] },
  { id: "emp_2", full_name: "Calendar Only", user_email: "cal@encore.test", archived: false, allowed_pages: ["Calendar"] },
  { id: "emp_3", full_name: "Old Timer", user_email: "old@encore.test", archived: true, allowed_pages: ["ShopProduction"] },
  { id: "emp_4", full_name: "Ben Hunt", user_email: "ben@encore.test", archived: false, allowed_pages: ["PickupList"] },
];

const staff = { email: "sean@encore.test", role: "user", full_name: "Sean" };
const admin = { email: "boss@encore.test", role: "admin", full_name: "Boss" };

const base = {
  employees: roster,
  projects: [project, otherProject],
  missingItems: [missingItem],
  pickupItems: [pickupItem],
  cards: [{ id: "card_1", project_id: "proj_1", room_name: "Kitchen" }],
};

const saveDetails = { action: "save_details", source: "missing", item_id: "miss_1", patch: { item_description: "Door front" } };

// ---- Who may edit ---------------------------------------------------------

test("a signed-out caller is refused and nothing is written", async () => {
  const capability = await runHandler(handler, { ...base, user: null }, { action: "capability" });
  assert.equal(capability.status, 200);
  assert.equal(capability.body.allowed, false);

  const edit = await runHandler(handler, { ...base, user: null }, saveDetails);
  assert.equal(edit.status, 401);
  assert.equal(edit.writes.length, 0);
});

test("a signed-in person with no staff record is refused", async () => {
  const result = await runHandler(
    handler,
    { ...base, user: { email: "stranger@encore.test", role: "user" } },
    saveDetails
  );
  assert.equal(result.status, 403);
  assert.equal(result.writes.length, 0);
});

test("an active employee without a hosting page is refused", async () => {
  const result = await runHandler(
    handler,
    { ...base, user: { email: "cal@encore.test", role: "user" } },
    saveDetails
  );
  assert.equal(result.status, 403);
  assert.match(result.body.error, /page/i);
  assert.equal(result.writes.length, 0);
});

test("an archived employee is refused", async () => {
  const result = await runHandler(
    handler,
    { ...base, user: { email: "old@encore.test", role: "user" } },
    saveDetails
  );
  assert.equal(result.status, 403);
  assert.equal(result.writes.length, 0);
});

test("a client-portal account is refused even with a roster row", async () => {
  const result = await runHandler(
    handler,
    { ...base, user: staff, portalEmails: ["Sean@Encore.test"] },
    saveDetails
  );
  assert.equal(result.status, 403);
  assert.equal(result.writes.length, 0);
});

test("entitled staff get the capability flag without admin powers", async () => {
  const result = await runHandler(
    handler,
    { ...base, user: staff, visibleProjectIds: ["proj_1"] },
    { action: "capability" }
  );
  assert.equal(result.status, 200);
  assert.equal(result.body.allowed, true);
  assert.equal(result.body.isAdmin, false);
});

// ---- Project access -------------------------------------------------------

test("staff with access to the project may edit, and only allowed fields are written", async () => {
  const result = await runHandler(
    handler,
    { ...base, user: staff, visibleProjectIds: ["proj_1"] },
    {
      action: "save_details",
      source: "missing",
      item_id: "miss_1",
      patch: { item_description: "Door front", material: "Maple", quantity: 4 },
    }
  );
  assert.equal(result.status, 200);
  assert.equal(result.writes.length, 1);
  assert.deepEqual(Object.keys(result.writes[0].patch).sort(), [
    "item_description",
    "material",
    "quantity",
  ]);
  // The card link and the item's status are untouched.
  assert.equal(result.data.MissingItem[0].production_item_id, "card_1");
  assert.equal(result.data.MissingItem[0].status, "Open");
});

test("an item in a project the caller cannot read is refused", async () => {
  const item = { ...missingItem, project_id: "proj_2", room_name: "Bath" };
  const result = await runHandler(
    handler,
    { ...base, user: staff, missingItems: [item], visibleProjectIds: ["proj_1"] },
    saveDetails
  );
  assert.equal(result.status, 403);
  assert.match(result.body.error, /access to this item's project/i);
  assert.equal(result.writes.length, 0);
});

test("a room that is not part of the project is refused", async () => {
  const item = { ...missingItem, room_name: "Garage" };
  const result = await runHandler(
    handler,
    { ...base, user: staff, missingItems: [item], visibleProjectIds: ["proj_1"] },
    saveDetails
  );
  assert.equal(result.status, 403);
  assert.equal(result.writes.length, 0);
});

test("an item whose project no longer exists is refused", async () => {
  const item = { ...missingItem, project_id: "proj_gone" };
  const result = await runHandler(
    handler,
    { ...base, user: staff, missingItems: [item], visibleProjectIds: ["proj_1"] },
    saveDetails
  );
  assert.equal(result.status, 403);
  assert.equal(result.writes.length, 0);
});

test("an item the caller cannot read at all is not found", async () => {
  const result = await runHandler(
    handler,
    { ...base, user: staff, blockItemRead: true, visibleProjectIds: ["proj_1"] },
    saveDetails
  );
  assert.equal(result.status, 404);
  assert.equal(result.writes.length, 0);
});

test("an admin keeps full access, including a project the user client refuses", async () => {
  const result = await runHandler(
    handler,
    { ...base, user: admin, visibleProjectIds: [] },
    saveDetails
  );
  assert.equal(result.status, 200);
  assert.equal(result.writes.length, 1);
});

// ---- What may be written --------------------------------------------------

test("card links and other fields cannot be smuggled through an edit", async () => {
  const result = await runHandler(
    handler,
    { ...base, user: staff, visibleProjectIds: ["proj_1"] },
    {
      action: "save_details",
      source: "missing",
      item_id: "miss_1",
      patch: { item_description: "Door", production_item_id: "card_2" },
    }
  );
  assert.equal(result.status, 400);
  assert.equal(result.writes.length, 0);
});

test("staff may change a missing item's status with its existing stamps", async () => {
  const result = await runHandler(
    handler,
    { ...base, user: staff, visibleProjectIds: ["proj_1"] },
    { action: "set_status", source: "missing", item_id: "miss_1", status: "Ordered" }
  );
  assert.equal(result.status, 200);
  assert.equal(result.writes[0].patch.status, "Ordered");
  assert.equal(result.writes[0].patch.ordered_by, "Sean");
  assert.match(result.writes[0].patch.ordered_date, /^\d{4}-\d{2}-\d{2}$/);
});

test("staff may change a pickup item's stage, and an unknown status is refused", async () => {
  const ok = await runHandler(
    handler,
    { ...base, user: { email: "ben@encore.test", role: "user", full_name: "Ben Hunt" }, visibleProjectIds: ["proj_1"] },
    { action: "set_status", source: "pickup", item_id: "pick_1", status: "installers" }
  );
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.writes[0].patch, { stage: "installers", status: "in_progress" });

  const bad = await runHandler(
    handler,
    { ...base, user: staff, visibleProjectIds: ["proj_1"] },
    { action: "set_status", source: "pickup", item_id: "pick_1", status: "Ordered" }
  );
  assert.equal(bad.status, 400);
  assert.equal(bad.writes.length, 0);
});

test("an unknown action is refused before anything is read", async () => {
  const result = await runHandler(handler, { ...base, user: staff }, { action: "delete_item" });
  assert.equal(result.status, 400);
  assert.equal(result.writes.length, 0);
});