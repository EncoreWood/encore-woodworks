// Pickup / Missing card actions — which controls a card offers.
//
//   node --test tests/pickupItemActions.test.js
//
// Pure rules only — no app, no database, no writes. These are the same helpers
// the card renders from. Who may actually edit is decided on the server (the
// editPickupMissingItem function), so the flag passed in here is only ever the
// server's answer, never a role read in the browser.

import test from "node:test";
import assert from "node:assert/strict";
import { cardActions } from "../src/lib/pickupItemActions.js";

test("with the edit capability, an open missing item gets the status menu and Edit", () => {
  const actions = cardActions({
    source: "missing",
    resolved: false,
    linkedCardId: "card-1",
    canEdit: true,
  });
  assert.equal(actions.showStatusMenu, true);
  assert.equal(actions.showEditDetails, true);
  assert.equal(actions.showProductionMenu, false);
  assert.equal(actions.showDelete, true);
});

test("without the capability the card stays readable but offers no edit or status menu", () => {
  for (const canEdit of [false, undefined, null, 0]) {
    const actions = cardActions({
      source: "missing",
      resolved: false,
      linkedCardId: "",
      canEdit,
    });
    assert.equal(actions.showStatusMenu, false, `status menu for ${canEdit}`);
    assert.equal(actions.showEditDetails, false, `edit for ${canEdit}`);
    assert.equal(actions.showDelete, true, `delete for ${canEdit}`);
  }
});

test("a resolved item stays read-only for details, but its status can be reopened", () => {
  const actions = cardActions({
    source: "missing",
    resolved: true,
    linkedCardId: "card-1",
    canEdit: true,
  });
  assert.equal(actions.showEditDetails, false);
  assert.equal(actions.showStatusMenu, true);
});

test("a pickup item gets its own details edit, and the production menu while it is open", () => {
  const open = cardActions({ source: "pickup", resolved: false, linkedCardId: "", canEdit: true });
  assert.equal(open.showEditDetails, true);
  assert.equal(open.showProductionMenu, true);

  // Once it has a card the same menu is what takes it back out.
  const linked = cardActions({ source: "pickup", resolved: false, linkedCardId: "card-9", canEdit: true });
  assert.equal(linked.showProductionMenu, true);

  const done = cardActions({ source: "pickup", resolved: true, linkedCardId: "", canEdit: true });
  assert.equal(done.showProductionMenu, false);
  assert.equal(done.showEditDetails, false);
});

test("the same capability always yields the same actions", () => {
  const shapes = [
    { source: "missing", resolved: false, linkedCardId: "a" },
    { source: "pickup", resolved: false, linkedCardId: "" },
  ];
  for (const shape of shapes) {
    const granted = cardActions({ ...shape, canEdit: true });
    const denied = cardActions({ ...shape, canEdit: false });
    assert.deepEqual(granted, cardActions({ ...shape, canEdit: true }));
    assert.equal(granted.showStatusMenu, true);
    assert.equal(denied.showStatusMenu, false);
  }
});