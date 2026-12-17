// Server-side capability for editing Pickup / Missing items.
//
// The owner approved signed-in SHOP STAFF editing an item's own details and its
// status — nothing more. "Signed in" and role=user are not enough on their own:
// portal clients, vendors and people whose staff record is archived share that
// role. The authoritative internal identity is the app's own Employee roster (the
// same list that already gates jobsite photos), with client-portal accounts
// refused even when a roster row carries their email.
//
// Everything here is pure so every branch can be exercised without a database.
// The editPickupMissingItem function loads the records, then applies these rules.

import { normalizeEmail, roomBelongsToProject } from "./roomOnsiteAccess.js";

export const PORTAL_REASON = "Client portal accounts cannot edit pickup or missing items.";
export const STAFF_REASON = "Shop staff access is required to edit pickup or missing items.";
export const ARCHIVED_REASON = "This employee record is archived.";
export const PAGE_REASON = "Access to a shop page that shows pickup or missing items is required.";

// The pages that host the pickup / missing edit surfaces (Shop Production → Missing,
// the Pickup List, and a room's Pickup / Missing list from the projects board).
// This is the app's own existing entitlement: an employee's allowed_pages, the same
// list that decides which screens they can open and that already gates jobsite
// photos. Being on the roster alone is not enough.
export const EDIT_PAGES = ["ShopProduction", "PickupList", "Kanban"];

const clean = (value) => (typeof value === "string" ? value.trim() : "");
const isPlainObject = (value) => !!value && typeof value === "object" && !Array.isArray(value);

/**
 * May this signed-in person edit pickup / missing items at all?
 *   - admins already manage every record in the app, unchanged
 *   - everyone else must have an Employee roster row (the internal staff list)
 *     that is not archived, and must not be a client-portal account
 * Nothing is taken from the browser: the identity is the session's own email.
 */
export function staffEditDecision({ user, employees = [], portalEmails = [] } = {}) {
  const email = normalizeEmail(user?.email);
  if (!user || !email) {
    return { allowed: false, status: 401, isAdmin: false, reason: "Sign in to edit pickup or missing items." };
  }
  if (user.role === "admin") {
    return { allowed: true, status: 200, isAdmin: true, name: clean(user.full_name) || email, reason: "" };
  }
  if (user.role === "client") {
    return { allowed: false, status: 403, isAdmin: false, reason: PORTAL_REASON };
  }
  if ((portalEmails || []).some((value) => normalizeEmail(value) === email)) {
    return { allowed: false, status: 403, isAdmin: false, reason: PORTAL_REASON };
  }
  const card = (employees || []).find(
    (employee) =>
      normalizeEmail(employee?.user_email) === email || normalizeEmail(employee?.email) === email
  );
  if (!card) {
    return { allowed: false, status: 403, isAdmin: false, reason: STAFF_REASON };
  }
  if (card.archived) {
    return { allowed: false, status: 403, isAdmin: false, reason: ARCHIVED_REASON };
  }
  const pages = Array.isArray(card.allowed_pages) ? card.allowed_pages : [];
  if (!pages.some((page) => EDIT_PAGES.includes(page))) {
    return { allowed: false, status: 403, isAdmin: false, reason: PAGE_REASON };
  }
  return {
    allowed: true,
    status: 200,
    isAdmin: false,
    employeeId: card.id,
    name: clean(card.full_name) || email,
    reason: "",
  };
}

// ---- What may be written --------------------------------------------------

export const MISSING_DETAIL_FIELDS = [
  "item_description",
  "description",
  "material",
  "finish",
  "quantity",
  "width",
  "length",
  "size_breakdown",
];

export const PICKUP_DETAIL_FIELDS = ["title", "notes", "priority", "wood_type", "finish"];

export const PRIORITIES = ["low", "medium", "high"];

const TEXT_LIMITS = {
  item_description: 200,
  description: 2000,
  material: 120,
  finish: 120,
  wood_type: 80,
  width: 40,
  length: 40,
  title: 200,
  notes: 2000,
};

const MAX_SIZE_ROWS = 40;

// Distinct non-empty dimension values joined the way these records already store
// them, so the item's own size lines and its summary always agree.
function joinDims(rows, key) {
  const values = [...new Set(rows.map((row) => clean(row[key])).filter(Boolean))];
  return values.length ? values.join(" & ") : null;
}

function sizeRows(raw) {
  if (raw === null) return { rows: [], quantity: 0, width: null, length: null };
  if (!Array.isArray(raw)) return { error: "Sizes must be a list." };
  if (raw.length === 0) return { error: "Keep at least one size." };
  if (raw.length > MAX_SIZE_ROWS) return { error: "That is more sizes than one item can hold." };

  const rows = [];
  for (const row of raw) {
    if (!isPlainObject(row)) return { error: "A size row is not valid." };
    const qty = Number(row.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 10000) {
      return { error: "Each size needs a whole quantity of 1 or more." };
    }
    const width = clean(row.width);
    const length = clean(row.length);
    if (width.length > 40 || length.length > 40) return { error: "A size value is too long." };
    if (!width && !length) return { error: "Each size needs a width or a length." };
    rows.push({ qty, width: width || null, length: length || null });
  }

  return {
    rows,
    // The stored total is always the sum of the sizes, so counts stay consistent.
    quantity: rows.reduce((sum, row) => sum + row.qty, 0),
    width: joinDims(rows, "width"),
    length: joinDims(rows, "length"),
  };
}

/**
 * The only fields an edit may write, for the item kind it belongs to. Anything
 * else is refused rather than ignored, so a caller can never smuggle a card link,
 * an identifier, audit metadata, archive state or a stage through an edit.
 */
export function detailPatch(source, raw) {
  if (source !== "missing" && source !== "pickup") return { error: "Unknown item type." };
  if (!isPlainObject(raw)) return { error: "Nothing to save." };
  const keys = Object.keys(raw);
  if (keys.length === 0) return { error: "Nothing to save." };

  const allowed = source === "missing" ? MISSING_DETAIL_FIELDS : PICKUP_DETAIL_FIELDS;
  const unexpected = keys.find((key) => !allowed.includes(key));
  if (unexpected) return { error: "That field can't be edited here." };

  // When a real size breakdown is being saved, its rows are the only source of the
  // total and the summary dimensions — a quantity sent alongside can never
  // disagree with the sizes. A null breakdown means "this record has none", so the
  // separately entered quantity, width and length still apply.
  const rowsResult = keys.includes("size_breakdown") ? sizeRows(raw.size_breakdown) : null;
  if (rowsResult?.error) return { error: rowsResult.error };
  const rowsAuthoritative = !!rowsResult && Array.isArray(raw.size_breakdown) && raw.size_breakdown.length > 0;

  const patch = {};
  for (const key of keys) {
    if (rowsAuthoritative && (key === "quantity" || key === "width" || key === "length")) continue;
    if (source === "pickup" && key === "priority") {
      const value = clean(raw.priority);
      if (!PRIORITIES.includes(value)) return { error: "Choose low, medium or high priority." };
      patch.priority = value;
      continue;
    }
    if (source === "missing" && key === "quantity") {
      if (raw.quantity === null || raw.quantity === "") {
        patch.quantity = null;
        continue;
      }
      const value = Number(raw.quantity);
      if (!Number.isInteger(value) || value < 0 || value > 100000) {
        return { error: "Quantity must be a whole number of pieces." };
      }
      patch.quantity = value;
      continue;
    }
    if (source === "missing" && key === "size_breakdown") {
      patch.size_breakdown = rowsResult.rows;
      patch.quantity = rowsResult.quantity;
      patch.width = rowsResult.width;
      patch.length = rowsResult.length;
      continue;
    }

    const value = clean(raw[key]);
    const max = TEXT_LIMITS[key] || 200;
    if (value.length > max) return { error: `Keep this under ${max} characters.` };
    if (key === "item_description" || key === "title") {
      if (!value) {
        return { error: source === "missing" ? "Enter what is missing." : "Enter a title for this item." };
      }
      patch[key] = value;
      continue;
    }
    patch[key] = value || null;
  }

  return { patch };
}

// ---- Status ---------------------------------------------------------------

// The missing flow the app already uses, plus the legacy "Resolved" value, which
// keeps meaning Completed. Reopening clears only the item's own resolved date.
export const MISSING_STATUSES = [
  "Open",
  "Ordered",
  "Received",
  "In Production",
  "Ready",
  "At Job",
  "Completed",
  "Resolved",
];

// A pickup item's own stages, written with the same stage + status pair the
// existing click-to-advance code wrote.
export const PICKUP_STAGES = ["open", "in_progress", "ready_at_shop", "installers", "resolved"];

/** What a chosen missing status writes, or null when it is not a real status. */
export function missingStatusPatch(status, actorName, today) {
  if (!MISSING_STATUSES.includes(status)) return null;
  const patch = { status };
  if (status === "Ordered") {
    patch.ordered_by = actorName;
    patch.ordered_date = today;
  }
  if (status === "Completed" || status === "Resolved") {
    patch.resolved_date = today;
  }
  if (status === "Open") {
    patch.resolved_date = "";
  }
  return patch;
}

/** What a chosen pickup stage writes, or null when it is not a real stage. */
export function pickupStatusPatch(stage) {
  if (!PICKUP_STAGES.includes(stage)) return null;
  const status = stage === "resolved" ? "resolved" : stage === "open" ? "open" : "in_progress";
  return { stage, status };
}

// ---- Which record ---------------------------------------------------------

/**
 * An item may only be edited through a real record that still belongs to a real
 * project and to a room of that project. Nothing about the scope comes from the
 * caller — the record itself decides it — and anything unprovable is refused.
 */
export function itemScopeProblem({ item, project, source, cardRooms = [] } = {}) {
  if (!item) return "Item not found.";
  if (source !== "missing" && source !== "pickup") return "Unknown item type.";
  if (!item.project_id || !project) return "That item's project no longer exists.";
  if ((item.project_id || "") !== (project.id || "")) return "That item belongs to a different project.";
  const room = clean(item.room_name);
  if (!room) return "That item has no room recorded.";
  if (!roomBelongsToProject(project, room, cardRooms)) {
    return "That item's room is not part of its project.";
  }
  return null;
}