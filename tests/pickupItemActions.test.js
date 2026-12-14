// Pickup / Missing card actions — who may edit what.
//
//   node --test tests/pickupItemActions.test.js
//
// Pure rules only — no app, no database, no writes. These are the same
// functions the card renders from, so "an admin sees Edit, a shop user does
// not" is proven here instead of by poking at a real job's records.

import test from "node:test";
import assert from "node:assert/strict";
import {
  MISSING_EDIT_ROLES,
  canEditMissingDetails,
  cardActions,
} from "../src/lib/pickupItemActions.js";

const ROLES = ["admin", "user", "client", undefined, null, ""];

test("only the admin role may edit details or change status", () => {
  assert.deepEqual(MISSING_EDIT_ROLES, ["admin"]);
  for (const role of ROLES) {
    assert.equal(
      canEditMissingDetails(role),
      role === "admin",
      `role ${JSON.stringify(role)}`
    );
  }
});

test("an authorized viewer gets the status menu and Edit on an open missing item", () => {
  const actions = cardActions({
    source: "missing",
    resolved: false,
    linkedCardId: "card-1",
    role: "admin",
  });
  assert.equal(actions.showStatusMenu, true);
  assert.equal(actions.showEditDetails, true);
  assert.equal(actions.showSendToProduction, false);
  assert.equal(actions.showDelete, true);
});

test("an unauthorized viewer keeps the card readable but gets no edit or status menu", () => {
  for (const role of ["user", "client", undefined]) {
    const actions = cardActions({
      source: "missing",
      resolved: false,
      linkedCardId: "",
      role,
    });
    assert.equal(actions.showStatusMenu, false, `status menu for ${role}`);
    assert.equal(actions.showEditDetails, false, `edit for ${role}`);
    assert.equal(actions.showDelete, true, `delete for ${role}`);
  }
});

test("a resolved missing item stays read-only even for an admin", () => {
  const actions = cardActions({
    source: "missing",
    resolved: true,
    linkedCardId: "card-1",
    role: "admin",
  });
  assert.equal(actions.showEditDetails, false);
  assert.equal(actions.showStatusMenu, true, "status can still be reopened");
});

test("a pickup item never gets the missing-details edit, and only an unlinked open one can be sent", () => {
  const open = cardActions({ source: "pickup", resolved: false, linkedCardId: "", role: "admin" });
  assert.equal(open.showEditDetails, false);
  assert.equal(open.showSendToProduction, true);

  const linked = cardActions({ source: "pickup", resolved: false, linkedCardId: "card-9", role: "admin" });
  assert.equal(linked.showSendToProduction, false);

  const done = cardActions({ source: "pickup", resolved: true, linkedCardId: "", role: "admin" });
  assert.equal(done.showSendToProduction, false);
});

test("device and viewport play no part — the same role always gets the same actions", () => {
  const shapes = [
    { source: "missing", resolved: false, linkedCardId: "a" },
    { source: "pickup", resolved: false, linkedCardId: "" },
  ];
  for (const shape of shapes) {
    const admin = cardActions({ ...shape, role: "admin" });
    const user = cardActions({ ...shape, role: "user" });
    assert.deepEqual(admin, cardActions({ ...shape, role: "admin" }));
    assert.equal(admin.showStatusMenu, true);
    assert.equal(user.showStatusMenu, false);
  }
});