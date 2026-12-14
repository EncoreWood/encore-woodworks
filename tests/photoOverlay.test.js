// Photo markup, task details and the assignable staff list.
//
//   node --test tests/photoOverlay.test.js
//
// The same pure validators the roomOnsiteImages function runs before it writes
// anything, so shape, range and identity rules are checked without a database and
// without touching a single live photo or task.

import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_OVERLAY_MARKS,
  MAX_TASK_NOTES,
  assignableStaff,
  normalizeOverlay,
  overlayProblem,
  publicAnnotation,
  staffDirectory,
  taskNotesProblem,
} from "../base44/shared/roomPhotoNotes.js";

const pen = (points = [{ x: 0.1, y: 0.2 }, { x: 0.3, y: 0.4 }]) => ({ tool: "pen", points });

// ---- Markup ---------------------------------------------------------------

test("a normal pen, arrow or box is accepted", () => {
  assert.equal(overlayProblem([pen(), { tool: "arrow", points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }]), null);
  assert.equal(
    overlayProblem([{ tool: "box", points: [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.9 }] }]),
    null
  );
  assert.equal(overlayProblem([]), null);
  assert.equal(overlayProblem(null), null);
});

test("only normalized primitives are accepted", () => {
  assert.ok(overlayProblem("not a list"));
  assert.ok(overlayProblem([{ tool: "text", points: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }] }]));
  assert.ok(overlayProblem([pen([{ x: 0.1, y: 0.1 }])]));
  assert.ok(overlayProblem([pen([{ x: -0.1, y: 0.2 }, { x: 0.3, y: 0.4 }])]));
  assert.ok(overlayProblem([pen([{ x: 0.1, y: 1.2 }, { x: 0.3, y: 0.4 }])]));
  assert.ok(overlayProblem([pen([{ x: "0.1", y: 0.2 }, { x: 0.3, y: 0.4 }])]));
  assert.ok(overlayProblem([pen([{ x: Number.NaN, y: 0.2 }, { x: 0.3, y: 0.4 }])]));
  assert.ok(overlayProblem([null]));
});

test("a photo cannot carry an unbounded number of marks or points", () => {
  const tooManyMarks = Array.from({ length: MAX_OVERLAY_MARKS + 1 }, () => pen());
  assert.ok(overlayProblem(tooManyMarks));

  const tooManyPoints = pen(Array.from({ length: 401 }, (_, i) => ({ x: i / 1000, y: 0.5 })));
  assert.ok(overlayProblem([tooManyPoints]));
});

test("saving keeps only the tool and rounded points", () => {
  const stored = normalizeOverlay([
    { tool: "pen", points: [{ x: 0.123456, y: 0.987654 }], color: "#f43f5e", width: 40 },
  ]);
  assert.deepEqual(stored, [{ tool: "pen", points: [{ x: 0.1235, y: 0.9877 }] }]);
  assert.deepEqual(normalizeOverlay(undefined), []);
});

// ---- Task details ---------------------------------------------------------

test("task notes have a limit and clearing them is allowed", () => {
  assert.equal(taskNotesProblem(""), null);
  assert.equal(taskNotesProblem(null), null);
  assert.equal(taskNotesProblem("Call the supplier"), null);
  assert.ok(taskNotesProblem("x".repeat(MAX_TASK_NOTES + 1)));
  assert.ok(taskNotesProblem(42));
});

test("old tasks read back with empty notes and no assignee", () => {
  const legacy = {
    id: "task_1",
    photo_id: "photo_1",
    kind: "task",
    text: "Check the reveal",
    author_name: "Sean",
  };
  const shown = publicAnnotation(legacy);
  assert.equal(shown.notes, "");
  assert.equal(shown.assignee_id, "");
  assert.equal(shown.assignee_name, "");
  // The existing read shape is unchanged.
  assert.equal(shown.text, "Check the reveal");
  assert.equal(shown.author_name, "Sean");
});

test("a note never carries task-only fields", () => {
  const shown = publicAnnotation({
    id: "note_1",
    photo_id: "photo_1",
    kind: "note",
    text: "Paint touch-up",
    notes: "should be ignored",
    assignee_id: "emp_1",
  });
  assert.equal(shown.notes, "");
  assert.equal(shown.assignee_id, "");
  assert.equal(shown.assignee_name, "");
});

// ---- The assignable staff list -------------------------------------------

const roster = [
  { id: "emp_2", full_name: "Sean", user_email: "sean@encore.test", archived: false },
  { id: "emp_1", full_name: "Ben Hunt", email: "ben@encore.test", archived: false },
  { id: "emp_3", full_name: "Old Timer", user_email: "old@encore.test", archived: true },
  { id: "emp_4", full_name: "", archived: false },
];

test("the directory is active staff only, name-sorted, with no emails", () => {
  const directory = staffDirectory(roster);
  assert.deepEqual(directory, [
    { id: "emp_1", name: "Ben Hunt" },
    { id: "emp_2", name: "Sean" },
  ]);
  assert.equal(JSON.stringify(directory).includes("@"), false);
});

test("only an active staff id can be assigned", () => {
  assert.deepEqual(assignableStaff(roster, "emp_1"), { id: "emp_1", name: "Ben Hunt" });
  assert.equal(assignableStaff(roster, "emp_3"), null); // archived
  assert.equal(assignableStaff(roster, "emp_unknown"), null);
  assert.equal(assignableStaff(roster, ""), null);
  assert.equal(assignableStaff(roster, null), null);
});