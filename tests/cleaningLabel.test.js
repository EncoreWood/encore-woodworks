// Focused tests for the display-only cleaning label used by the calendar grids.
//
//   node tests/cleaningLabel.test.js

import assert from "node:assert/strict";
import {
  cleaningGridLabel,
  cleaningInitials,
  nameInitials,
} from "../src/components/calendar/cleaningLabel.js";

// Manual Bathroom Cleaning entry and the Monday/Wednesday rotation row both
// carry the assigned full names as their title.
const manual = { kind: "cleaning", title: "Christian Hamilton, Jordan Svedin" };
const rotation = { kind: "cleaningWeek", title: "Christian Hamilton, Jordan Svedin" };

assert.equal(cleaningGridLabel(manual), "Cleaning · CH, JS");
assert.equal(cleaningGridLabel(rotation), "Cleaning · CH, JS");

// Assigned order is kept.
assert.equal(
  cleaningGridLabel({ kind: "cleaningWeek", title: "Jordan Svedin, Christian Hamilton" }),
  "Cleaning · JS, CH"
);

// Missing names read Cleaning alone, with no dangling separator.
assert.equal(cleaningGridLabel({ kind: "cleaning", title: "Cleaning" }), "Cleaning");
assert.equal(cleaningGridLabel({ kind: "cleaningWeek", title: "" }), "Cleaning");
assert.equal(cleaningGridLabel({ kind: "cleaning", title: " , " }), "Cleaning");

// Already formatted initials are preferred over guessing.
assert.equal(cleaningGridLabel({ kind: "cleaning", title: "CH, JS" }), "Cleaning · CH, JS");
assert.equal(nameInitials("CH"), "CH");

// Other event kinds keep their own title.
assert.equal(cleaningGridLabel({ kind: "project", title: "Christian Hamilton" }), null);
assert.equal(cleaningGridLabel({ kind: "task", title: "Clean up" }), null);

// Name helpers.
assert.equal(nameInitials("Christian Hamilton"), "CH");
assert.equal(nameInitials("Jordan Svedin"), "JS");
assert.equal(nameInitials("Christian"), "C");
assert.equal(cleaningInitials(["Christian Hamilton", "Jordan Svedin"]), "CH, JS");

console.log("cleaningLabel tests passed");