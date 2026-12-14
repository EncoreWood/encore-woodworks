// Pure rules for per-photo notes and tasks in Room Info → Onsite Images.
//
// A note or task belongs to exactly one photo (by its stable photo id) and to
// that photo's project and room. These helpers only decide validation, ordering,
// counting and who may remove an entry; the roomOnsiteImages function does the
// reading and writing after it has verified the caller is shop staff.

import { normalizeEmail } from "./roomOnsiteAccess.js";

export const MAX_NOTE_LENGTH = 1000;
export const MAX_TASK_LENGTH = 300;
export const MAX_ANNOTATIONS_PER_PHOTO = 200;
// Task details: a short note of its own, and the shape limits of saved markup.
export const MAX_TASK_NOTES = 1000;
export const MAX_OVERLAY_MARKS = 60;
export const MAX_MARK_POINTS = 400;
export const MAX_ASSIGNEE_ID = 80;

const clean = (value) => (typeof value === "string" ? value.trim() : "");

/** What is wrong with the text being saved, or null when it is fine. */
export function annotationTextProblem(kind, raw) {
  if (kind !== "note" && kind !== "task") return "Unknown entry type.";
  const value = clean(raw);
  if (!value) return kind === "note" ? "Write the note first." : "Give the task a title first.";
  const max = kind === "note" ? MAX_NOTE_LENGTH : MAX_TASK_LENGTH;
  if (value.length > max) return `Keep this under ${max} characters.`;
  return null;
}

/**
 * The only shape a browser ever receives. Deliberately excludes the private file
 * reference and anything else stored on the photo: a note carries its own text,
 * who wrote it and when.
 */
export function publicAnnotation(row) {
  if (!row) return null;
  return {
    id: row.id,
    photo_id: row.photo_id || "",
    kind: row.kind === "task" ? "task" : "note",
    text: row.text || "",
    done: !!row.done,
    author_name: row.author_name || "",
    author_email: row.author_email || "",
    created_date: row.created_date || null,
    completed_at: row.completed_at || null,
    completed_by_name: row.completed_by_name || "",
    // Task-only extras. Always present so the screen never has to guess; empty on
    // notes and on every task saved before these fields existed.
    notes: row.kind === "task" ? row.notes || "" : "",
    assignee_id: row.kind === "task" ? row.assignee_id || "" : "",
    assignee_name: row.kind === "task" ? row.assignee_name || "" : "",
  };
}

/** A mutation may only touch an entry that belongs to the photo being edited. */
export function annotationBelongsToPhoto(annotation, photoId) {
  return !!annotation && !!photoId && annotation.photo_id === photoId;
}

/** Oldest first, so a photo's history reads in the order it happened. */
export function sortAnnotations(rows = []) {
  return [...rows].sort((a, b) =>
    String(a?.created_date || "").localeCompare(String(b?.created_date || ""))
  );
}

/** Per-photo totals for the image cards: notes, tasks, and tasks still open. */
export function countAnnotations(rows = []) {
  const counts = new Map();
  for (const row of rows) {
    const id = row?.photo_id;
    if (!id) continue;
    const entry = counts.get(id) || { notes: 0, tasks: 0, openTasks: 0 };
    if (row.kind === "task") {
      entry.tasks += 1;
      if (!row.done) entry.openTasks += 1;
    } else {
      entry.notes += 1;
    }
    counts.set(id, entry);
  }
  return counts;
}

/** The author or an admin may remove an entry; every other staff member may read it. */
export function mayRemoveAnnotation(annotation, { email, isAdmin } = {}) {
  if (!annotation) return false;
  if (isAdmin) return true;
  return !!email && normalizeEmail(annotation.author_email) === normalizeEmail(email);
}

// ---- Saved markup (photo overlays) ---------------------------------------

const round4 = (value) => Math.round(value * 10000) / 10000;

/**
 * What is wrong with the markup being saved, or null when it is fine. Every mark
 * is checked for tool, point count and 0-1 coordinates, so nothing but normalized
 * primitives can ever reach the stored photo record.
 */
export function overlayProblem(raw) {
  if (raw === null || raw === undefined) return null;
  if (!Array.isArray(raw)) return "Photo markup must be a list of marks.";
  if (raw.length > MAX_OVERLAY_MARKS) return `Keep the markup under ${MAX_OVERLAY_MARKS} marks.`;

  for (const mark of raw) {
    if (!mark || typeof mark !== "object" || Array.isArray(mark)) return "That markup is not valid.";
    if (!["pen", "arrow", "box"].includes(mark.tool)) return "That markup tool is not supported.";
    const points = mark.points;
    if (!Array.isArray(points) || points.length < 2) return "That mark has too few points.";
    if (points.length > MAX_MARK_POINTS) return "That mark has too many points.";
    for (const point of points) {
      if (!point || typeof point !== "object") return "That mark has an invalid point.";
      if (typeof point.x !== "number" || typeof point.y !== "number") return "That mark has an invalid point.";
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return "That mark has an invalid point.";
      if (point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) {
        return "That mark falls outside the photo.";
      }
    }
  }
  return null;
}

/** The stored form: tool + rounded 0-1 points, nothing else from the request. */
export function normalizeOverlay(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map((mark) => ({
    tool: mark.tool,
    points: mark.points.map((point) => ({ x: round4(point.x), y: round4(point.y) })),
  }));
}

/** A task's own notes, or a problem to show. Empty clears them. */
export function taskNotesProblem(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== "string") return "Those notes are not valid.";
  if (raw.trim().length > MAX_TASK_NOTES) return `Keep the task notes under ${MAX_TASK_NOTES} characters.`;
  return null;
}

// ---- The staff directory tasks can be assigned from ----------------------

/**
 * The active internal staff list, as the browser may see it: id and display name
 * only. Never emails, rates or any other roster field.
 */
export function staffDirectory(employees = []) {
  return (employees || [])
    .filter((employee) => employee && !employee.archived && employee.id && employee.full_name)
    .map((employee) => ({ id: employee.id, name: String(employee.full_name).trim() }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The active staff member a task may be assigned to, or null. */
export function assignableStaff(employees = [], assigneeId) {
  const id = typeof assigneeId === "string" ? assigneeId.trim() : "";
  if (!id) return null;
  return staffDirectory(employees).find((person) => person.id === id) || null;
}