// Card hotspots on an onsite photo.
//
// A hotspot is one of the photo's own saved marks carrying a typed link —
// `{ kind: "pickup" | "production", id }` — next to its normalized 0-1 geometry.
// Nothing about the card (title, status, files, people) is ever stored on the
// photo: the viewer reads those live from the record itself.
//
// A tap makes a pin (two identical points), a drag makes an outlined area (two
// corner points), so both are the same shape and need no extra stored field. The
// helpers here are pure; the two writes are ordered so a retry can never create a
// second pickup item.

import { clamp01 } from "./onsiteAnnotation.js";

export const LINK_PICKUP = "pickup";
export const LINK_PRODUCTION = "production";

// Anything closer than this is a tap, not a drawn area.
export const PIN_TOLERANCE = 0.008;

const round4 = (value) => Math.round(clamp01(value) * 10000) / 10000;

/**
 * A hotspot mark: an area (or a pin) plus the record it points at. A tap is
 * collapsed to two identical corners, so a pin is stored as a true point and
 * never drifts into a hairline box.
 */
export function linkMark({ points, target }) {
  const [first, second] = points || [];
  if (!first || !target?.id) return null;
  const from = { x: round4(first.x), y: round4(first.y) };
  const to = { x: round4((second || first).x), y: round4((second || first).y) };
  const isTap = Math.abs(to.x - from.x) <= PIN_TOLERANCE && Math.abs(to.y - from.y) <= PIN_TOLERANCE;
  return {
    tool: "box",
    points: isTap ? [from, { ...from }] : [from, to],
    target: { kind: target.kind, id: String(target.id) },
  };
}

/** True when the mark is a tap (a pin) rather than a drawn area. */
export function isPinMark(mark) {
  const points = mark?.points || [];
  if (points.length < 2) return false;
  const first = points[0];
  const last = points[points.length - 1];
  return Math.abs(last.x - first.x) <= PIN_TOLERANCE && Math.abs(last.y - first.y) <= PIN_TOLERANCE;
}

/** The mark's area in image-relative units, whatever corner order it was drawn in. */
export function markRegion(mark) {
  const points = mark?.points || [];
  if (points.length < 2) return { x: 0, y: 0, w: 0, h: 0 };
  const first = points[0];
  const last = points[points.length - 1];
  const x = Math.min(first.x, last.x);
  const y = Math.min(first.y, last.y);
  return { x, y, w: Math.abs(last.x - first.x), h: Math.abs(last.y - first.y) };
}

/** The tap point of a pin, in image-relative units. */
export function pinPoint(mark) {
  const point = mark?.points?.[0];
  return { x: clamp01(point?.x), y: clamp01(point?.y) };
}

/** The overlay with one hotspot appended. */
export function withLinkMark(overlay, mark) {
  const list = Array.isArray(overlay) ? overlay : [];
  const key = spotKeyForMark(mark);
  const index = key ? list.findIndex((entry) => spotKeyForMark(entry) === key &&
    (!entry.target || (entry.target.kind === mark.target?.kind && entry.target.id === mark.target?.id))) : -1;
  return index < 0 ? [...list, mark] : list.map((entry, i) => i === index ? mark : entry);
}

/** The overlay with one mark removed (unlinking leaves the card untouched). */
export function withoutMark(overlay, index) {
  return (Array.isArray(overlay) ? overlay : []).filter((_, i) => i !== index);
}

/** A readable reason from a refused function call. */
export function linkErrorMessage(error, fallback) {
  return error?.response?.data?.error || error?.message || fallback;
}

async function saveOverlay(invoke, { photoId, overlay, rev, mark }) {
  const next = withLinkMark(overlay, mark);
  try {
    const { data } = await invoke("roomOnsiteImages", {
      action: "save_photo_overlay",
      photo_id: photoId,
      overlay: next,
      rev,
    });
    if (data?.error) throw new Error(data.error);
    return {
      overlay: Array.isArray(data?.overlay) ? data.overlay : next,
      rev: Number(data?.rev) || rev + 1,
    };
  } catch (error) {
    // The function's own words (a conflict, a refusal, an unsupported storage)
    // are what the person needs to see.
    throw new Error(linkErrorMessage(error, "The photo link did not save."));
  }
}

/**
 * Create the pickup item, then link that exact record to the marked area.
 *
 * The create is idempotent on the server (same room and title within minutes), so
 * a retried click cannot add a second item. If the link write then fails, the
 * created item's id is returned with `needsLink` — the dialog keeps showing that
 * card and offers "Retry link", which never creates again.
 */
export async function createPickupForMark({ invoke, photoId, overlay, rev, points, form }) {
  let pickup = null;
  try {
    const { data } = await invoke("roomOnsiteImages", {
      action: "create_pickup_from_photo",
      photo_id: photoId,
      title: form.title,
      type: form.type,
      priority: form.priority,
      notes: form.notes,
      files: form.files || [],
    });
    pickup = data?.pickup;
    if (!pickup?.id) throw new Error(data?.error || "The pickup item was not created.");
  } catch (error) {
    return {
      pickup: null,
      error: linkErrorMessage(error, "The pickup item was not created. Nothing was saved."),
    };
  }

  try {
    const mark = linkMark({ points, target: { kind: LINK_PICKUP, id: pickup.id } });
    const saved = await saveOverlay(invoke, { photoId, overlay, rev, mark });
    return { pickup, ...saved };
  } catch (error) {
    return {
      pickup,
      needsLink: true,
      error: linkErrorMessage(
        error,
        "The pickup item was created, but the photo link did not save. Retry the link below."
      ),
    };
  }
}

/** Link an already-created pickup item to the marked area. Never creates. */
export async function retryPickupLink({ invoke, photoId, overlay, points, pickupId }) {
  // Retry starts from a new read, not the failed request's stale revision. Keep
  // both other editors' saved marks and this editor's unsaved drawing draft.
  const { data } = await invoke("roomOnsiteImages", { action: "photo_overlay", photo_id: photoId });
  if (data?.error || !Array.isArray(data?.overlay) || !Number.isInteger(data?.rev)) {
    throw new Error(data?.error || "Could not reread the photo. Your draft is unchanged.");
  }
  const mark = linkMark({ points, target: { kind: LINK_PICKUP, id: pickupId } });
  const identity = (entry) => JSON.stringify({ tool: entry.tool, points: entry.points, target: entry.target });
  const merged = [...data.overlay];
  for (const entry of overlay || []) {
    if (!merged.some((kept) => identity(kept) === identity(entry))) merged.push(entry);
  }
  const next = withLinkMark(merged, mark);
  // A lost response may hide a successful save. Reuse it, don't add another pin.
  if (JSON.stringify(next) === JSON.stringify(data.overlay)) return { overlay: data.overlay, rev: data.rev };
  return saveOverlay(invoke, { photoId, overlay: merged, rev: data.rev, mark });
}

/** Link an existing production card. Linking never moves or edits the card. */
export async function linkProductionCard({ invoke, photoId, overlay, rev, points, cardId }) {
  const mark = linkMark({ points, target: { kind: LINK_PRODUCTION, id: cardId } });
  return saveOverlay(invoke, { photoId, overlay, rev, mark });
}

/** The room's own production cards, as the picker offers them. */
export async function fetchProductionCards({ invoke, photoId, search = "" }) {
  const { data } = await invoke("roomOnsiteImages", {
    action: "production_card_options",
    photo_id: photoId,
    search,
  });
  return Array.isArray(data?.cards) ? data.cards : [];
}

// ---- Marked spots -------------------------------------------------------
// Every box mark on a photo is a spot the shop can hang notes and tasks on,
// whether or not it points at a card. Its key comes from the mark's own saved
// geometry, so the same spot keeps the same key across saves and no extra field
// has to be stored on the photo to identify it.

/** The stable key for one saved spot, or "" when the mark is not a spot. */
export function spotKeyForMark(mark) {
  if (!mark || mark.tool !== "box") return "";
  const points = Array.isArray(mark.points) ? mark.points : [];
  if (points.length < 2) return "";
  const first = points[0];
  const last = points[points.length - 1];
  if (![first?.x, first?.y, last?.x, last?.y].every((n) => typeof n === "number" && Number.isFinite(n))) {
    return "";
  }
  return `b:${round4(first.x)},${round4(first.y)},${round4(last.x)},${round4(last.y)}`;
}

/** The mark a brand-new spot is saved as: a tap is a pin, a drag an area. */
export function spotMark({ points }) {
  const [first, second] = points || [];
  if (!first) return null;
  const from = { x: round4(first.x), y: round4(first.y) };
  const to = second ? { x: round4(second.x), y: round4(second.y) } : { ...from };
  const isTap = Math.abs(to.x - from.x) <= PIN_TOLERANCE && Math.abs(to.y - from.y) <= PIN_TOLERANCE;
  return { tool: "box", points: isTap ? [from, { ...from }] : [from, to] };
}

/**
 * Save a marked spot on its own so notes and tasks can hang on it. This is the
 * same overlay write the markup editor uses, so the spot is visible in the
 * photo's markup and a later save cannot drop it.
 */
export async function saveSpotMark({ invoke, photoId, overlay, rev, points }) {
  const mark = spotMark({ points });
  if (!mark) throw new Error("Mark an area on the photo first.");
  return saveOverlay(invoke, { photoId, overlay, rev, mark });
}

/** Remove one hotspot from the photo. The card itself is never deleted. */
export async function unlinkMark({ invoke, photoId, overlay, rev, index }) {
  const next = withoutMark(overlay, index);
  const { data } = await invoke("roomOnsiteImages", {
    action: "save_photo_overlay",
    photo_id: photoId,
    overlay: next,
    rev,
  });
  if (data?.error) throw new Error(data.error);
  return {
    overlay: Array.isArray(data?.overlay) ? data.overlay : next,
    rev: Number(data?.rev) || rev + 1,
  };
}