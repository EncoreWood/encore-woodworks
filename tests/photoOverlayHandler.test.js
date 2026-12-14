// Mocked request handler for photo markup and photo task details.
//
//   node --import ./tests/helpers/register.mjs --test tests/photoOverlayHandler.test.js
//
// The real roomOnsiteImages function runs unchanged against an in-memory client:
// saving and reopening markup, refusing a stale revision, and creating, editing
// and clearing a task's assignee and notes.

import test from "node:test";
import assert from "node:assert/strict";
import handler from "../base44/functions/roomOnsiteImages/entry.ts";
import { runHandler } from "./helpers/mockClient.mjs";

const project = { id: "proj_1", project_name: "Maple Kitchen", rooms: [{ room_name: "Kitchen" }] };

const photo = {
  id: "photo_1",
  project_id: "proj_1",
  project_name: "Maple Kitchen",
  room_name: "Kitchen",
  file_uri: "mp/private/testappid/abc12345/Kitchen.jpg",
  overlay: [],
  overlay_rev: 0,
  uploaded_by_email: "sean@encore.test",
};

const task = {
  id: "task_1",
  photo_id: "photo_1",
  project_id: "proj_1",
  project_name: "Maple Kitchen",
  room_name: "Kitchen",
  kind: "task",
  text: "Rehang this door",
  done: false,
  author_name: "Sean",
  author_email: "sean@encore.test",
  notes: "",
  assignee_id: "",
  assignee_name: "",
  created_date: "2026-12-14T09:00:00Z",
};

const note = { ...task, id: "note_1", kind: "note", text: "Homeowner asked about this" };

const roster = [
  { id: "emp_1", full_name: "Sean", user_email: "sean@encore.test", archived: false, allowed_pages: ["ShopProduction"] },
  { id: "emp_2", full_name: "Ben Hunt", user_email: "ben@encore.test", archived: false, allowed_pages: ["ShopProduction"] },
  { id: "emp_3", full_name: "Old Timer", user_email: "old@encore.test", archived: true, allowed_pages: ["ShopProduction"] },
  { id: "emp_4", full_name: "Calendar Only", user_email: "cal@encore.test", archived: false, allowed_pages: ["Calendar"] },
];

const staff = { email: "sean@encore.test", role: "user", full_name: "Sean" };

const base = {
  employees: roster,
  projects: [project],
  photos: [photo],
  annotations: [task, note],
};

const pen = { tool: "pen", points: [{ x: 0.1, y: 0.2 }, { x: 0.3, y: 0.4 }] };

// ---- Markup ---------------------------------------------------------------

test("a non-staff caller cannot save markup", async () => {
  const result = await runHandler(
    handler,
    { ...base, user: { email: "cal@encore.test", role: "user" } },
    { action: "save_photo_overlay", photo_id: "photo_1", rev: 0, overlay: [pen] }
  );
  assert.equal(result.status, 403);
  assert.equal(result.writes.length, 0);
});

test("staff save markup and it reopens with the next revision", async () => {
  const saved = await runHandler(
    handler,
    { ...base, user: staff },
    { action: "save_photo_overlay", photo_id: "photo_1", rev: 0, overlay: [pen] }
  );
  assert.equal(saved.status, 200);
  assert.equal(saved.body.rev, 1);
  assert.equal(saved.writes.length, 1);
  assert.deepEqual(saved.writes[0].patch.overlay, [pen]);
  assert.equal(saved.writes[0].patch.overlay_rev, 1);
  // The private file reference is never part of the write.
  assert.equal("file_uri" in saved.writes[0].patch, false);

  // Reopen exactly what the save wrote, as a second request would.
  const reopened = await runHandler(
    handler,
    { ...base, user: staff, photos: saved.data.RoomOnsiteImage },
    { action: "photo_overlay", photo_id: "photo_1" }
  );
  assert.equal(reopened.status, 200);
  assert.deepEqual(reopened.body.overlay, [pen]);
  assert.equal(reopened.body.rev, 1);
});

test("a stale revision is refused instead of overwriting newer markup", async () => {
  const result = await runHandler(
    handler,
    { ...base, user: staff, photos: [{ ...photo, overlay: [pen], overlay_rev: 1 }] },
    { action: "save_photo_overlay", photo_id: "photo_1", rev: 0, overlay: [] }
  );
  assert.equal(result.status, 409);
  assert.match(result.body.error, /reopen/i);
  assert.equal(result.body.rev, 1);
  assert.equal(result.writes.length, 0);
});

test("a missing revision is refused", async () => {
  const result = await runHandler(
    handler,
    { ...base, user: staff },
    { action: "save_photo_overlay", photo_id: "photo_1", overlay: [pen] }
  );
  assert.equal(result.status, 409);
  assert.equal(result.writes.length, 0);
});

test("malformed markup is refused before anything is written", async () => {
  const outside = { tool: "pen", points: [{ x: 1.4, y: 0.2 }, { x: 0.3, y: 0.4 }] };
  const badTool = { tool: "text", points: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }] };
  const tooMany = Array.from({ length: 61 }, () => pen);

  for (const overlay of [[outside], [badTool], tooMany]) {
    const result = await runHandler(
      handler,
      { ...base, user: staff },
      { action: "save_photo_overlay", photo_id: "photo_1", rev: 0, overlay }
    );
    assert.equal(result.status, 400);
    assert.equal(result.writes.length, 0);
  }
});

test("markup on a photo whose project is gone is not found", async () => {
  const result = await runHandler(
    handler,
    { ...base, user: staff, projects: [] },
    { action: "save_photo_overlay", photo_id: "photo_1", rev: 0, overlay: [pen] }
  );
  assert.equal(result.status, 404);
  assert.equal(result.writes.length, 0);
});

// ---- Task details ---------------------------------------------------------

test("a task is created with notes and an assignee copied from the roster", async () => {
  const result = await runHandler(
    handler,
    { ...base, user: staff },
    {
      action: "add_photo_task",
      photo_id: "photo_1",
      text: "Touch up the paint",
      notes: "Right side, above the handle",
      assignee_id: "emp_2",
    }
  );
  assert.equal(result.status, 200);
  assert.equal(result.writes.length, 1);
  const created = result.writes[0].patch;
  assert.equal(created.notes, "Right side, above the handle");
  assert.equal(created.assignee_id, "emp_2");
  assert.equal(created.assignee_name, "Ben Hunt");
  // Project and room come from the photo, never from the caller.
  assert.equal(created.project_id, "proj_1");
  assert.equal(created.room_name, "Kitchen");
});

test("a task cannot be assigned to someone who is not active staff", async () => {
  // Assignable is the active roster (any page): an archived person and an
  // unknown id are both refused.
  for (const assignee of ["emp_3", "emp_404"]) {
    const result = await runHandler(
      handler,
      { ...base, user: staff },
      { action: "add_photo_task", photo_id: "photo_1", text: "Touch up", assignee_id: assignee }
    );
    assert.equal(result.status, 400, assignee);
    assert.equal(result.writes.length, 0);
  }
});

test("a task's notes can be edited without touching its title or author", async () => {
  const result = await runHandler(
    handler,
    { ...base, user: staff },
    { action: "update_photo_task", photo_id: "photo_1", annotation_id: "task_1", notes: "Bring the long screws" }
  );
  assert.equal(result.status, 200);
  assert.deepEqual(result.writes[0].patch, { notes: "Bring the long screws" });
  assert.equal(result.data.RoomPhotoNoteTask[0].text, "Rehang this door");
  assert.equal(result.data.RoomPhotoNoteTask[0].author_email, "sean@encore.test");
});

test("a task's assignee can be set, changed and cleared", async () => {
  const assigned = await runHandler(
    handler,
    { ...base, user: staff },
    { action: "update_photo_task", photo_id: "photo_1", annotation_id: "task_1", assignee_id: "emp_2" }
  );
  assert.equal(assigned.status, 200);
  assert.deepEqual(assigned.writes[0].patch, { assignee_id: "emp_2", assignee_name: "Ben Hunt" });

  const cleared = await runHandler(
    handler,
    { ...base, user: staff },
    { action: "update_photo_task", photo_id: "photo_1", annotation_id: "task_1", assignee_id: "" }
  );
  assert.equal(cleared.status, 200);
  assert.deepEqual(cleared.writes[0].patch, { assignee_id: "", assignee_name: "" });
});

test("an unknown assignee is refused on edit, and an empty update is refused", async () => {
  const unknown = await runHandler(
    handler,
    { ...base, user: staff },
    { action: "update_photo_task", photo_id: "photo_1", annotation_id: "task_1", assignee_id: "emp_404" }
  );
  assert.equal(unknown.status, 400);
  assert.equal(unknown.writes.length, 0);

  const empty = await runHandler(
    handler,
    { ...base, user: staff },
    { action: "update_photo_task", photo_id: "photo_1", annotation_id: "task_1" }
  );
  assert.equal(empty.status, 400);
  assert.equal(empty.writes.length, 0);
});

test("notes and assignees can only be changed on a task of the same photo", async () => {
  const onNote = await runHandler(
    handler,
    { ...base, user: staff },
    { action: "update_photo_task", photo_id: "photo_1", annotation_id: "note_1", notes: "x" }
  );
  assert.equal(onNote.status, 404);

  const otherPhoto = await runHandler(
    handler,
    { ...base, user: staff },
    { action: "update_photo_task", photo_id: "photo_2", annotation_id: "task_1", notes: "x" }
  );
  assert.equal(otherPhoto.status, 404);
  assert.equal(onNote.writes.length + otherPhoto.writes.length, 0);
});

test("over-long task notes are refused", async () => {
  const result = await runHandler(
    handler,
    { ...base, user: staff },
    { action: "update_photo_task", photo_id: "photo_1", annotation_id: "task_1", notes: "x".repeat(1001) }
  );
  assert.equal(result.status, 400);
  assert.equal(result.writes.length, 0);
});

test("a task saved before these fields existed reads back with them empty", async () => {
  const legacy = {
    id: "task_old",
    photo_id: "photo_1",
    project_id: "proj_1",
    room_name: "Kitchen",
    kind: "task",
    text: "Old task",
    created_date: "2026-01-01T09:00:00Z",
  };
  const result = await runHandler(
    handler,
    { ...base, user: staff, annotations: [legacy] },
    { action: "photo_notes", photo_id: "photo_1" }
  );
  assert.equal(result.status, 200);
  const entry = result.body.annotations[0];
  assert.equal(entry.notes, "");
  assert.equal(entry.assignee_id, "");
  assert.equal(entry.assignee_name, "");
  // The directory the picker uses carries id and name only, never emails, and
  // lists the three active staff (the archived row is left out).
  assert.deepEqual(result.body.staff.map((person) => Object.keys(person).sort()), [
    ["id", "name"],
    ["id", "name"],
    ["id", "name"],
  ]);
  assert.deepEqual(
    result.body.staff.map((person) => person.name).sort(),
    ["Ben Hunt", "Calendar Only", "Sean"]
  );
});