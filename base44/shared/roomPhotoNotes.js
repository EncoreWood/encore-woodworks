// Pure rules for per-photo notes and tasks in Room Info → Onsite Images.
//
// A note or task belongs to exactly one photo (by its stable photo id) and to
// that photo's project and room. These helpers only decide validation, ordering,
// counting and who may remove an entry; the roomOnsiteImages function does the
// reading and writing after it has verified the caller is shop staff.

import { normalizeEmail, normalizeRoom } from "./roomOnsiteAccess.js";

export const MAX_NOTE_LENGTH = 1000;
export const MAX_TASK_LENGTH = 300;
export const MAX_ANNOTATIONS_PER_PHOTO = 200;
// Task details: a short note of its own, and the shape limits of saved markup.
export const MAX_TASK_NOTES = 1000;
export const MAX_OVERLAY_MARKS = 60;
export const MAX_MARK_POINTS = 400;
export const MAX_ASSIGNEE_ID = 80;
// A tag may carry links to real records: Pickup items and Production cards. Only
// the kind and the record id are ever stored — never a title, a person, a file
// link or anything else copied from the record. A tag holds any number of them,
// and every one of them belongs to that single tag.
export const TARGET_KINDS = ["pickup", "production"];
export const MAX_TARGET_ID = 80;
export const MAX_TARGETS_PER_MARK = 12;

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
    // The marked spot this entry belongs to, when it belongs to one. Empty for a
    // whole-photo note or task.
    spot_id: row.spot_id || "",
    // Admin-controlled sharing with the client. Always false on a note saved
    // before this existed, and on every task.
    is_visible_to_client: row.kind === "task" ? false : !!row.is_visible_to_client,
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

const TARGET_ID = /^[A-Za-z0-9_-]{1,80}$/;

/**
 * What is wrong with a mark's card link, or null when it is fine. The link is an
 * additive, typed reference: { kind: "pickup" | "production", id }. Anything else
 * — a pasted title, a URL, an object with extra keys — is refused, so a browser
 * can never smuggle other data onto the photo through a link.
 */
export function markTargetProblem(target) {
  if (target === null || target === undefined) return null;
  if (typeof target !== "object" || Array.isArray(target)) return "That card link is not valid.";
  if (Object.keys(target).some((key) => key !== "kind" && key !== "id")) return "That card link is not valid.";
  if (!TARGET_KINDS.includes(target.kind)) return "That card link is not a supported type.";
  if (typeof target.id !== "string" || !TARGET_ID.test(target.id.trim())) {
    return "That card link is not valid.";
  }
  return null;
}

/** The stored form of a link: kind + id, nothing else. */
export function normalizeTarget(target) {
  if (!target || typeof target !== "object" || Array.isArray(target)) return null;
  if (!TARGET_KINDS.includes(target.kind)) return null;
  const id = typeof target.id === "string" ? target.id.trim() : "";
  if (!TARGET_ID.test(id)) return null;
  return { kind: target.kind, id };
}

/** Stable key for comparing two links. */
export function targetKey(target) {
  const clean = normalizeTarget(target);
  return clean ? `${clean.kind}:${clean.id}` : "";
}

/**
 * Every link stored on one mark, deduped and in order. A tag saved before this
 * carried them all has a single `target`; that link is read first so no existing
 * hotspot loses what it pointed at.
 */
export function markTargets(mark) {
  const list = [];
  const add = (raw) => {
    const target = normalizeTarget(raw);
    if (!target) return;
    if (list.some((kept) => kept.kind === target.kind && kept.id === target.id)) return;
    list.push(target);
  };
  add(mark?.target);
  if (Array.isArray(mark?.targets)) for (const raw of mark.targets) add(raw);
  return list;
}

/** What is wrong with a mark's list of links, or null when it is fine. */
export function markTargetsProblem(raw) {
  if (raw === null || raw === undefined) return null;
  if (!Array.isArray(raw)) return "That card link is not valid.";
  if (raw.length > MAX_TARGETS_PER_MARK) {
    return `Keep this tag under ${MAX_TARGETS_PER_MARK} attached items.`;
  }
  for (const target of raw) {
    const problem = markTargetProblem(target);
    if (problem) return problem;
  }
  return null;
}

/** Every card link on an overlay, with the mark index it sits on. */
export function overlayTargets(overlay = []) {
  const rows = [];
  (Array.isArray(overlay) ? overlay : []).forEach((mark, index) => {
    for (const target of markTargets(mark)) rows.push({ index, kind: target.kind, id: target.id });
  });
  return rows;
}

/**
 * Why a link may not be saved, or null. The record is the one the id resolved to
 * on the server — never anything the browser sent — and it has to be a card of the
 * photo's own project and room. A merged or missing-items production card is not
 * something a hotspot can point at.
 */
export function linkAccessProblem({ kind, record, projectId, roomName } = {}) {
  if (!record) return "That card no longer exists.";
  if ((record.project_id || "") !== (projectId || "")) {
    return "That card belongs to a different job.";
  }
  if (normalizeRoom(record.room_name) !== normalizeRoom(roomName)) {
    return "That card belongs to a different room.";
  }
  if (kind === "production" && (record.is_merged || record.stage === "missing")) {
    return "That production card can't be linked.";
  }
  return null;
}

/**
 * Links that were in the request but are missing from what the record actually
 * stored. Used to prove a save really kept its links instead of reporting a
 * hotspot that would read as gone on the next open.
 */
export function lostTargets(incoming, saved) {
  const kept = new Set(overlayTargets(saved).map((target) => targetKey(target)));
  return overlayTargets(incoming).filter((target) => !kept.has(targetKey(target)));
}

// ---- The marked spot a note or task can belong to ------------------------
// A spot is one of the photo's own saved box marks: a tap (two identical corner
// points) or a drawn area. Its key is derived from that mark's declared geometry,
// so it needs no extra stored field on the photo and cannot drift — the same mark
// always produces the same key. The function checks a supplied key against the
// photo's own marks, so an entry can never attach to another photo's spot or to a
// spot that is no longer on this photo.
export const MAX_SPOT_KEY = 80;

/** The stable key for one saved spot mark, or "" when it is not a spot. */
export function spotKeyForMark(mark) {
  if (!mark || mark.tool !== "box") return "";
  const points = Array.isArray(mark.points) ? mark.points : [];
  if (points.length < 2) return "";
  const first = points[0];
  const last = points[points.length - 1];
  const numbers = [first?.x, first?.y, last?.x, last?.y];
  if (!numbers.every((value) => typeof value === "number" && Number.isFinite(value))) return "";
  const round = (value) => Math.round(value * 10000) / 10000;
  return `b:${round(first.x)},${round(first.y)},${round(last.x)},${round(last.y)}`;
}

/** Every spot key on an overlay, in mark order. */
export function spotKeysOnOverlay(overlay = []) {
  return (Array.isArray(overlay) ? overlay : []).map(spotKeyForMark).filter(Boolean);
}

/**
 * Why a spot reference may not be used, or null. Empty means the entry belongs to
 * the photo as a whole, which is always allowed.
 */
export function spotKeyProblem(raw, overlay = []) {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw !== "string") return "That spot is not valid.";
  const key = raw.trim();
  if (!key || key.length > MAX_SPOT_KEY) return "That spot is not valid.";
  if (!spotKeysOnOverlay(overlay).includes(key)) return "That spot is no longer on the photo.";
  return null;
}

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
    const targetProblem = markTargetProblem(mark.target);
    if (targetProblem) return targetProblem;
    const targetsProblem = markTargetsProblem(mark.targets);
    if (targetsProblem) return targetsProblem;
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

/**
 * The stored form: tool + rounded 0-1 points + an optional card link, nothing
 * else from the request. A link survives every save, so editing a pen stroke can
 * never silently drop the card a hotspot points at.
 */
export function normalizeOverlay(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map((mark) => {
    const stored = {
      tool: mark.tool,
      points: mark.points.map((point) => ({ x: round4(point.x), y: round4(point.y) })),
    };
    // `target` stays the tag's first link so older readers keep working;
    // `targets` is the whole set attached to this one tag.
    const targets = markTargets(mark);
    if (targets.length) {
      stored.target = targets[0];
      stored.targets = targets;
    }
    return stored;
  });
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