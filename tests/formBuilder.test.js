// Tests for the Google-Forms-style helpers behind the app's configurable Forms.
//
//   node --import ./tests/helpers/register.mjs --test tests/formBuilder.test.js
//
// Everything here is a pure function: no network, no records, no live forms.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GRID_PREFIX,
  GRID_TYPE,
  applyType,
  builderTypeOf,
  duplicateField,
  encodeGrid,
  fieldIssues,
  formatAnswer,
  gridColumns,
  gridRows,
  isAnswered,
  isGridField,
  newField,
  readGrid,
  typeOptionsFor,
  writeGrid,
} from "../src/components/forms/formDraft.js";

// The keys the Form entity declares for a field. Anything else would be dropped
// by the platform on save (create / update entity record docs).
const DECLARED_KEYS = ["id", "label", "options", "required", "type"];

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

const gridField = writeGrid(
  { id: "f-grid", label: "Rate the areas", type: "select", required: true },
  { rows: ["Cut", "Build"], columns: ["Good", "Needs work"] }
);

test("a grid round-trips through the builder without changing its stored shape", () => {
  const field = applyType({ id: "f1", label: "Rate", type: "text", required: false }, GRID_TYPE);

  assert.equal(field.type, "select", "the stored type stays inside the existing schema enum");
  assert.equal(builderTypeOf(field), GRID_TYPE, "the builder reads it back as a grid");
  assert.equal(isGridField(field), true);
  assert.equal(gridRows(field).length, 2, "two blank statements to start from");
  assert.equal(gridColumns(field).length, 2, "two blank choices to start from");

  // Same field after a save + reload: still a grid, still the same content.
  const reloaded = JSON.parse(JSON.stringify(field));
  assert.equal(builderTypeOf(reloaded), GRID_TYPE);
  assert.deepEqual(readGrid(reloaded), readGrid(field));
});

test("the grid lives inside the declared options array, not an extra key", () => {
  assert.equal(Array.isArray(gridField.options), true);
  assert.equal(gridField.options.length, 1, "one declared option entry carries the grid");
  assert.equal(gridField.options[0].startsWith(GRID_PREFIX), true);
  assert.deepEqual(readGrid(gridField), { rows: ["Cut", "Build"], columns: ["Good", "Needs work"] });
  assert.equal(gridField.rows, undefined, "no undeclared rows key is ever written");

  // Exact round trip through the stored string, including awkward characters.
  const awkward = { rows: ['Cut "A"', "Build, 2"], columns: ["Yes / No", ""] };
  const encoded = writeGrid({ id: "f2", label: "Awkward", type: "select", required: false }, awkward);
  assert.deepEqual(readGrid(JSON.parse(JSON.stringify(encoded))), awkward);
  assert.deepEqual(readGrid({ type: "select", options: [encodeGrid(["a"], ["b"])] }), {
    rows: ["a"],
    columns: ["b"],
  });

  // A plain dropdown is never mistaken for a grid.
  assert.equal(readGrid(legacySelect), null);
  assert.equal(readGrid({ type: "select", options: ["grid::not json"] }), null);
  assert.equal(readGrid({ type: "text", options: [encodeGrid(["a"], ["b"])] }), null);
});

test("a saved field only ever uses the keys the entity declares", () => {
  const candidates = [
    ...["text", "textarea", "number", "email", "date", "select", "checkbox", GRID_TYPE].map((type) =>
      newField(type)
    ),
    applyType(legacySelect, GRID_TYPE),
    applyType(gridField, "select"),
    applyType(gridField, "textarea"),
    duplicateField(gridField),
    writeGrid(gridField, { rows: ["Spray"], columns: ["Good", "Bad"] }),
  ];
  candidates.forEach((field) => {
    Object.keys(field).forEach((key) =>
      assert.ok(DECLARED_KEYS.includes(key), `${key} is not declared by the Form schema`)
    );
  });
});

test("switching a legacy dropdown to a grid keeps its options, and back keeps them too", () => {
  const asGrid = applyType(legacySelect, GRID_TYPE);
  assert.deepEqual(gridColumns(asGrid), ["Cut", "Build"], "existing options become the grid columns");
  assert.equal(builderTypeOf(asGrid), GRID_TYPE);

  const backToDropdown = applyType(asGrid, "select");
  assert.deepEqual(backToDropdown.options, ["Cut", "Build"]);
  assert.equal(isGridField(backToDropdown), false, "a dropdown is not a grid");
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
  assert.deepEqual(gridRows(reloaded[1]), ["Cut", "Build"]);
  assert.equal(reloaded[2].type, "signature");
  assert.deepEqual(reloaded[2].meta, { version: 2 });
  assert.deepEqual(reloaded.map(builderTypeOf), ["select", "grid", "signature"]);
});

test("duplicating a grid copies its statements and choices without sharing arrays", () => {
  const copy = duplicateField(gridField);
  assert.deepEqual(readGrid(copy), readGrid(gridField));
  copy.options.push("extra");
  assert.equal(gridField.options.length, 1, "the original is untouched");
});

test("the builder reports real problems before it lets a form be saved", () => {
  assert.deepEqual(fieldIssues([]), []);
  assert.deepEqual(fieldIssues([gridField, legacySelect]), []);

  const untitled = fieldIssues([{ id: "a", label: "  ", type: "text" }]);
  assert.equal(untitled.length, 1);
  assert.match(untitled[0], /needs a title/);

  const oneColumn = fieldIssues([writeGrid(gridField, { rows: ["Cut", "Build"], columns: ["Good"] })]);
  assert.ok(oneColumn.some((issue) => /two choices/.test(issue)));

  // Blank statements still describe a grid, so the builder asks for real ones.
  const noRows = fieldIssues([writeGrid(gridField, { rows: ["", ""], columns: ["Good", "Bad"] })]);
  assert.ok(noRows.some((issue) => /at least one row/.test(issue)));

  const emptyGrid = fieldIssues([writeGrid(gridField, { rows: [], columns: ["Good", "Bad"] })]);
  assert.ok(emptyGrid.some((issue) => /at least one row/.test(issue)));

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
  assert.equal(text.options, undefined, "plain questions carry no grid data");
  assert.equal(text.rows, undefined);
});