// Who may edit a Pickup / Missing item, and exactly what they may write.
//
//   node --test tests/itemEditAccess.test.js
//
// These are the same pure rules the editPickupMissingItem function applies after
// it loads the records, so each permission branch is exercised without a
// database, without a signed-in user and without touching any live record.

import test from "node:test";
import assert from "node:assert/strict";
import {
  ARCHIVED_REASON,
  PAGE_REASON,
  PORTAL_REASON,
  STAFF_REASON,
  detailPatch,
  itemScopeProblem,
  missingStatusPatch,
  pickupStatusPatch,
  staffEditDecision,
} from "../base44/shared/itemEditAccess.js";

const project = {
  id: "proj_1",
  project_name: "Maple Kitchen",
  rooms: [{ room_name: "Kitchen" }],
};

const missingItem = {
  id: "miss_1",
  project_id: "proj_1",
  room_name: "Kitchen",
  status: "Ordered",
  production_item_id: "card_1",
  missing_card_id: "card_1",
  quantity: 2,
  item_description: "Door front",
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
  { id: "emp_2", full_name: "Ben Hunt", email: "ben@encore.test", archived: false, allowed_pages: ["PickupList"] },
  { id: "emp_3", full_name: "Old Timer", user_email: "old@encore.test", archived: true, allowed_pages: ["ShopProduction"] },
  { id: "emp_4", full_name: "Calendar Only", user_email: "cal@encore.test", archived: false, allowed_pages: ["Calendar", "Notepad"] },
  { id: "emp_5", full_name: "No Pages", user_email: "none@encore.test", archived: false },
];

// ---- Identity -------------------------------------------------------------

test("signed-out callers are refused", () => {
  const decision = staffEditDecision({ user: null, employees: roster });
  assert.equal(decision.allowed, false);
  assert.equal(decision.status, 401);
});

test("an admin keeps full access", () => {
  const decision = staffEditDecision({ user: { email: "boss@encore.test", role: "admin" }, employees: [] });
  assert.equal(decision.allowed, true);
  assert.equal(decision.isAdmin, true);
  assert.equal(decision.name, "boss@encore.test");
});

test("active non-admin staff may edit, by either roster email field", () => {
  const viaUserEmail = staffEditDecision({
    user: { email: "sean@encore.test", role: "user", full_name: "Sean" },
    employees: roster,
  });
  assert.equal(viaUserEmail.allowed, true);
  assert.equal(viaUserEmail.isAdmin, false);
  assert.equal(viaUserEmail.name, "Sean");

  const viaEmail = staffEditDecision({
    user: { email: "ben@encore.test", role: "user" },
    employees: roster,
  });
  assert.equal(viaEmail.allowed, true);
  assert.equal(viaEmail.name, "Ben Hunt");
});

test("role=user with no staff record is refused", () => {
  const decision = staffEditDecision({
    user: { email: "stranger@encore.test", role: "user" },
    employees: roster,
  });
  assert.equal(decision.allowed, false);
  assert.equal(decision.status, 403);
  assert.equal(decision.reason, STAFF_REASON);
});

test("an archived employee is refused", () => {
  const decision = staffEditDecision({
    user: { email: "old@encore.test", role: "user" },
    employees: roster,
  });
  assert.equal(decision.allowed, false);
  assert.equal(decision.reason, ARCHIVED_REASON);
});

test("client-portal accounts are refused even with a matching roster row", () => {
  const byRole = staffEditDecision({
    user: { email: "sean@encore.test", role: "client" },
    employees: roster,
  });
  assert.equal(byRole.allowed, false);
  assert.equal(byRole.reason, PORTAL_REASON);

  const byEmail = staffEditDecision({
    user: { email: "sean@encore.test", role: "user" },
    employees: roster,
    portalEmails: ["Sean@Encore.test"],
  });
  assert.equal(byEmail.allowed, false);
  assert.equal(byEmail.reason, PORTAL_REASON);
});

test("an active employee with no page that hosts these items is refused", () => {
  // Being on the roster is not enough: the app's own page entitlement decides.
  for (const email of ["cal@encore.test", "none@encore.test"]) {
    const decision = staffEditDecision({ user: { email, role: "user" }, employees: roster });
    assert.equal(decision.allowed, false, email);
    assert.equal(decision.status, 403);
    assert.equal(decision.reason, PAGE_REASON);
  }
});

test("any one of the hosting pages is enough, and an admin needs none", () => {
  const byPickupList = staffEditDecision({
    user: { email: "ben@encore.test", role: "user" },
    employees: roster,
  });
  assert.equal(byPickupList.allowed, true);

  const admin = staffEditDecision({
    user: { email: "boss@encore.test", role: "admin" },
    employees: [],
  });
  assert.equal(admin.allowed, true);
  assert.equal(admin.isAdmin, true);
});

// ---- Field allowlists -----------------------------------------------------

test("a missing item accepts its own fields and derives the total from the sizes", () => {
  const { patch, error } = detailPatch("missing", {
    item_description: "  Door front ",
    material: "Maple",
    finish: "",
    size_breakdown: [
      { qty: 1, width: "20", length: "5 13/16" },
      { qty: 2, width: "20", length: "8 13/16" },
    ],
    quantity: 999,
  });
  assert.equal(error, undefined);
  assert.equal(patch.item_description, "Door front");
  assert.equal(patch.material, "Maple");
  assert.equal(patch.finish, null);
  // The caller's quantity is never trusted: it is the sum of the size rows.
  assert.equal(patch.quantity, 3);
  assert.equal(patch.width, "20");
  assert.equal(patch.length, "5 13/16 & 8 13/16");
});

test("card links, status, stage and audit fields cannot be smuggled through an edit", () => {
  for (const field of ["production_item_id", "missing_card_id", "status", "archived", "reported_by"]) {
    const { error } = detailPatch("missing", { item_description: "Door", [field]: "x" });
    assert.ok(error, `${field} must be refused`);
  }
  for (const field of ["stage", "production_stage", "production_item_id", "pts", "archived"]) {
    const { error } = detailPatch("pickup", { title: "Toe kick", [field]: "x" });
    assert.ok(error, `${field} must be refused`);
  }
});

test("a missing item's name may not be blanked, and text has a limit", () => {
  assert.ok(detailPatch("missing", { item_description: "   " }).error);
  assert.ok(detailPatch("missing", { description: "x".repeat(2001) }).error);
  assert.ok(detailPatch("missing", { quantity: 1.5 }).error);
  assert.ok(detailPatch("missing", { size_breakdown: [{ qty: 0, width: "20" }] }).error);
  assert.ok(detailPatch("missing", {}).error);
});

test("a pickup item accepts only its title, notes and priority", () => {
  const { patch, error } = detailPatch("pickup", {
    title: " Toe kick ",
    notes: "Two pieces",
    priority: "high",
  });
  assert.equal(error, undefined);
  assert.deepEqual(patch, { title: "Toe kick", notes: "Two pieces", priority: "high" });

  assert.ok(detailPatch("pickup", { priority: "urgent" }).error);
  assert.ok(detailPatch("pickup", { title: "" }).error);
});

// ---- Status ---------------------------------------------------------------

test("the missing flow keeps its legacy stamps", () => {
  assert.deepEqual(missingStatusPatch("Ordered", "Sean", "2026-12-14"), {
    status: "Ordered",
    ordered_by: "Sean",
    ordered_date: "2026-12-14",
  });
  assert.deepEqual(missingStatusPatch("Completed", "Sean", "2026-12-14"), {
    status: "Completed",
    resolved_date: "2026-12-14",
  });
  // "Resolved" is the legacy spelling of Completed and is still accepted.
  assert.deepEqual(missingStatusPatch("Resolved", "Sean", "2026-12-14"), {
    status: "Resolved",
    resolved_date: "2026-12-14",
  });
  // Reopening clears only the item's own resolved date.
  assert.deepEqual(missingStatusPatch("Open", "Sean", "2026-12-14"), {
    status: "Open",
    resolved_date: "",
  });
  assert.deepEqual(missingStatusPatch("At Job", "Sean", "2026-12-14"), { status: "At Job" });
  assert.equal(missingStatusPatch("Shipped", "Sean", "2026-12-14"), null);
});

test("a pickup status writes the same stage + status pair as before", () => {
  assert.deepEqual(pickupStatusPatch("open"), { stage: "open", status: "open" });
  assert.deepEqual(pickupStatusPatch("installers"), { stage: "installers", status: "in_progress" });
  assert.deepEqual(pickupStatusPatch("resolved"), { stage: "resolved", status: "resolved" });
  assert.equal(pickupStatusPatch("Ordered"), null);
});

// ---- Record scope ---------------------------------------------------------

test("an item in a real project room is editable", () => {
  assert.equal(itemScopeProblem({ item: missingItem, project, source: "missing" }), null);
  assert.equal(itemScopeProblem({ item: pickupItem, project, source: "pickup" }), null);
});

test("a room already used by the project's cards also counts as part of it", () => {
  const item = { ...missingItem, room_name: "Butler Pantry" };
  assert.ok(itemScopeProblem({ item, project, source: "missing" }));
  assert.equal(
    itemScopeProblem({ item, project, source: "missing", cardRooms: ["Butler Pantry"] }),
    null
  );
});

test("wrong project, wrong room, missing project and missing room are all refused", () => {
  assert.ok(itemScopeProblem({ item: { ...missingItem, project_id: "proj_2" }, project, source: "missing" }));
  assert.ok(itemScopeProblem({ item: { ...missingItem, room_name: "Garage" }, project, source: "missing" }));
  assert.ok(itemScopeProblem({ item: missingItem, project: null, source: "missing" }));
  assert.ok(itemScopeProblem({ item: { ...missingItem, room_name: "" }, project, source: "missing" }));
  assert.ok(itemScopeProblem({ item: null, project, source: "missing" }));
  assert.ok(itemScopeProblem({ item: missingItem, project, source: "task" }));
});

test("the scope check never changes the record it inspects", () => {
  const before = JSON.stringify(missingItem);
  itemScopeProblem({ item: missingItem, project, source: "missing" });
  assert.equal(JSON.stringify(missingItem), before);
});