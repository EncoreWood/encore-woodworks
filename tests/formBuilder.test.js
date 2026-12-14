// Tests for the Google-Forms-style helpers behind the app's configurable Forms.
//
//   node --import ./tests/helpers/register.mjs --test tests/formBuilder.test.js
//
// Everything here is a pure function: no network, no records, no live forms.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GRID_TYPE,
  applyType,
  builderTypeOf,
  duplicateField,
  fieldIssues,
  formatAnswer,
  isAnswered,
  isGridField,
  newField,
  typeOptionsFor,
} from "../src/components/forms/formDraft.js";

const legacySelect = {
  id: "f-legacy",
  label: "Which area?",
  type: "select",
  required: true,
  options: ["Cut", "Build"],
};

const legacyUnknown = {
  id: "f-unknown",
  label: "Signature",
  type: "signature",
  required: false,
  options: ["kept"],
  meta: { version: 2 },
  width: 3,
};

const gridField = {
  id: "f-grid",
  label: "Rate the areas",
  type: "select",
  required: true,
  options: ["Good", "Needs work"],
  rows: ["Cut", "Build"],
};

test("a grid round-trips through the builder without changing its stored shape", () => {
  const field = applyType({ id: "f1", label: "Rate", type: "text", required: false }, GRID_TYPE);

  assert.equal(field.type, "select", "the stored type stays inside the existing schema enum");
  assert.equal(builderTypeOf(field), GRID_TYPE, "the builder reads it back as a grid");
  assert.equal(isGridField(field), true);
  assert.equal(field.rows.length, 2, "two blank statements to start from");
  assert.equal(field.options.length, 2, "two blank choices to start from");

  // Same field after a save + reload: still a grid, still the same shape.
  const reloaded = JSON.parse(JSON.stringify(field));
  assert.equal(builderTypeOf(reloaded), GRID_TYPE);
  assert.deepEqual(reloaded.rows, field.rows);
  assert.deepEqual(reloaded.options, field.options);
});

test("switching a legacy dropdown to a grid keeps its options, and back keeps them too", () => {
  const asGrid = applyType(legacySelect, GRID_TYPE);
  assert.deepEqual(asGrid.options, ["Cut", "Build"], "existing options become the grid columns");
  assert.equal(builderTypeOf(asGrid), GRID_TYPE);

  const backToDropdown = applyType(asGrid, "select");
  assert.deepEqual(backToDropdown.options, ["Cut", "Build"]);
  assert.deepEqual(backToDropdown.rows, [], "a dropdown is not a grid");
  assert.equal(builderTypeOf(backToDropdown), "select");
});

test("unknown stored types and their extra metadata survive every edit path", () => {
  const retyped = applyType(legacyUnknown, "text");
  assert.equal(retyped.type, "text");
  assert.deepEqual(retyped.options, ["kept"], "options are not dropped when the type changes");
  assert.deepEqual(retyped.meta, { version: 2 });
  assert.equal(retyped.width, 3);

  const copy = duplicateField(legacyUnknown);
  assert.notEqual(copy.id, legacyUnknown.id, "a duplicate gets its own id");
  assert.equal(copy.type, "signature", "the stored type is never converted");
  assert.deepEqual(copy.meta, { version: 2 });
  assert.equal(copy.width, 3);
  assert.deepEqual(copy.options, ["kept"]);
  assert.equal(copy.label, "Signature (copy)");

  // The type menu still shows the stored type so it cannot be lost by accident.
  const options = typeOptionsFor(legacyUnknown);
  assert.ok(options.some((option) => option.value === "signature"));
});

test("a whole form survives a save/reload with legacy, grid and unknown fields intact", () => {
  const fields = [legacySelect, gridField, legacyUnknown];
  const saved = JSON.parse(JSON.stringify({ fields }));
  const reloaded = saved.fields;

  assert.equal(reloaded[0].type, "select");
  assert.deepEqual(reloaded[0].options, ["Cut", "Build"]);
  assert.equal(isGridField(reloaded[1]), true);
  assert.deepEqual(reloaded[1].rows, ["Cut", "Build"]);
  assert.equal(reloaded[2].type, "signature");
  assert.deepEqual(reloaded[2].meta, { version: 2 });
  assert.deepEqual(reloaded.map(builderTypeOf), ["select", "grid", "signature"]);
});

test("duplicating a grid copies its statements and choices without sharing arrays", () => {
  const copy = duplicateField(gridField);
  assert.deepEqual(copy.rows, gridField.rows);
  assert.deepEqual(copy.options, gridField.options);
  copy.rows.push("Spray");
  assert.equal(gridField.rows.length, 2, "the original is untouched");
});

test("the builder reports real problems before it lets a form be saved", () => {
  assert.deepEqual(fieldIssues([]), []);
  assert.deepEqual(fieldIssues([gridField, legacySelect]), []);

  const untitled = fieldIssues([{ id: "a", label: "  ", type: "text" }]);
  assert.equal(untitled.length, 1);
  assert.match(untitled[0], /needs a title/);

  const oneColumn = fieldIssues([{ ...gridField, options: ["Good"] }]);
  assert.ok(oneColumn.some((issue) => /two choices/.test(issue)));

  // Blank statements still describe a grid, so the builder asks for real ones.
  const noRows = fieldIssues([{ ...gridField, rows: ["", ""] }]);
  assert.ok(noRows.some((issue) => /at least one row/.test(issue)));

  // With no statements left at all it is simply a dropdown again, and valid.
  assert.deepEqual(fieldIssues([{ ...gridField, rows: [] }]), []);

  const emptyDropdown = fieldIssues([{ ...legacySelect, options: [] }]);
  assert.ok(emptyDropdown.some((issue) => /at least one option/.test(issue)));
});

test("required validation needs a choice on every grid row", () => {
  assert.equal(isAnswered(gridField, { Cut: "Good", Build: "Needs work" }), true);
  assert.equal(isAnswered(gridField, { Cut: "Good" }), false, "a half-answered grid is not answered");
  assert.equal(isAnswered(gridField, {}), false);
  assert.equal(isAnswered(gridField, undefined), false);

  assert.equal(isAnswered({ type: "text" }, "  "), false);
  assert.equal(isAnswered({ type: "text" }, "ok"), true);
  assert.equal(isAnswered({ type: "number" }, 0), true, "zero is a real answer");
  assert.equal(isAnswered({ type: "checkbox" }, true), true);
  assert.equal(isAnswered({ type: "checkbox" }, false), false);
  assert.equal(isAnswered(legacySelect, "Cut"), true);
});

test("grid answers read row by row in the responses table", () => {
  assert.equal(
    formatAnswer(gridField, { Cut: "Good", Build: "Needs work" }),
    "Cut: Good · Build: Needs work"
  );
  assert.equal(formatAnswer(gridField, { Cut: "Good" }), "Cut: Good · Build: —");
  assert.equal(formatAnswer(gridField, undefined), "—");
  assert.equal(formatAnswer({ type: "checkbox" }, false), "No");
  assert.equal(formatAnswer({ type: "checkbox" }, true), "Yes");
  assert.equal(formatAnswer({ type: "text" }, "hello"), "hello");
});

test("a new question starts from the type the builder picked", () => {
  const grid = newField(GRID_TYPE);
  assert.equal(grid.type, "select");
  assert.equal(builderTypeOf(grid), GRID_TYPE);
  assert.equal(grid.required, false);
  assert.ok(grid.id);

  const text = newField("text");
  assert.equal(text.type, "text");
  assert.equal(text.rows, undefined, "plain questions carry no grid data");
});