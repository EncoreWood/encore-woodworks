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
  return [...(Array.isArray(overlay) ? overlay : []), mark];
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
export async function retryPickupLink({ invoke, photoId, overlay, rev, points, pickupId }) {
  const mark = linkMark({ points, target: { kind: LINK_PICKUP, id: pickupId } });
  return saveOverlay(invoke, { photoId, overlay, rev, mark });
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