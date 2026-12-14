// Per-photo notes and tasks tests (Room Info → Onsite Images).
//
//   node --test tests/roomPhotoNotes.test.js
//
// Pure rules only — no app, no database, no writes. These are the same helpers
// the roomOnsiteImages function runs after it has verified the caller is staff.

import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_NOTE_LENGTH,
  MAX_TASK_LENGTH,
  annotationBelongsToPhoto,
  annotationTextProblem,
  countAnnotations,
  mayRemoveAnnotation,
  publicAnnotation,
  sortAnnotations,
} from "../base44/shared/roomPhotoNotes.js";

test("a note or task needs real text", () => {
  assert.match(annotationTextProblem("note", ""), /Write the note/);
  assert.match(annotationTextProblem("note", "   "), /Write the note/);
  assert.match(annotationTextProblem("task", ""), /title/);
  assert.equal(annotationTextProblem("note", "Caulk line is short"), null);
  assert.equal(annotationTextProblem("task", "Re-hang door"), null);
});

test("an unknown entry type is refused", () => {
  assert.ok(annotationTextProblem("caption", "hello"));
  assert.ok(annotationTextProblem("", "hello"));
});

test("text length is bounded per entry type", () => {
  assert.equal(annotationTextProblem("note", "x".repeat(MAX_NOTE_LENGTH)), null);
  assert.ok(annotationTextProblem("note", "x".repeat(MAX_NOTE_LENGTH + 1)));
  assert.equal(annotationTextProblem("task", "x".repeat(MAX_TASK_LENGTH)), null);
  assert.ok(annotationTextProblem("task", "x".repeat(MAX_TASK_LENGTH + 1)));
});

test("the public shape carries the entry only, never the photo's private data", () => {
  const row = {
    id: "n1",
    photo_id: "photo1",
    project_id: "proj1",
    project_name: "Eves Kitchen Job",
    room_name: "Kitchen",
    kind: "task",
    text: "Order a new door",
    done: true,
    author_name: "Dana",
    author_email: "dana@example.com",
    file_uri: "private/secret/uri.jpg",
    created_date: "2026-12-14T16:00:00Z",
    completed_at: "2026-12-14T17:00:00Z",
    completed_by_name: "Sam",
  };
  const published = publicAnnotation(row);

  assert.deepEqual(Object.keys(published).sort(), [
    "assignee_id",
    "assignee_name",
    "author_email",
    "author_name",
    "completed_at",
    "completed_by_name",
    "created_date",
    "done",
    "id",
    "kind",
    "notes",
    "photo_id",
    "spot_id",
    "text",
  ]);
  assert.equal("file_uri" in published, false);
  assert.equal("project_id" in published, false);
  assert.equal(published.kind, "task");
  assert.equal(published.done, true);
});

test("an entry is normalised to note unless it is a task", () => {
  assert.equal(publicAnnotation({ id: "a", kind: "task" }).kind, "task");
  assert.equal(publicAnnotation({ id: "b", kind: "note" }).kind, "note");
  assert.equal(publicAnnotation({ id: "c" }).kind, "note");
  assert.equal(publicAnnotation({ id: "d", done: 1 }).done, true);
});

test("an entry only belongs to the photo it was saved on", () => {
  assert.equal(annotationBelongsToPhoto({ photo_id: "p1" }, "p1"), true);
  assert.equal(annotationBelongsToPhoto({ photo_id: "p1" }, "p2"), false);
  assert.equal(annotationBelongsToPhoto({ photo_id: "" }, "p1"), false);
  assert.equal(annotationBelongsToPhoto(null, "p1"), false);
  assert.equal(annotationBelongsToPhoto({ photo_id: "p1" }, ""), false);
});

test("entries read oldest first without changing the source list", () => {
  const rows = [
    { id: "c", created_date: "2026-12-14T18:00:00Z" },
    { id: "a", created_date: "2026-12-14T16:00:00Z" },
    { id: "b", created_date: "2026-12-14T17:00:00Z" },
  ];
  assert.deepEqual(sortAnnotations(rows).map((r) => r.id), ["a", "b", "c"]);
  assert.deepEqual(rows.map((r) => r.id), ["c", "a", "b"]);
});

test("counts are kept per photo", () => {
  const counts = countAnnotations([
    { photo_id: "p1", kind: "note" },
    { photo_id: "p1", kind: "task", done: false },
    { photo_id: "p1", kind: "task", done: true },
    { photo_id: "p2", kind: "note" },
    { photo_id: "", kind: "note" },
  ]);

  assert.deepEqual(counts.get("p1"), { notes: 1, tasks: 2, openTasks: 1 });
  assert.deepEqual(counts.get("p2"), { notes: 1, tasks: 0, openTasks: 0 });
  assert.equal(counts.size, 2);
});

test("the author or an admin may remove an entry", () => {
  const entry = { author_email: "Dana@Example.com" };

  assert.equal(mayRemoveAnnotation(entry, { email: "dana@example.com", isAdmin: false }), true);
  assert.equal(mayRemoveAnnotation(entry, { email: "sam@example.com", isAdmin: false }), false);
  assert.equal(mayRemoveAnnotation(entry, { email: "sam@example.com", isAdmin: true }), true);
  assert.equal(mayRemoveAnnotation(entry, {}), false);
  assert.equal(mayRemoveAnnotation(null, { isAdmin: true }), false);
});