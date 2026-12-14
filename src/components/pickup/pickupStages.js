// Shared vocabulary for the combined Pickup + Missing list.
// "Missing" is a stage an item can be in — not a separate dataset.
export const STAGE_LABELS = {
  open: "Missing",
  in_progress: "Ordered",
  ready_at_shop: "In Shop",
  installers: "Installers",
  resolved: "Resolved",
};

export const STAGE_COLORS = {
  open: "bg-red-100 text-red-700 border-red-200",
  in_progress: "bg-amber-100 text-amber-700 border-amber-200",
  ready_at_shop: "bg-blue-100 text-blue-700 border-blue-200",
  installers: "bg-purple-100 text-purple-700 border-purple-200",
  resolved: "bg-emerald-100 text-emerald-700 border-emerald-200",
};

export const STAGE_ORDER = ["open", "in_progress", "ready_at_shop", "installers", "resolved"];

// Bridge MissingItem.status <-> unified stage
// Missing statuses: Open → Ordered → Received → In Production → Ready → Completed.
// (lowercase keys kept for legacy records; "Resolved" is a legacy value = Completed)
export const missingStatusToStage = {
  Open: "open", Ordered: "in_progress", Received: "ready_at_shop", "In Production": "ready_at_shop",
  Ready: "installers", Completed: "resolved", Resolved: "resolved",
  open: "open", ordered: "in_progress", resolved: "resolved",
};

export const stageToMissingStatus = {
  open: "Open", in_progress: "Ordered", ready_at_shop: "Received", installers: "Ready", resolved: "Completed",
};

export function adaptMissing(m) {
  return {
    id: m.id, _source: "missing",
    project_id: m.project_id, project_name: m.project_name, room_name: m.room_name,
    title: m.production_item_name || m.item_description || "Missing item",
    type: "missing",
    stage: missingStatusToStage[m.status] || "open",
    priority: "medium",
    notes: [m.item_description, m.description].filter(Boolean).join(" — "),
    reported_by: m.reported_by,
    production_item_id: m.production_item_id, production_stage: m.production_stage,
    archived: m.archived, files: [], sketch_url: null, pts: 0,
  };
}

export function adaptPickup(p) {
  return {
    id: p.id, _source: "pickup",
    project_id: p.project_id, project_name: p.project_name, room_name: p.room_name,
    title: p.title, type: p.type, stage: p.stage || p.status || "open",
    priority: p.priority, notes: p.notes, reported_by: null,
    production_item_id: p.production_item_id, production_stage: p.production_stage,
    archived: p.archived, files: p.files, sketch_url: p.sketch_url, pts: p.pts,
  };
}

const normalizeRoom = (name) => (name || "").toLowerCase().trim();

/** One room's pickup + missing items, merged. Nothing from another room or project. */
export function mergeRoomPickupItems(pickupItems = [], missingItems = [], projectId, roomName) {
  return [
    ...pickupItems.filter(p => !p.archived).map(adaptPickup),
    ...missingItems.filter(m => !m.archived).map(adaptMissing),
  ].filter(i => i.project_id === projectId && normalizeRoom(i.room_name) === normalizeRoom(roomName));
}

/** Resolved / Completed — the one predicate behind ordering, counts and grouping. */
export function isResolvedItem(item) {
  return item?.stage === "resolved";
}

/**
 * Open items first, resolved ones grouped at the bottom. Both groups keep the
 * order they arrived in (the source list order), and nothing is mutated: this is
 * a stable partition, so a record's status is never touched just to sort it.
 */
export function partitionItems(items = []) {
  const open = [];
  const resolved = [];
  for (const item of items) {
    if (isResolvedItem(item)) resolved.push(item);
    else open.push(item);
  }
  return { open, resolved };
}

/** Items still needing work — the count shown on the room's Pickup / Missing button. */
export function countOpenItems(items = []) {
  return partitionItems(items).open.length;
}