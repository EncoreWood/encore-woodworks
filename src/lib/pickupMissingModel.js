// One model for "the work that still has to be found / made / picked up" — the
// items shown in Shop Production → Missing and in a room's Pickup / Missing list.
//
// Pickup items and missing items are two existing records for the same kind of
// work, so they are adapted into one read-only view model here. Nothing is
// copied, merged or written: each entry keeps the id and source of the record it
// came from, and every displayed value comes from that record's own fields.
//
// Status vocabularies stay separate on purpose: a Missing item moves through the
// missing flow, a Pickup item through its own stages. The labels/colours for both
// live where they already lived (missingItemStatusConfig / pickupStages) so there
// is exactly one definition of each.

import { STATUS_CONFIG, STATUS_FLOW, DONE_STATUSES } from "../components/production/missingItemStatusConfig.js";
import { STAGE_LABELS, STAGE_COLORS, STAGE_ORDER } from "../components/pickup/pickupStages.js";
import { matchesRoom } from "./roomScope.js";

// ---- Status vocabularies -------------------------------------------------

export const MISSING_STATUS_OPTIONS = STATUS_FLOW.map((s) => ({
  value: s,
  label: STATUS_CONFIG[s]?.label || s,
}));

export const PICKUP_STATUS_OPTIONS = STAGE_ORDER.map((s) => ({
  value: s,
  label: STAGE_LABELS[s] || s,
}));

const PICKUP_DOTS = {
  open: "bg-red-500",
  in_progress: "bg-amber-500",
  ready_at_shop: "bg-blue-500",
  installers: "bg-purple-500",
  resolved: "bg-emerald-500",
};

// The pickup statuses that mean "still needs work" (mirrors the existing
// PickupItemRow behaviour: only `resolved` closes a pickup item).
const PICKUP_RESOLVED = "resolved";

/**
 * The PickupItem patch for a chosen stage — the same pairing the existing
 * click-to-advance code wrote (stage + its coarse status), so a status chosen
 * here reads identically everywhere else that looks at these records.
 */
export function pickupPatchForStatus(stage) {
  const key = STAGE_ORDER.includes(stage) ? stage : "open";
  const status = key === PICKUP_RESOLVED ? "resolved" : key === "open" ? "open" : "in_progress";
  return { stage: key, status };
}

// Reopening a missing item only moves its own status back — the linked card's
// stage is a separate thing and is never rewritten by a status change.
export const MISSING_REOPEN_PATCH = { status: "Open", resolved_date: "" };

/**
 * What a chosen status writes, for the record the entry actually came from.
 * One decision point for both views, so the room and Shop Production always write
 * the same thing. Returns null when there is nothing to write.
 */
export function statusWriteFor(item, status) {
  if (!item || !status) return null;
  // An unmapped legacy record can be set explicitly — the saved value is never
  // rewritten until someone picks one.
  if (item.statusMapped && status === item.statusKey) return null;

  // Both kinds are written by the one server capability, which applies this
  // record's own vocabulary: the missing flow (with its ordered/completed date
  // stamps) or the pickup stage + status pair.
  if (item._source === "missing") return { source: "missing", id: item.id, status };
  return { source: "pickup", id: item.id, status };
}

/**
 * A pickup record's own status. `stage` is the field the existing workflow
 * advances, so it wins when present; `status` is used when a legacy record never
 * got a stage. When the two disagree about being resolved the record is
 * ambiguous and is reported as unmapped rather than guessed at.
 */
export function pickupStatusOf(record) {
  const stage = typeof record?.stage === "string" ? record.stage.trim() : "";
  const status = typeof record?.status === "string" ? record.status.trim() : "";
  const knownStage = STAGE_ORDER.includes(stage);
  const knownStatus = ["open", "in_progress", "resolved"].includes(status);

  if (knownStage) {
    const conflict = knownStatus && (stage === PICKUP_RESOLVED) !== (status === PICKUP_RESOLVED);
    return { key: stage, mapped: !conflict };
  }
  if (knownStatus) return { key: status, mapped: true };
  return { key: "", mapped: false };
}

// ---- Adapters ------------------------------------------------------------

const parseNames = (raw) => {
  try {
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const isStaleOpen = (statusKey, reportedAt) => {
  if (!reportedAt) return false;
  if (statusKey !== "Open" && statusKey !== "open") return false;
  return Date.now() - new Date(reportedAt).getTime() > 3 * 24 * 60 * 60 * 1000;
};

/** A MissingItem record as one view-model entry. */
export function adaptMissingItem(record) {
  const status = STATUS_CONFIG[record?.status] ? record.status : "";
  const cfg = STATUS_CONFIG[status] || null;

  return {
    key: `missing:${record.id}`,
    id: record.id,
    _source: "missing",
    source_record: record,

    project_id: record.project_id || "",
    project_name: record.project_name || "",
    room_name: record.room_name || "",
    cabinet_name: record.cabinet_name || "",

    title: record.item_description || "Missing item",
    notes: record.description || "",
    material: record.material || "",
    finish: record.finish || "",
    quantity: record.quantity ?? null,
    size_breakdown: record.size_breakdown || null,
    width: record.width || "",
    length: record.length || "",
    pickup_type: record.pickup_type || "",
    missing_item_type: record.missing_item_type || "",

    statusKey: status,
    statusLabel: cfg?.label || (status || "Status not recorded"),
    statusColor: cfg?.color || "bg-slate-100 text-slate-600",
    statusDot: cfg?.dot || "bg-slate-400",
    statusMapped: !!status,
    statusOptions: MISSING_STATUS_OPTIONS,
    resolved: DONE_STATUSES.includes(record.status),

    reported_by: record.reported_by || "",
    reported_at: record.reported_at || "",
    confirmed_by: record.confirmed_by || "[]",
    confirmed_names: parseNames(record.confirmed_by),
    ordered_by: record.ordered_by || "",
    ordered_date: record.ordered_date || "",
    resolved_date: record.resolved_date || "",

    production_item_id: record.production_item_id || "",
    missing_card_id: record.missing_card_id || "",
    linked_card_id: record.missing_card_id || record.production_item_id || "",
    production_item_name: record.production_item_name || "",

    files: [],
    sketch_url: null,
    pts: null,
    priority: "",
    archived: !!record.archived,
    stale: isStaleOpen(status, record.reported_at),
  };
}

/** A PickupItem record as one view-model entry. */
export function adaptPickupItem(record) {
  const { key: statusKey, mapped } = pickupStatusOf(record);
  const resolved = mapped ? statusKey === PICKUP_RESOLVED : false;

  return {
    key: `pickup:${record.id}`,
    id: record.id,
    _source: "pickup",
    source_record: record,

    project_id: record.project_id || "",
    project_name: record.project_name || "",
    room_name: record.room_name || "",
    cabinet_name: "",

    title: record.title || "Pickup item",
    notes: record.notes || "",
    // The card's own recorded wood and finish, filled in when it was created.
    wood_type: record.wood_type || "",
    material: record.wood_type || "",
    finish: record.finish || "",
    quantity: null,
    size_breakdown: null,
    width: "",
    length: "",
    pickup_type: record.type || "",
    missing_item_type: "",

    statusKey,
    statusLabel: mapped ? STAGE_LABELS[statusKey] || statusKey : "Status not mapped",
    statusColor: mapped ? STAGE_COLORS[statusKey] || "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-800 border-amber-200",
    statusDot: mapped ? PICKUP_DOTS[statusKey] || "bg-slate-400" : "bg-amber-500",
    statusMapped: mapped,
    statusOptions: PICKUP_STATUS_OPTIONS,
    resolved,

    reported_by: "",
    reported_at: "",
    confirmed_by: "[]",
    confirmed_names: [],
    ordered_by: "",
    ordered_date: "",
    resolved_date: "",

    production_item_id: record.production_item_id || "",
    missing_card_id: "",
    linked_card_id: record.production_item_id || "",
    production_item_name: "",

    files: record.files || [],
    sketch_url: record.sketch_url || null,
    pts: record.pts ?? null,
    priority: record.priority || "",
    archived: !!record.archived,
    stale: false,
  };
}

// ---- Room selection ------------------------------------------------------

/**
 * Records that belong to one project + room. The stable project id decides it;
 * a legacy record saved without a project id falls back to its own project name
 * only when that name matches exactly. A room name never crosses projects.
 */
export function inProjectRoom(record, project, roomName) {
  if (!record || !matchesRoom(record, roomName)) return false;
  const projectId = project?.id || "";
  if (record.project_id && projectId) return record.project_id === projectId;
  if (!record.project_id && record.project_name && project?.project_name) {
    return record.project_name === project.project_name;
  }
  return false;
}

/** Both sources for one project + room, adapted, without archived records. */
export function buildRoomItems({ pickupItems = [], missingItems = [], project, roomName }) {
  const missing = (missingItems || [])
    .filter((r) => !r.archived && inProjectRoom(r, project, roomName))
    .map(adaptMissingItem);
  const pickup = (pickupItems || [])
    .filter((r) => !r.archived && inProjectRoom(r, project, roomName))
    .map(adaptPickupItem);
  return [...missing, ...pickup];
}

// A record belongs to the card's own job: its project id decides it, and a legacy
// record saved without a project id falls back to its exact project name. A card id
// is globally unique, but the project is still checked so a row that points at the
// same id from another job can never appear.
const inCardProject = (record, card) => {
  const projectId = card?.project_id || "";
  if (!projectId) return true;
  if (record.project_id) return record.project_id === projectId;
  return !!record.project_name && record.project_name === card.project_name;
};

/**
 * Records explicitly associated with ONE production card, by the app's own link
 * fields: a missing item reported against the card (production_item_id), a missing
 * item the card was generated for (missing_card_id), and a legacy pickup item
 * created from the card (production_item_id). Nothing is matched by title, room or
 * cabinet name, so another card in the same room can never appear here.
 */
export function buildCardItems({ pickupItems = [], missingItems = [], card }) {
  const cardId = card?.id;
  if (!cardId) return [];
  const missing = (missingItems || [])
    .filter((r) => !r.archived && inCardProject(r, card) && (r.production_item_id === cardId || r.missing_card_id === cardId))
    .map(adaptMissingItem);
  const pickup = (pickupItems || [])
    .filter((r) => !r.archived && inCardProject(r, card) && r.production_item_id === cardId)
    .map(adaptPickupItem);
  return [...missing, ...pickup];
}

/** Every project's items, adapted — the shop-wide Missing list. */
export function buildAllItems({ pickupItems = [], missingItems = [] }) {
  return [
    ...(missingItems || []).filter((r) => !r.archived).map(adaptMissingItem),
    ...(pickupItems || []).filter((r) => !r.archived).map(adaptPickupItem),
  ];
}

/**
 * Fills in the missing-items card for a record whose own link was never written.
 * The card already lists the report in its missing_details, so the pair is proven
 * by the card itself — nothing is guessed, and a record that already carries a
 * link is returned untouched.
 */
export function linkMissingCards(items = [], cardsById = new Map()) {
  const cardForItem = new Map();
  for (const card of cardsById.values()) {
    for (const detail of card?.missing_details || []) {
      if (detail?.missing_item_id) cardForItem.set(detail.missing_item_id, card.id);
    }
  }
  return items.map((item) => {
    if (item._source !== "missing" || item.missing_card_id) return item;
    const cardId = cardForItem.get(item.id);
    if (!cardId) return item;
    return { ...item, missing_card_id: cardId, linked_card_id: cardId };
  });
}

/**
 * Drops a pickup entry only where an explicit, unambiguous link already ties it
 * to a missing record of the same part: the missing record's dedicated card, or
 * a card that belongs to one pickup item (type "pickup"). A shared parent cabinet
 * card never merges two different parts of that cabinet. The missing record wins,
 * because it carries the richer status flow.
 */
export function dedupeByExplicitLink(items = [], cardsById = new Map()) {
  const missingByCard = new Map();
  for (const item of items) {
    if (item._source !== "missing") continue;
    if (item.missing_card_id) missingByCard.set(item.missing_card_id, item);
    if (item.production_item_id && cardsById.get(item.production_item_id)?.type === "pickup") {
      missingByCard.set(item.production_item_id, item);
    }
  }

  return items.filter((item) => {
    if (item._source !== "pickup" || !item.production_item_id) return true;
    const twin = missingByCard.get(item.production_item_id);
    if (!twin) return true;
    if (twin.project_id && item.project_id && twin.project_id !== item.project_id) return true;
    return !matchesRoom(twin, item.room_name);
  });
}

// ---- Ordering, counts, actions ------------------------------------------

export function isUnifiedResolved(item) {
  return !!item?.resolved;
}

/** Open work first, resolved work grouped at the bottom. Never mutates a record. */
export function partitionUnified(items = []) {
  const open = [];
  const resolved = [];
  for (const item of items) {
    if (isUnifiedResolved(item)) resolved.push(item);
    else open.push(item);
  }
  return { open, resolved };
}

export function countOpenUnified(items = []) {
  return partitionUnified(items).open.length;
}

// The Action Queue keeps its original meaning: work that hasn't reached the shop
// yet. Missing items wait in Open / Ordered / Received; pickup items in their
// equivalent stages. Anything already in production is not in the queue.
const ACTIONABLE = {
  missing: ["Open", "Ordered", "Received"],
  pickup: ["open", "in_progress", "ready_at_shop"],
};

export function isActionable(item) {
  if (!item || item.resolved) return false;
  if (!item.statusMapped) return true;
  return (ACTIONABLE[item._source] || []).includes(item.statusKey);
}

// ---- Card stage presentation (separate from the item's own status) --------

export const CARD_STAGE_LABELS = {
  cut: "Cut",
  face_frame: "Face Frame",
  spray: "Spray",
  build: "Build",
  complete: "Complete",
  on_hold: "On Hold",
  missing: "Held — missing",
};

export function cardStageText(item, linkedCard) {
  if (!item?.linked_card_id) return "No card linked";
  const stage = linkedCard?.stage || null;
  if (!stage) return "In job packet";
  return CARD_STAGE_LABELS[stage] || stage.replace(/_/g, " ");
}

export function cardStageClasses(linkedCard) {
  const stage = linkedCard?.stage || null;
  if (stage === "complete") return "bg-green-50 text-green-700 border-green-200";
  if (stage === "on_hold") return "bg-slate-100 text-slate-600 border-slate-200";
  if (stage === "missing") return "bg-orange-50 text-orange-700 border-orange-200";
  if (stage) return "bg-blue-50 text-blue-700 border-blue-200";
  return "bg-slate-50 text-slate-500 border-slate-200";
}