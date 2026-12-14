// Hotspots on onsite photos: a marked pin or area that points at a real card.
//
// Geometry is normalized 0-1 against the photo's own rendered box, exactly like
// the pen/arrow/box markup, so a mark lands in the same place on a phone, an iPad
// and after the viewer is reopened at another size.
//
// STORAGE LIMIT (verified against base44/entities/RoomOnsiteImage.jsonc): the
// platform stores only the fields an entity schema declares, and an overlay item
// declares `tool` (pen|arrow|box) and `points` only. A hotspot's own tool values
// and its target kind/id would be dropped on save. Storing them means adding
// fields to the shared RoomOnsiteImage schema, which this branch may not do, so
// `overlayStoresHotspots()` reports the limit and the UI shows it instead of
// writing a link it cannot keep.

export const HOTSPOT_TOOLS = ["pin", "region"];
export const HOTSPOT_TARGET_KINDS = ["pickup", "production"];
export const MAX_HOTSPOT_ID = 80;
export const MAX_HOTSPOT_POINTS = 2;
// Smaller than this fraction of the photo is a stray tap, not an area.
export const MIN_REGION_SIZE = 0.02;

/** What the stored markup can hold, as the entity schema declares it. */
export const OVERLAY_STORAGE = Object.freeze({
  markFields: ["tool", "points"],
  markTools: ["pen", "arrow", "box"],
});

/** Shown wherever a hotspot would be saved: honest, and no writes. */
export const HOTSPOT_SAVE_BLOCKED_NOTICE =
  "A photo link can't be saved yet: the photo markup can only keep pen, arrow and box marks. Nothing was saved.";

const round4 = (value) => Math.round(Number(value) * 10000) / 10000;
const clamp01 = (value) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.min(1, Math.max(0, number));
};

/** Whether a stored mark can carry a hotspot's tool and target. */
export function overlayStoresHotspots() {
  return (
    HOTSPOT_TOOLS.every((tool) => OVERLAY_STORAGE.markTools.includes(tool)) &&
    ["target_kind", "target_id"].every((field) => OVERLAY_STORAGE.markFields.includes(field))
  );
}

/**
 * A pin (the tapped point) or a region (two opposite corners) in image space.
 * Returns null when the tool is unknown or there is no point to keep.
 */
export function hotspotFromPoints(tool, points) {
  if (!HOTSPOT_TOOLS.includes(tool)) return null;
  const list = Array.isArray(points) ? points : [];
  if (!list.length) return null;
  const clean = list
    .slice(0, MAX_HOTSPOT_POINTS)
    .map((point) => ({ x: round4(clamp01(point?.x)), y: round4(clamp01(point?.y)) }));
  if (tool === "pin") return { tool, points: [clean[0]] };
  if (clean.length < 2) return null;
  return { tool, points: [clean[0], clean[1]] };
}

/** True when a finished gesture is a real hotspot: any tap, or a real area. */
export function isMeaningfulHotspot(hotspot) {
  if (!hotspot || !HOTSPOT_TOOLS.includes(hotspot.tool)) return false;
  if (hotspot.tool === "pin") return Boolean(hotspot.points?.[0]);
  const [a, b] = hotspot.points || [];
  if (!a || !b) return false;
  return Math.abs(b.x - a.x) >= MIN_REGION_SIZE && Math.abs(b.y - a.y) >= MIN_REGION_SIZE;
}

/** What is wrong with a hotspot's geometry, or null when it is fine. */
export function hotspotProblem(hotspot) {
  if (!hotspot || typeof hotspot !== "object" || Array.isArray(hotspot)) return "That mark is not valid.";
  if (!HOTSPOT_TOOLS.includes(hotspot.tool)) return "That mark tool is not supported.";
  const points = hotspot.points;
  if (!Array.isArray(points) || !points.length) return "That mark has no position.";
  if (points.length > MAX_HOTSPOT_POINTS) return "That mark has too many points.";
  for (const point of points) {
    if (!point || typeof point !== "object") return "That mark has an invalid point.";
    if (typeof point.x !== "number" || typeof point.y !== "number") return "That mark has an invalid point.";
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return "That mark has an invalid point.";
    if (point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) return "That mark falls outside the photo.";
  }
  return null;
}

/** What is wrong with the card a hotspot points at, or null when it is fine. */
export function hotspotTargetProblem(target) {
  if (!target || typeof target !== "object" || Array.isArray(target)) return "That card link is not valid.";
  if (!HOTSPOT_TARGET_KINDS.includes(target.kind)) return "That kind of card can't be linked.";
  const id = typeof target.id === "string" ? target.id.trim() : "";
  if (!id) return "Choose the card this mark points at.";
  if (id.length > MAX_HOTSPOT_ID) return "That card reference is not valid.";
  return null;
}

/**
 * The cards of one job and room that may be linked: the app's real production
 * cards, never a merged or Job-Info-only row, and never one from another room.
 */
export function roomCards(cards = [], { projectId, roomName } = {}) {
  const room = String(roomName || "").trim().toLowerCase();
  return (cards || []).filter(
    (card) =>
      card &&
      !card.is_merged &&
      !card.is_job_info &&
      (!projectId || card.project_id === projectId) &&
      String(card.room_name || "").trim().toLowerCase() === room
  );
}

/** The room's cards, filtered by a search box, alphabetical. */
export function searchRoomCards(cards = [], query = "") {
  const text = String(query || "").trim().toLowerCase();
  const sorted = [...(cards || [])].sort((a, b) =>
    String(a?.name || "").localeCompare(String(b?.name || ""))
  );
  if (!text) return sorted;
  return sorted.filter((card) =>
    `${card?.name || ""} ${card?.type || ""} ${card?.stage || ""}`.toLowerCase().includes(text)
  );
}

const unavailable = (kind, id, title) => ({
  available: false,
  kind,
  id,
  title,
  type: kind,
  status: "",
});

/**
 * The live title, type and status for a hotspot's target. A pickup item or card
 * that was resolved, deleted or moved to another room reads as a neutral
 * unavailable link; the photo and its markup are never touched.
 */
export function resolveHotspotTarget(target, { pickupById, cardById, projectId, roomName } = {}) {
  const id = typeof target?.id === "string" ? target.id.trim() : "";

  if (target?.kind === "pickup") {
    const item = pickupById?.get?.(id);
    if (!item) return unavailable("pickup", id, "Pickup item unavailable");
    return {
      available: true,
      kind: "pickup",
      id,
      title: item.title || "Pickup item",
      type: item.type || "pickup",
      status: item.stage || item.status || "",
    };
  }

  if (target?.kind === "production") {
    const card = cardById?.get?.(id);
    const sameRoom =
      !roomName || String(card?.room_name || "").trim().toLowerCase() === String(roomName).trim().toLowerCase();
    const sameJob = !projectId || card?.project_id === projectId;
    if (!card || card.is_merged || !sameRoom || !sameJob) {
      return unavailable("production", id, "Production card unavailable");
    }
    return {
      available: true,
      kind: "production",
      id,
      title: card.name || "Production card",
      type: card.type || "production",
      status: card.stage || "",
    };
  }

  return unavailable("", id, "Link unavailable");
}